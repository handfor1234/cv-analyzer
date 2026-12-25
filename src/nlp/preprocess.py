"""Text preprocessing for the Resume corpus (chapter 01)."""
import re

import pandas as pd
from nltk import pos_tag
from nltk.corpus import stopwords, wordnet
from nltk.stem import PorterStemmer, WordNetLemmatizer

# 9 well-separated professional domains (~100-120 resumes each).
# ADVOCATE was dropped: its resumes overlap HEALTHCARE/HR (F1 0.41; CV F1 macro
# rises from 0.755 to 0.812 without it, see notebook 02).
CATEGORIES = [
    "INFORMATION-TECHNOLOGY", "HEALTHCARE", "CHEF", "TEACHER",
    "CONSTRUCTION", "AVIATION", "FITNESS", "ACCOUNTANT", "HR",
]

# Placeholder words from the anonymised resume source: no discriminative value.
EXTRA_STOPWORDS = {"city", "state", "company", "name", "current"}
STOP = set(stopwords.words("english")) | EXTRA_STOPWORDS

_stemmer = PorterStemmer()
_lemmatizer = WordNetLemmatizer()


def _drop_title(text):
    """Remove the leading job title (<= 10 words), which leaks the label.

    The title ends at the first newline or run of 3+ spaces, e.g.
    'HR SPECIALIST, US HR OPERATIONS     Summary ...'.
    """
    stripped = text.lstrip()
    parts = re.split(r"\n|\s{3,}", stripped, maxsplit=1)
    if len(parts) == 2 and len(parts[0].split()) <= 10:
        return parts[1]
    return stripped


def load_corpus(path, categories=CATEGORIES):
    """Load the CSV, keep the chosen categories, drop the title line.

    The first line of each resume is a job title that leaks the label,
    so it is removed before any processing.
    """
    df = pd.read_csv(path, usecols=["ID", "Resume_str", "Category"])
    df = df[df["Category"].isin(categories)].dropna(subset=["Resume_str"]).copy()
    df["text"] = df["Resume_str"].map(_drop_title)
    df = df[df["text"].str.split().str.len() > 20]
    return df[["ID", "Category", "text"]].reset_index(drop=True)


def clean(text):
    """Lowercase, remove urls/emails/digits/punctuation, collapse spaces."""
    text = text.lower()
    text = re.sub(r"https?://\S+|www\.\S+|\S+@\S+", " ", text)
    text = re.sub(r"[^a-z\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def tokenize(text):
    """Tokens of 3+ letters, stop words removed."""
    return [t for t in re.findall(r"[a-z]{3,}", text) if t not in STOP]


def stem(tokens):
    return [_stemmer.stem(t) for t in tokens]


def _wn_pos(tag):
    return {"J": wordnet.ADJ, "V": wordnet.VERB, "R": wordnet.ADV}.get(tag[0], wordnet.NOUN)


def lemmatize(tokens):
    """WordNet lemmatization using POS tags."""
    return [_lemmatizer.lemmatize(w, _wn_pos(t)) for w, t in pos_tag(tokens)]
