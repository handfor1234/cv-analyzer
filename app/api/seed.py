"""Generate SIMULATED anonymous usage events (flagged simulated=1) so the dashboard has data to show.

Usage: python seed.py [n_sessions]
"""
import random
import sys
import time

from db import add_event, connect

DOMAINS = ["INFORMATION-TECHNOLOGY", "ACCOUNTANT", "HR", "CHEF", "TEACHER", "HEALTHCARE", "CONSTRUCTION", "AVIATION", "FITNESS"]
WEIGHTS = [26, 17, 14, 11, 8, 8, 6, 5, 5]


def main(n=120):
    random.seed(11)
    con = connect()
    con.execute("DELETE FROM events WHERE simulated=1")
    now = time.time()
    for s in range(n):
        sid = f"sim-{s:04d}"
        t = now - random.random() * 14 * 86400
        pages = random.choices(["search", "agent", "assistant", "skills", "overview"], [34, 26, 18, 12, 10], k=random.randint(2, 6))
        for p in pages:
            dur = int(random.lognormvariate(10.6, 0.7))  # median ~40 s
            add_event(con, sid, p, "page_view", duration_ms=dur, simulated=1, ts=t)
            t += dur / 1000 + random.random() * 20
            dom = random.choices(DOMAINS, WEIGHTS)[0]
            if p == "search":
                for _ in range(random.randint(1, 3)):
                    add_event(con, sid, p, "search", domain=dom, latency_ms=random.randint(20, 120), simulated=1, ts=t)
                    if random.random() < 0.5:
                        add_event(con, sid, "cv", "cv_open", domain=dom, simulated=1, ts=t + 3)
            elif p == "agent":
                lat = int(random.gauss(95000, 25000))
                add_event(con, sid, p, "agent_run", domain=dom, latency_ms=max(30000, lat), simulated=1, ts=t)
                if random.random() < 0.7:
                    add_event(con, sid, p, "agent_rating", rating=random.choices([1, 2, 3, 4, 5], [2, 4, 16, 38, 40])[0], simulated=1, ts=t + 10)
            elif p == "assistant":
                add_event(con, sid, p, "question", domain=dom, latency_ms=random.randint(8000, 30000), simulated=1, ts=t)
            elif p == "skills":
                add_event(con, sid, p, "skills_view", simulated=1, ts=t)
        if random.random() < 0.05:
            add_event(con, sid, "agent", "refused", simulated=1, ts=t)
    print("seeded", n, "simulated sessions")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 120)
