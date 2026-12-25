# Intelligent CV Analyzer

NLP & Web Analytics end-of-module project (IRSI 3, FST Marrakech, 2026-2027).

The system analyses English resumes: it predicts their professional domain, groups skills into families, answers questions about the resumes, and proposes a ranked top 10 for a job offer. The recruiter keeps the final decision.

Author: HANDACHE Mohammed

## How it works

| Part | Methods |
|---|---|
| Text processing | cleaning, stop words, Porter stemming |
| Representations | Bag of Words, TF-IDF, Word2Vec |
| Domain classification | Naive Bayes, KNN |
| Skill families | K-means, hierarchical clustering |
| Assistant (RAG) | Word2Vec + ChromaDB retrieval, answer by a local LLM |
| Agent | LLM (skills), Naive Bayes (domain), TF-IDF (search), then a score |
| Application | React, FastAPI, SQLite usage analytics |

## Structure

- `notebooks/`: the four steps, in order (01 to 04)
- `src/`: preprocessing, model tuning, agent and experiments
- `app/api`, `app/web`: backend and frontend
- `docs/`: result files read by the application and the notebooks

## Install

Requires Python 3.13, Node.js 22 and [Ollama](https://ollama.com).

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m nltk.downloader stopwords wordnet omw-1.4 averaged_perceptron_tagger_eng
ollama pull qwen2.5:3b
```

Download the [Kaggle Resume Dataset](https://www.kaggle.com/datasets/snehaanbhawal/resume-dataset) and put `Resume.csv` in `data/raw/`. The resumes are not included in this repository.

Then run `notebooks/01_nlp_preprocessing_representations.ipynb`: it creates the processed corpus that the application needs.

## Run the application

```powershell
cd app/web; npm install; npm run build
cd ../api; ..\..\.venv\Scripts\python -m uvicorn main:app --port 8000
```

Open http://localhost:8000. To fill the dashboard with simulated events: `..\..\.venv\Scripts\python seed.py 150` from `app/api`.
