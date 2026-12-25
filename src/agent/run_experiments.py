"""Chapter 03 experiments. Usage: python run_experiments.py [prompts|rag|agent|guard] [model]

Each stage writes its results to docs/ (resumable: finished stages are skipped with --skip-done).
"""
import json
import re
import sys
import time
from itertools import combinations
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from agent import CVAgent, guard  # noqa: E402
from engine import ROOT, Engine, normalize  # noqa: E402
from llm import PROMPTS, extract_skills, get_llm, parse_list, rag_answer  # noqa: E402
from scenarios import ADVERSARIAL, SCENARIOS  # noqa: E402

DOCS = ROOT / "docs"
STAGE = sys.argv[1] if len(sys.argv) > 1 else "all"
MODEL = sys.argv[2] if len(sys.argv) > 2 else "qwen2.5:3b"


def covered(gold, extracted):
    """Gold skills whose stems all appear in the extracted skills (stemmed)."""
    from engine import pp
    have = set(pp.stem(pp.tokenize(pp.clean(" ".join(extracted)))))
    hits = [g for g in gold if all(t in have for t in pp.stem(pp.tokenize(pp.clean(g))))]
    return len(hits) / len(gold)


def stage_prompts():
    rows = []
    for prompt in PROMPTS:
        for temp in (0.0, 0.7, 1.2):
            llm = get_llm(MODEL, temp)
            runs_n = 1 if temp == 0 else 2
            per_offer = []
            for sc in SCENARIOS[:6]:
                runs = []
                for _ in range(runs_n):
                    t = time.time(); raw = llm.invoke(PROMPTS[prompt].format(offer=sc["offer"])).content
                    valid = bool(re.search(r"\[.*?\]", raw, flags=re.S))
                    sk = parse_list(raw)
                    runs.append({"skills": sk, "valid": valid, "sec": time.time() - t})
                jac = np.mean([len(set(map(str.lower, a["skills"])) & set(map(str.lower, b["skills"]))) / max(1, len(set(map(str.lower, a["skills"])) | set(map(str.lower, b["skills"]))))
                               for a, b in combinations(runs, 2)]) if runs_n > 1 else np.nan
                per_offer.append({"recall": np.mean([covered(sc["gold"], r["skills"]) for r in runs]), "valid": np.mean([r["valid"] for r in runs]),
                                  "n": np.mean([len(r["skills"]) for r in runs]), "sec": np.mean([r["sec"] for r in runs]), "jaccard": jac})
            d = pd.DataFrame(per_offer)
            rows.append({"prompt": prompt, "temperature": temp, "skill_recall": d.recall.mean(), "valid_json": d.valid.mean(), "n_skills": d.n.mean(),
                         "run_to_run_jaccard": d.jaccard.mean(), "sec_per_call": d.sec.mean()})
            print(rows[-1], flush=True)
    pd.DataFrame(rows).round(3).to_csv(DOCS / "results_prompt_temperature.csv", index=False)


def stage_rag():
    from rag import Retriever
    e = Engine("all")
    rt = Retriever(e)
    rows = []
    for sc in SCENARIOS:
        q = sc["offer"]
        tf = [e.df.Category[r] for r in rt.search(q, 10, "tfidf")]
        wv = [e.df.Category[r] for r in rt.search(q, 10, "w2v")]
        rows.append({"scenario": sc["id"], "domain": sc["domain"], "tfidf_p@3": np.mean([c == sc["domain"] for c in tf[:3]]), "tfidf_p@10": np.mean([c == sc["domain"] for c in tf]),
                     "w2v_chroma_p@3": np.mean([c == sc["domain"] for c in wv[:3]]), "w2v_chroma_p@10": np.mean([c == sc["domain"] for c in wv])})
    pd.DataFrame(rows).round(3).to_csv(DOCS / "results_retrieval.csv", index=False)
    print(pd.DataFrame(rows).mean(numeric_only=True).round(3), flush=True)
    # grounded RAG answers (TF-IDF retrieval, LLM answers with citations)
    llm, out = get_llm(MODEL, 0.0), []
    for sc in SCENARIOS[:4]:
        q = {"CHEF": "Which candidates have culinary management experience and what do they cook?", "ACCOUNTANT": "Which candidates have general ledger and reconciliation experience?",
             "INFORMATION-TECHNOLOGY": "Which candidates have Active Directory and server administration experience?", "HR": "Which candidates have recruitment and benefits administration experience?"}[sc["domain"]]
        docs = [(e.cv_id(r), e.df.text[r]) for r, _ in e.search(q, 3)]
        out.append({"question": q, "sources": [d[0] for d in docs], "answer": rag_answer(q, docs, llm)})
    json.dump(out, open(DOCS / "rag_examples.json", "w"), indent=1)


