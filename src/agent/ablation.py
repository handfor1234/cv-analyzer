"""Ablation of the hybrid score (no LLM call): which term brings the gain?

Reuses the skills logged in docs/agent_journal.jsonl and the candidate sets of run_experiments.py (seed 7),
then repeats the comparison on 100 other candidate draws. Usage: python ablation.py
"""
import json

import numpy as np
import pandas as pd

from engine import ROOT, Engine, normalize
from scenarios import SCENARIOS

CONFIGS = {  # (use skills, weights: similarity, skill overlap, domain probability)
    "similarity": (False, (1, 0, 0)), "similarity+skills": (True, (0.4, 0.3, 0)),
    "similarity+domain": (False, (0.4, 0, 0.3)), "full score": (True, (0.4, 0.3, 0.3)),
}
e = Engine("test")
skills = {j["scenario"]: j["skills"] for j in map(json.loads, open(ROOT / "docs" / "agent_journal.jsonl", encoding="utf8"))}
cat = e.df.Category


def draw(rng, domain):
    rel = [i for i in e.test_idx if cat[i] == domain]
    non = [i for i in e.test_idx if cat[i] != domain]
    c = list(rng.choice(rel, 10, replace=False)) + list(rng.choice(non, 30, replace=False))
    rng.shuffle(c)
    return c


def components(sc, sk):
    """Raw score components of every test resume for one offer (computed once, then subset per draw)."""
    pool = np.asarray(e.test_idx)
    target, _ = e.classify(sc["offer"])
    q = e.vec.transform([normalize(sc["offer"] + " " + " ".join(sk))])
    sim = (e.X_all[pool] @ q.T).toarray().ravel()
    ov = np.array([e.skill_overlap(int(r), sk)[0] for r in pool])
    return sim, ov, e.domain_proba(pool)[:, e.domains.index(target)]


COMP = {(s["id"], use): components(s, skills[s["id"]] if use else []) for s in SCENARIOS for use in (False, True)}
POS = {int(r): n for n, r in enumerate(e.test_idx)}


def scores(cand, sc):
    ix, out = [POS[int(c)] for c in cand], {}
    good = np.array([cat[c] == sc["domain"] for c in cand])
    for name, (use, w) in CONFIGS.items():  # same formula as Engine.rank_hybrid
        sim, ov, dom = (c[ix] for c in COMP[sc["id"], use])
        s = w[0] * sim / (sim.max() or 1) + w[1] * ov + w[2] * dom
        out[name] = good[np.argsort(-s)[:10]].mean()
    return out


rng = np.random.default_rng(7)
first = pd.DataFrame([scores(draw(rng, s["domain"]), s) for s in SCENARIOS])
rng = np.random.default_rng(2026)
many = np.array([[list(scores(draw(rng, s["domain"]), s).values()) for s in SCENARIOS] for _ in range(100)])
means = many.mean(axis=1)  # one mean P@10 per draw
res = pd.DataFrame({"P@10 (reported sets)": first.mean(), "P@10 (100 draws)": means.mean(0), "std over draws": means.std(0)}, index=list(CONFIGS)).round(3)
res.to_csv(ROOT / "docs" / "results_ablation.csv")
print(first, res, sep="\n")
print("per offer:", pd.DataFrame(many.mean(0), columns=list(CONFIGS), index=[s["domain"] for s in SCENARIOS]).round(2), sep="\n")
for a in ("similarity", "similarity+domain"):
    d = means[:, 3] - means[:, list(CONFIGS).index(a)]
    print("full -", a, d.mean().round(3), "draws better", (d > 1e-9).sum(), "worse", (d < -1e-9).sum())
