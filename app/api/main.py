"""FastAPI backend: search, classification, agent, RAG assistant, skills, web analytics.

Run: uvicorn main:app --port 8000   (from app/api). Serves the built React app from app/web/dist.
"""
import json
import os
import sys
import threading
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "src" / "agent"))
import db  # noqa: E402
from agent import CVAgent, guard  # noqa: E402
from engine import Engine  # noqa: E402
from llm import get_llm, rag_answer, summarize_cv  # noqa: E402
from rag import Retriever  # noqa: E402


def pick_model():
    if os.environ.get("OLLAMA_MODEL"):
        return os.environ["OLLAMA_MODEL"]
    try:
        import ollama
        names = {m.model for m in ollama.list().models}
        for cand in ("qwen2.5:3b", "qwen2.5:7b"):
            if cand in names:
                return cand
    except Exception:
        pass
    return "qwen2.5:3b"


MODEL = pick_model()
engine = Engine("all")
retriever = Retriever(engine)
con = db.connect()
SKILLS = json.loads((ROOT / "docs" / "skill_clusters.json").read_text()) if (ROOT / "docs" / "skill_clusters.json").exists() else {"k": 0, "clusters": {}}
PRED = engine.clf.predict(engine.X_all)          # predicted domain of every resume
llm_lock = threading.Lock()
JOBS: dict = {}

app = FastAPI(title="Intelligent CV Analyzer")


# ---------------------------------------------------------------- helpers
def card(row: int, score: float | None = None, n_words: int = 55):
    d = {"id": engine.cv_id(row), "label": engine.df.Category[row], "predicted": str(PRED[row]), "snippet": engine.snippet(row, n_words)}
    if score is not None:
        d["score"] = round(score, 3)
    return d


def log(session, feature, action, **kw):
    db.add_event(con, session or "anon", feature, action, **kw)


# ---------------------------------------------------------------- models
class SearchReq(BaseModel):
    query: str
    top_n: int = 10
    domain: str | None = None
    session: str | None = None


class OfferReq(BaseModel):
    offer: str
    session: str | None = None


class QuestionReq(BaseModel):
    question: str
    session: str | None = None


class EventReq(BaseModel):
    session: str
    feature: str
    action: str
    duration_ms: int = 0
    domain: str | None = None
    rating: int | None = None
    meta: dict | None = None


# ---------------------------------------------------------------- routes
@app.get("/api/meta")
def meta():
    counts = engine.df["Category"].value_counts().to_dict()
    return {"model": MODEL, "resumes": len(engine.df), "domains": sorted(counts), "counts": counts, "skills": sum(len(c["skills"]) for c in SKILLS["clusters"].values())}


@app.post("/api/search")
def search(req: SearchReq):
    t = time.time()
    if not req.query.strip():
        raise HTTPException(400, "empty query")
    dom, probs = engine.classify(req.query)
    res = engine.search(req.query, 200)
    if req.domain:
        res = [(r, s) for r, s in res if PRED[r] == req.domain]
    res = res[: req.top_n]
    ms = int((time.time() - t) * 1000)
    log(req.session, "search", "search", domain=req.domain or dom, latency_ms=ms)
    top = sorted(probs.items(), key=lambda x: -x[1])[:3]
    return {"query_domain": dom, "query_probs": [{"domain": d, "p": float(p)} for d, p in top], "ms": ms, "results": [card(r, s) for r, s in res]}


@app.get("/api/cv/{cid}")
def cv(cid: str, session: str | None = None):
    try:
        row = engine.row_of(cid)
    except IndexError:
        raise HTTPException(404, "unknown resume")
    text = engine.df.text[row]
    dom, probs = engine.classify(text)
    from engine import pp
    sk = json.loads((ROOT / "docs" / "skills_vocab.json").read_text())["skills"]
    found = [s for s in sk if all(t in engine.stem_sets[row] for t in pp.stem(pp.tokenize(pp.clean(s))))][:24]
    log(session, "cv", "cv_open", domain=dom)
    top = sorted(probs.items(), key=lambda x: -x[1])[:3]
    return {"id": cid, "label": engine.df.Category[row], "predicted": dom, "probs": [{"domain": d, "p": float(p)} for d, p in top],
            "text": " ".join(text.split()), "skills": found, "words": len(text.split())}


