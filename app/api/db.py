"""SQLite event store for web analytics (anonymous session ids, no personal data)."""
import json
import sqlite3
import time
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "events.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts REAL NOT NULL,
  session TEXT NOT NULL,
  feature TEXT NOT NULL,      -- overview | search | agent | assistant | skills | dashboard | cv
  action TEXT NOT NULL,       -- page_view | search | agent_run | agent_rating | question | cv_open | refused ...
  duration_ms INTEGER DEFAULT 0,
  domain TEXT,                -- domain searched / detected (predicted)
  latency_ms INTEGER,
  rating INTEGER,
  meta TEXT,
  simulated INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
"""


def connect():
    con = sqlite3.connect(DB_PATH, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    return con


def add_event(con, session, feature, action, duration_ms=0, domain=None, latency_ms=None, rating=None, meta=None, simulated=0, ts=None):
    con.execute("INSERT INTO events(ts,session,feature,action,duration_ms,domain,latency_ms,rating,meta,simulated) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (ts or time.time(), session, feature, action, int(duration_ms or 0), domain, latency_ms, rating, json.dumps(meta or {}), simulated))
    con.commit()


def analytics(con, source="all"):
    """KPIs for the dashboard. source: all | real | simulated."""
    where = {"all": "1=1", "real": "simulated=0", "simulated": "simulated=1"}[source]
    q = lambda sql, *a: [dict(r) for r in con.execute(sql, a).fetchall()]
    one = lambda sql: con.execute(sql).fetchone()[0]
    sessions = one(f"SELECT COUNT(DISTINCT session) FROM events WHERE {where}")
    total_ms = one(f"SELECT COALESCE(SUM(duration_ms),0) FROM events WHERE {where} AND action='page_view'")
    return {
        "source": source,
        "kpis": {
            "sessions": sessions,
            "events": one(f"SELECT COUNT(*) FROM events WHERE {where}"),
            "searches": one(f"SELECT COUNT(*) FROM events WHERE {where} AND action='search'"),
            "agent_runs": one(f"SELECT COUNT(*) FROM events WHERE {where} AND action='agent_run'"),
            "questions": one(f"SELECT COUNT(*) FROM events WHERE {where} AND action='question'"),
            "avg_session_s": round(total_ms / 1000 / sessions, 1) if sessions else 0,
            "avg_agent_latency_s": round((one(f"SELECT COALESCE(AVG(latency_ms),0) FROM events WHERE {where} AND action='agent_run'")) / 1000, 1),
            "avg_rating": round(one(f"SELECT COALESCE(AVG(rating),0) FROM events WHERE {where} AND action='agent_rating'"), 2),
            "refusals": one(f"SELECT COUNT(*) FROM events WHERE {where} AND action='refused'"),
        },
        "domains": q(f"SELECT domain, COUNT(*) n FROM events WHERE {where} AND domain IS NOT NULL AND action IN ('search','agent_run','question') GROUP BY domain ORDER BY n DESC"),
        "features": q(f"SELECT feature, COUNT(*) n FROM events WHERE {where} AND action IN ('search','agent_run','question','cv_open','skills_view') GROUP BY feature ORDER BY n DESC"),
        "time_by_feature": q(f"SELECT feature, ROUND(SUM(duration_ms)/1000.0) seconds FROM events WHERE {where} AND action='page_view' GROUP BY feature ORDER BY seconds DESC"),
        "daily": q(f"SELECT date(ts,'unixepoch') day, COUNT(*) n FROM events WHERE {where} GROUP BY day ORDER BY day"),
        "ratings": q(f"SELECT rating, COUNT(*) n FROM events WHERE {where} AND action='agent_rating' GROUP BY rating ORDER BY rating"),
    }
