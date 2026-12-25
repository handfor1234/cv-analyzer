"""RAG retrieval: ChromaDB (Word2Vec document vectors) next to the TF-IDF search of the engine."""
from pathlib import Path

import numpy as np
from gensim.models import Word2Vec

from engine import ROOT, Engine, normalize

W2V_PATH = ROOT / "data" / "processed" / "w2v.model"
CHROMA_PATH = ROOT / "chroma_db"


class Retriever:
    def __init__(self, engine: Engine):
        import chromadb
        self.e = engine
        if W2V_PATH.exists():
            self.w2v = Word2Vec.load(str(W2V_PATH))
        else:
            self.w2v = Word2Vec(engine.df["stem"].tolist(), vector_size=100, window=5, min_count=3, workers=4, epochs=30, seed=42)
            self.w2v.save(str(W2V_PATH))
        client = chromadb.PersistentClient(path=str(CHROMA_PATH))
        self.col = client.get_or_create_collection("resumes", metadata={"hnsw:space": "cosine"})
        if self.col.count() != len(engine.df):
            try:
                client.delete_collection("resumes")
            except Exception:
                pass
            self.col = client.create_collection("resumes", metadata={"hnsw:space": "cosine"})
            self.col.add(ids=[str(i) for i in range(len(engine.df))], embeddings=[self._emb(t) for t in engine.df["stem"]],
                         metadatas=[{"category": c} for c in engine.df["Category"]])

    def _emb(self, tokens):
        v = [self.w2v.wv[t] for t in tokens if t in self.w2v.wv]
        return (np.mean(v, axis=0) if v else np.zeros(self.w2v.vector_size)).tolist()

    def search(self, query: str, k: int = 3, mode: str = "tfidf"):
        """Returns [row_index] of the k best resumes."""
        if mode == "w2v":
            res = self.col.query(query_embeddings=[self._emb(normalize(query).split())], n_results=k)
            return [int(i) for i in res["ids"][0]]
        return [r for r, _ in self.e.search(query, k)]
