"""Ollama helpers: skill extraction (two prompt variants), CV summary, grounded RAG answer."""
import json
import re

from langchain_ollama import ChatOllama

MODEL = "qwen2.5:3b"

PROMPTS = {
    # Variant A: minimal instruction.
    "basic": "List the skills required by this job offer. Answer with a JSON array of short strings only.\n\n"
             "Job offer:\n{offer}",
    # Variant B: role + constraints + output format.
    "structured": "You are a recruiting assistant. Extract the 8 to 12 most important required skills "
                  "(hard skills, tools, domain knowledge) from the job offer.\n"
                  "Rules: short noun phrases of 1-3 words, no sentences, no duplicates, only skills stated or clearly "
                  "implied by the offer. Output ONLY a JSON array of strings.\n\nJob offer:\n{offer}\n\nJSON:",
}


def get_llm(model: str = MODEL, temperature: float = 0.0, **kw) -> ChatOllama:
    return ChatOllama(model=model, temperature=temperature, num_ctx=kw.pop("num_ctx", 8192), **kw)


def parse_list(text: str):
    """Parse a JSON array of strings; fall back to line/comma splitting."""
    m = re.search(r"\[.*?\]", text, flags=re.S)
    if m:
        try:
            return [str(s).strip() for s in json.loads(m.group(0)) if str(s).strip()]
        except json.JSONDecodeError:
            pass
    parts = re.split(r"[\n,;]", text)
    return [re.sub(r"^[\s\-\*\d\.\)\"']+|[\"'\s]+$", "", p) for p in parts if len(p.strip()) > 2]


def extract_skills(offer: str, llm=None, prompt: str = "structured"):
    llm = llm or get_llm()
    out = llm.invoke(PROMPTS[prompt].format(offer=offer)).content
    seen, skills = set(), []
    for s in parse_list(out):
        if s.lower() not in seen:
            seen.add(s.lower()); skills.append(s)
    return skills


def summarize_cv(text: str, llm=None) -> str:
    llm = llm or get_llm()
    msg = ("Summarise this anonymised resume in 2 short sentences: main domain, key skills, seniority. "
           "Do not invent facts. Do not include any personal data.\n\nResume:\n" + " ".join(text.split()[:350]))
    return llm.invoke(msg).content.strip()


def rag_answer(question: str, docs: list, llm=None) -> str:
    """docs = [(cv_id, text)]. Answer only from the given resumes and cite ids."""
    llm = llm or get_llm()
    ctx = "\n\n".join(f"[CV {i}] " + " ".join(t.split()[:150]) for i, t in docs)
    msg = ("You are a recruiting assistant. Answer the question using ONLY the resumes below.\n"
           "Write 2 to 4 complete sentences in English. For each resume you mention, say what evidence it contains "
           "(roles, skills, years) and cite it as [CV 123] right after the claim. Never mention names, links or contact details. "
           "If the resumes do not contain the answer, say so.\n\n" + ctx + f"\n\nQuestion: {question}\nAnswer:")
    return llm.invoke(msg).content.strip()
