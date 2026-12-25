"""Tune Naive Bayes and KNN on each representation with the protocol of notebook 02.

5-fold cross-validation on the 823 training resumes only; the 206 test resumes are scored once.
Usage: python src/ml/tune_representations.py bow|tfidf|w2v|merge
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import ParameterGrid, StratifiedKFold, train_test_split
from sklearn.naive_bayes import GaussianNB, MultinomialNB
from sklearn.neighbors import KNeighborsClassifier

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
BOILER = ["summary", "highlight", "experience", "skill", "accomplishment", "qualification", "professional", "work",
          "history", "education", "training", "year", "responsible", "including", "expertise"]
CV = StratifiedKFold(5, shuffle=True, random_state=42)
KNN_GRID = {"n_neighbors": [5, 9, 15], "weights": ["uniform", "distance"]}


def load():
    df = pd.read_pickle(ROOT / "data/processed/corpus.pkl")
    tr, te = train_test_split(df.index, test_size=0.2, stratify=df["Category"], random_state=42)
    return df.loc[tr, "stem"], df.loc[te, "stem"], df.loc[tr, "Category"].to_numpy(), df.loc[te, "Category"].to_numpy()


def row(rep, model, cv_f1, params, y, p):
    return dict(representation=rep, model=model, cv_f1=round(cv_f1, 4), accuracy=round(accuracy_score(y, p), 4),
                precision=round(precision_score(y, p, average="macro"), 4),
                recall=round(recall_score(y, p, average="macro"), 4),
                f1_macro=round(f1_score(y, p, average="macro"), 4), params=json.dumps(params))


def tune(rep, features, nb, nb_grid):
    """features: list of (params, [(train, val) matrices per fold], full train matrix, test matrix)."""
    _, _, ytr, yte = load()
    folds = list(CV.split(ytr, ytr))
    rows = []
    for name, clf, grid in [("NaiveBayes", nb, nb_grid), ("KNN", KNeighborsClassifier(metric="cosine"), KNN_GRID)]:
        best = None
        for params, per_fold, Xtr, Xte in features:
            for g in ParameterGrid(grid):
                s = np.mean([f1_score(ytr[va], clf.set_params(**g).fit(A, ytr[tr]).predict(B), average="macro")
                             for (tr, va), (A, B) in zip(folds, per_fold)])
                if best is None or s > best[0]:
                    best = (s, {**params, **g}, g, Xtr, Xte)
        s, params, g, Xtr, Xte = best
        rows.append(row(rep, name, s, params, yte, clf.set_params(**g).fit(Xtr, ytr).predict(Xte)))
        print(rows[-1], flush=True)
    return rows


def sparse_features(cls, extra):
    dtr, dte, ytr, _ = load()
    a, b = dtr.map(" ".join).to_numpy(), dte.map(" ".join).to_numpy()
    out = []
    for ng in [(1, 1), (1, 2)]:
        for max_df in [0.5, 1.0]:
            for sw in [None, BOILER]:
                make = lambda: cls(min_df=2, ngram_range=ng, max_df=max_df, stop_words=sw, **extra)
                per_fold = []
                for tr, va in CV.split(ytr, ytr):
                    v = make()
                    per_fold.append((v.fit_transform(a[tr]), v.transform(a[va])))
                v = make()
                out.append((dict(ngram=ng, max_df=max_df, boiler=bool(sw)), per_fold, v.fit_transform(a), v.transform(b)))
    return out


def w2v_vectors(train, others, size, window):
    from gensim.models import Word2Vec
    m = Word2Vec(train, vector_size=size, window=window, min_count=3, workers=1, epochs=30, seed=42)
    vec = lambda d: np.mean([m.wv[t] for t in d if t in m.wv] or [np.zeros(size)], axis=0)
    return [np.array([vec(d) for d in docs]) for docs in [train, *others]]


def w2v_features():
    from joblib import Parallel, delayed
    dtr, dte, ytr, _ = load()
    a, b = dtr.tolist(), dte.tolist()
    grid = [(s, w) for s in (100, 200) for w in (5, 10)]
    jobs = []
    for s, w in grid:
        for tr, va in CV.split(ytr, ytr):
            jobs.append(([a[i] for i in tr], [[a[i] for i in va]], s, w))
        jobs.append((a, [b], s, w))
    res = Parallel(n_jobs=4)(delayed(w2v_vectors)(*j) for j in jobs)
    return [(dict(size=s, window=w), [tuple(r) for r in res[6 * i:6 * i + 5]], *res[6 * i + 5])
            for i, (s, w) in enumerate(grid)]


if __name__ == "__main__":
    what = sys.argv[1]
    alpha = {"alpha": [0.03, 0.1, 0.3, 1.0]}
    if what == "merge":
        out = pd.concat([pd.read_csv(DOCS / f"_tuned_{k}.csv") for k in ("bow", "tfidf", "w2v")])
        out.to_csv(DOCS / "representation_comparison_tuned.csv", index=False)
        for k in ("bow", "tfidf", "w2v"):
            (DOCS / f"_tuned_{k}.csv").unlink()
        print(out.drop(columns="params").to_string(index=False))
        sys.exit()
    if what == "bow":
        r = tune("BoW", sparse_features(CountVectorizer, {}), MultinomialNB(), alpha)
    elif what == "tfidf":
        r = tune("TF-IDF", sparse_features(TfidfVectorizer, {"sublinear_tf": True}), MultinomialNB(), alpha)
    else:
        r = tune("Word2Vec", w2v_features(), GaussianNB(), {"var_smoothing": [1e-9, 1e-3, 1e-2, 1e-1]})
    pd.DataFrame(r).to_csv(DOCS / f"_tuned_{what}.csv", index=False)