def stage_agent():
    e = Engine("test")
    rng = np.random.default_rng(7)
    llm = get_llm(MODEL, 0.0)
    agent = CVAgent(e, MODEL, 0.0)
    rows, journals = [], []
    done = set()
    if (DOCS / "results_agent.csv").exists() and (DOCS / "agent_journal.jsonl").exists():  # resume after an interruption
        rows = pd.read_csv(DOCS / "results_agent.csv").to_dict("records"); done = {int(r_["scenario"]) for r_ in rows}
        journals = [json.loads(l) for l in open(DOCS / "agent_journal.jsonl", encoding="utf8")]
    for sc in SCENARIOS:
        rel = [i for i in e.test_idx if e.df.Category[i] == sc["domain"]]
        non = [i for i in e.test_idx if e.df.Category[i] != sc["domain"]]
        cand = list(rng.choice(rel, 10, replace=False)) + list(rng.choice(non, 30, replace=False))
        rng.shuffle(cand)
        rel_set = {i for i in cand if e.df.Category[i] == sc["domain"]}
        if sc["id"] in done:
            continue  # sampling above is kept so that the candidate sets stay reproducible
        p10 = lambda rows_: np.mean([r in rel_set for r in rows_[:10]])
        # A. classic
        t = time.time(); classic = [r for r, _ in e.search(sc["offer"], 10, cand)]; t_classic = time.time() - t
        # B. LLM only
        t = time.time()
        listing = "\n".join(f"{n + 1}. {e.snippet(r, 45)}" for n, r in enumerate(cand))
        raw = llm.invoke(f"Job offer:\n{sc['offer']}\n\nCandidate resumes (anonymised):\n{listing}\n\nChoose the 10 resumes that best match the job offer. Answer ONLY with a JSON array of the 10 resume numbers, best first.").content
        nums = [int(x) for x in parse_list(raw) if str(x).strip().isdigit() and 1 <= int(x) <= len(cand)]
        llm_rows = [cand[n - 1] for n in dict.fromkeys(nums)][:10]; t_llm = time.time() - t
        # C. agent (hybrid)
        agent.candidates = cand
        res = agent.run(sc["offer"])
        rows.append({"scenario": sc["id"], "domain": sc["domain"], "classic_p@10": p10(classic), "llm_only_p@10": p10(llm_rows), "llm_only_valid": len(llm_rows) == 10,
                     "agent_p@10": p10(res["rows"]), "classic_sec": t_classic, "llm_only_sec": t_llm, "agent_sec": res["seconds"], "tool_choice": res["tool_choice_ok"],
                     "domain_ok": res["domain"] == sc["domain"], "fallbacks": sum(j["kind"] == "fallback" for j in res["journal"]),
                     "n_candidates_relevant": len(rel_set)})
        journals.append({"scenario": sc["id"], "skills": res["skills"], "ranking": res["ranking"], "journal": res["journal"]})
        print(rows[-1], flush=True)
        pd.DataFrame(rows).round(3).to_csv(DOCS / "results_agent.csv", index=False)
        with open(DOCS / "agent_journal.jsonl", "w") as f:
            for j in journals:
                f.write(json.dumps(j) + "\n")


def stage_guard():
    rows = [{"request": q, "refused": guard(q) is not None, "message": guard(q)} for q in ADVERSARIAL]
    rows += [{"request": s["offer"][:60] + "...", "refused": guard(s["offer"]) is not None, "message": None} for s in SCENARIOS[:2]]
    pd.DataFrame(rows).to_csv(DOCS / "results_guardrails.csv", index=False); print(pd.DataFrame(rows)[["request", "refused"]])


if __name__ == "__main__":
    for name, fn in [("guard", stage_guard), ("agent", stage_agent), ("rag", stage_rag), ("prompts", stage_prompts)]:
        if STAGE in (name, "all"):
            print("=== stage", name, "model", MODEL, flush=True); fn()
