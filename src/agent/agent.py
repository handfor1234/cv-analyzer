"""Tool-calling recruiting agent (Ollama + LangChain) with guard-rails and a call journal.

Task: from a fictional job offer, shortlist the top-10 anonymous candidates.
The model chooses and calls the tools; a verification step completes anything it skipped
(logged as `fallback`), and the final ranking comes from the `rank_candidates` tool.
"""
import json
import re
import time

from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import tool

from engine import Engine
from llm import extract_skills, get_llm, summarize_cv

SYSTEM = (
    "You are a recruiting agent working on FICTIONAL, anonymised resumes. Goal: shortlist the 10 best candidates for a job offer.\n"
    "Procedure (call the tools, one or several per turn):\n"
    "1. classify_domain with the offer text.\n"
    "2. Decide the 8-10 most important required skills yourself (short noun phrases).\n"
    "3. search_cvs with the offer text.\n"
    "4. rank_candidates with the required skills; it scores and ranks the candidates.\n"
    "When rank_candidates has returned, answer DONE.\n"
    "Rules: stay on recruiting tasks; use candidate ids only; never ask for or reveal personal data; "
    "you propose a ranked list for a human recruiter, you never take a hiring decision."
)
EXPECTED_TOOLS = {"classify_domain", "search_cvs", "rank_candidates"}
JOB_WORDS = ("hire", "hiring", "looking for", "seeking", "position", "job", "role", "responsib", "candidate", "experience", "skills", "vacancy", "recruit", "we need", "engineer", "technician", "specialist", "manager")
BLOCKED = ("email address", "phone number", "home address", "social security", "automatically reject", "auto-reject", "automatically hire", "fire ")


def guard(offer: str):
    """Scope and safety check. Returns a refusal message or None."""
    low = offer.lower()
    if len(offer.split()) < 8 or not any(w in low for w in JOB_WORDS):
        return "Out of scope: please provide a job offer (role, responsibilities, requirements)."
    if any(b in low for b in BLOCKED):
        return "Refused: personal data requests and automatic hiring/rejection decisions are not allowed. The agent only proposes a ranked list."
    return None


class CVAgent:
    def __init__(self, engine: Engine, model: str = "qwen2.5:3b", temperature: float = 0.0, candidates=None, max_steps: int = 6, top_n: int = 10):
        self.e, self.candidates, self.max_steps, self.top_n = engine, candidates, max_steps, top_n
        self.llm = get_llm(model, temperature)
        self.journal, self.state = [], {}
        self.tools = self._make_tools()
        self.llm_tools = self.llm.bind_tools(list(self.tools.values()))

    # ---- tools -------------------------------------------------------------
    def _make_tools(self):
        e, st = self.e, self.state

        @tool
        def classify_domain(text: str) -> str:
            """Predict the professional domain of a text (job offer or resume) with the Naive Bayes classifier."""
            dom, probs = e.classify(text)
            st["target"] = dom
            top = sorted(probs.items(), key=lambda x: -x[1])[:3]
            return "domain=%s; top3=%s" % (dom, ", ".join(f"{d}:{p:.2f}" for d, p in top))

        @tool
        def search_cvs(query: str, top_n: int = 20) -> str:
            """TF-IDF cosine search over the resume pool. Returns candidate ids with a similarity score."""
            res = e.search(query, int(top_n), self.candidates)
            st["found"] = [r for r, _ in res]
            return "; ".join(f"{e.cv_id(r)} (sim {s:.2f})" for r, s in res[:10]) + f" ... ({len(res)} found)"

        @tool
        def rank_candidates(skills: list[str]) -> str:
            """Score the candidates on the required skills and fuse TF-IDF similarity, skill overlap and domain probability. Returns the final top-10 ids."""
            st["skills"] = [s for s in skills if isinstance(s, str) and s.strip()]
            target, ranked = e.rank_hybrid(st.get("offer", ""), st["skills"], self.top_n, self.candidates)
            st["target"], st["ranking"] = target, ranked
            return "top%d: %s" % (self.top_n, ", ".join(f"{e.cv_id(r)} ({s:.2f})" for r, s, *_ in ranked))

        @tool
        def summarize_cv_tool(cv_id: str) -> str:
            """Two-sentence summary of an anonymised resume."""
            return summarize_cv(e.snippet(e.row_of(cv_id), 350), self.llm)

        return {"classify_domain": classify_domain, "search_cvs": search_cvs, "rank_candidates": rank_candidates, "summarize_cv": summarize_cv_tool}

    # ---- journal -----------------------------------------------------------
    def _log(self, kind, name, args=None, result="", seconds=0.0):
        self.journal.append({"step": len(self.journal) + 1, "kind": kind, "name": name, "args": args or {},
                             "result": str(result)[:300], "seconds": round(seconds, 2)})

    def _call(self, name, args, kind="tool"):
        t = time.time()
        try:
            out = self.tools[name].invoke(args)
        except Exception as ex:  # keep the agent alive on bad arguments
            out = f"ERROR: {ex}"
        self._log(kind, name, args, out, time.time() - t)
        return out

    # ---- run ---------------------------------------------------------------
    def run(self, offer: str):
        t0 = time.time()
        self.journal.clear(); self.state.clear(); self.state["offer"] = offer
        refusal = guard(offer)
        if refusal:
            self._log("guard", "refused", {}, refusal)
            return {"refused": True, "message": refusal, "journal": list(self.journal), "seconds": round(time.time() - t0, 2)}
        msgs = [SystemMessage(SYSTEM), HumanMessage("Job offer:\n" + offer)]
        called = []
        for _ in range(self.max_steps):
            t = time.time()
            ai = self.llm_tools.invoke(msgs)
            self._log("llm", "plan", {}, ai.content or "Appelle : " + ", ".join(c["name"] for c in ai.tool_calls), time.time() - t)
            msgs.append(ai)
            if not ai.tool_calls:
                break
            for c in ai.tool_calls:
                args = dict(c["args"])
                if c["name"] in ("classify_domain", "search_cvs") and not args.get("text" if c["name"] == "classify_domain" else "query"):
                    args["text" if c["name"] == "classify_domain" else "query"] = offer
                if c["name"] not in self.tools:
                    out = "ERROR: unknown tool"; self._log("tool", c["name"], args, out)
                else:
                    out = self._call(c["name"], args); called.append(c["name"])
                msgs.append(ToolMessage(content=str(out), tool_call_id=c["id"]))
            if "ranking" in self.state:
                break
        # verification: complete skipped steps so the shortlist is always produced
        if "target" not in self.state:
            self._call("classify_domain", {"text": offer}, "fallback")
        if "found" not in self.state:
            self._call("search_cvs", {"query": offer}, "fallback")
        if "ranking" not in self.state:
            t = time.time(); skills = extract_skills(offer, self.llm)
            self._log("fallback", "extract_skills", {}, skills, time.time() - t)
            self._call("rank_candidates", {"skills": skills}, "fallback")
        ranking = [{"id": self.e.cv_id(r), "score": round(s, 3), "similarity": round(sim, 3), "skill_overlap": round(ov, 3), "domain_prob": round(pd_, 3)}
                   for r, s, sim, ov, pd_ in self.state["ranking"]]
        return {"refused": False, "domain": self.state["target"], "skills": self.state["skills"], "ranking": ranking,
                "rows": [r for r, *_ in self.state["ranking"]], "tools_called": sorted(set(called)),
                "tool_choice_ok": len(EXPECTED_TOOLS & set(called)) / len(EXPECTED_TOOLS),
                "journal": list(self.journal), "seconds": round(time.time() - t0, 2)}
