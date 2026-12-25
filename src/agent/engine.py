"""Classic NLP engine shared by the agent, the evaluation and the web API.

TF-IDF search + Naive Bayes domain classifier + dictionary skill matching.
Fitted on the same 80/20 split as notebooks 01-03 (random_state=42).
"""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src" / "nlp"))
import preprocess as pp  # noqa: E402


_PII = [
    (re.compile(r"https?://\S+|www\.\S+|\b\S+\.(?:com|net|org)/\S*", re.I), "[lien masqué]"),
    (re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b"), "[e-mail masqué]"),
    (re.compile(r"(?<!\w)(?:\+?\d[\d\s().-]{8,}\d)(?!\w)"), "[numéro masqué]"),
]


def redact(text: str) -> str:
    """Mask links, e-mail addresses and phone numbers (the public corpus still contains some)."""
    for pat, rep in _PII:
        text = pat.sub(rep, text)
    return text


def normalize(text: str) -> str:
    """Same chain as notebook 01: clean -> stop words -> Porter stemming."""
    return " ".join(pp.stem(pp.tokenize(pp.clean(text))))


class Engine:
    def __init__(self, pool: str = "all"):
        df = pd.read_pickle(ROOT / "data" / "processed" / "corpus.pkl").reset_index(drop=True)
        df["doc"] = df["stem"].map(" ".join)
        df["text"] = df["text"].map(redact)
        idx_tr, idx_te = train_test_split(df.index, test_size=0.2, stratify=df["Category"], random_state=42)
        self.df, self.train_idx, self.test_idx = df, np.array(idx_tr), np.array(idx_te)
        self.vec = TfidfVectorizer(min_df=2, max_df=0.5, ngram_range=(1, 2), sublinear_tf=True)
        self.X_train = self.vec.fit_transform(df.loc[idx_tr, "doc"])
        self.clf = MultinomialNB(alpha=0.3).fit(self.X_train, df.loc[idx_tr, "Category"])
        self.pool_idx = np.arange(len(df)) if pool == "all" else self.test_idx
        self.X_all = self.vec.transform(df["doc"])
        self.stem_sets = [set(s) for s in df["stem"]]
        self.domains = list(self.clf.classes_)

    # ---- tools -----------------------------------------------------------
    def search(self, query: str, top_n: int = 10, candidates=None):
        """Cosine TF-IDF search. Returns [(row_index, score)]."""
        idx = self.pool_idx if candidates is None else np.asarray(candidates)
        q = self.vec.transform([normalize(query)])
        sims = (self.X_all[idx] @ q.T).toarray().ravel()
        order = np.argsort(-sims)[:top_n]
        return [(int(idx[i]), float(sims[i])) for i in order]

    def classify(self, text: str):
        """Naive Bayes domain prediction -> (best domain, {domain: proba})."""
        p = self.clf.predict_proba(self.vec.transform([normalize(text)]))[0]
        probs = dict(zip(self.domains, p.round(4)))
        return max(probs, key=probs.get), probs

    def domain_proba(self, rows) -> np.ndarray:
        return self.clf.predict_proba(self.X_all[np.asarray(rows)])

    def skill_overlap(self, row: int, skills):
        """Share of requested skills whose stems all occur in the resume."""
        matched = []
        for s in skills:
            stems = pp.stem(pp.tokenize(pp.clean(s)))
            if stems and all(t in self.stem_sets[row] for t in stems):
                matched.append(s)
        return (len(matched) / len(skills) if skills else 0.0), matched

    def snippet(self, row: int, n_words: int = 60) -> str:
        return " ".join(self.df.loc[row, "text"].split()[:n_words])

    def cv_id(self, row: int) -> str:
        return str(self.df.loc[row, "ID"])

    def row_of(self, cid) -> int:
        return int(self.df.index[self.df["ID"].astype(str) == str(cid)][0])

    # ---- hybrid ranking ----------------------------------------------------
    def rank_hybrid(self, offer: str, skills, top_n: int = 10, candidates=None, weights=(0.4, 0.3, 0.3)):
        """Fuse TF-IDF similarity, skill overlap and P(target domain | resume)."""
        idx = self.pool_idx if candidates is None else np.asarray(candidates)
        target, _ = self.classify(offer)
        q = self.vec.transform([normalize(offer + " " + " ".join(skills))])
        sim = (self.X_all[idx] @ q.T).toarray().ravel()
        sim = sim / sim.max() if sim.max() > 0 else sim
        ov = np.array([self.skill_overlap(int(r), skills)[0] for r in idx])
        pd_ = self.domain_proba(idx)[:, self.domains.index(target)]
        score = weights[0] * sim + weights[1] * ov + weights[2] * pd_
        order = np.argsort(-score)[:top_n]
        return target, [(int(idx[i]), float(score[i]), float(sim[i]), float(ov[i]), float(pd_[i])) for i in order]