@app.post("/api/cv/{cid}/summary")
def summary(cid: str):
    row = engine.row_of(cid)
    with llm_lock:
        return {"summary": summarize_cv(engine.snippet(row, 350), get_llm(MODEL, 0.0))}


@app.post("/api/agent/run")
def agent_run(req: OfferReq):
    job_id = uuid.uuid4().hex[:10]
    refusal = guard(req.offer)
    if refusal:
        log(req.session, "agent", "refused")
        return {"job_id": job_id, "refused": True, "message": refusal}
    job = {"status": "queued", "agent": None, "result": None, "started": time.time()}
    JOBS[job_id] = job

    def work():
        with llm_lock:
            job["status"] = "running"
            agent = CVAgent(engine, MODEL, 0.0)
            job["agent"] = agent
            try:
                res = agent.run(req.offer)
                skills = res["skills"]
                for r, row in zip(res["ranking"], res["rows"]):
                    ov, matched = engine.skill_overlap(row, skills)
                    r.update(card(row, None, 40)); r["matched_skills"] = matched
                res["rows"] = None
                job["result"], job["status"] = res, "done"
                log(req.session, "agent", "agent_run", domain=res["domain"], latency_ms=int(res["seconds"] * 1000), meta={"job": job_id})
            except Exception as ex:  # surface the error to the UI instead of hanging
                job["status"], job["error"] = "error", str(ex)

    threading.Thread(target=work, daemon=True).start()
    return {"job_id": job_id, "refused": False}


@app.get("/api/agent/{job_id}")
def agent_status(job_id: str):
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "unknown job")
    agent = job["agent"]
    return {"status": job["status"], "elapsed": round(time.time() - job["started"], 1), "journal": list(agent.journal) if agent else [],
            "result": job["result"], "error": job.get("error")}


@app.post("/api/assistant")
def assistant(req: QuestionReq):
    t = time.time()
    rows = retriever.search(req.question, 3, "w2v")
    docs = [(engine.cv_id(r), engine.df.text[r]) for r in rows]
    with llm_lock:
        answer = rag_answer(req.question, docs, get_llm(MODEL, 0.0))
    dom, _ = engine.classify(req.question)
    ms = int((time.time() - t) * 1000)
    log(req.session, "assistant", "question", domain=dom, latency_ms=ms)
    return {"answer": answer, "sources": [card(r, None, 60) for r in rows], "ms": ms}


@app.get("/api/skills")
def skills():
    return SKILLS


@app.post("/api/events")
def event(e: EventReq):
    db.add_event(con, e.session, e.feature, e.action, e.duration_ms, e.domain, None, e.rating, e.meta)
    return {"ok": True}


@app.get("/api/analytics")
def analytics(source: str = "all"):
    if source not in ("all", "real", "simulated"):
        raise HTTPException(400, "bad source")
    return db.analytics(con, source)


@app.get("/api/results")
def results():
    """Offline evaluation results (chapters 01-03) shown on the overview page."""
    out = {}
    for name in ("representation_comparison.csv", "results_agent.csv", "results_prompt_temperature.csv", "results_retrieval.csv", "clustering_comparison.csv"):
        p = ROOT / "docs" / name
        if p.exists():
            import pandas as pd
            out[name.removesuffix(".csv")] = json.loads(pd.read_csv(p).round(3).to_json(orient="records"))
    p = ROOT / "docs" / "results_ch02.json"
    if p.exists():
        out["classification"] = json.loads(p.read_text())
    return out


# ---------------------------------------------------------------- static frontend
DIST = HERE.parents[0] / "web" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def spa(path: str):
        f = DIST / path
        return FileResponse(f if f.is_file() else DIST / "index.html")
