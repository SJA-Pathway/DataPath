"""Generate the fictional job postings dataset in data/postings.json.

Nothing here is real: roles, salaries and trends are invented with documented,
deliberately simple rules so contributors can check that the analysis recovers
them. The random generator is seeded, so every run produces the same file.

Run: python -m datapath.generate
"""
from __future__ import annotations

import argparse
import json
import math
import random
from pathlib import Path

SEED = 2026
N_POSTINGS = 2400

MONTHS = [f"{y}-{m:02d}" for y in (2025, 2026) for m in range(1, 13)]

# Base annual salary (USD) for a mid-level role in the reference region.
ROLES = {
    "Data Analyst": 78_000,
    "Product Analyst": 92_000,
    "BI Developer": 88_000,
    "Analytics Engineer": 112_000,
    "Data Engineer": 124_000,
    "Data Scientist": 128_000,
    "ML Engineer": 142_000,
}
SENIORITY = {"Junior": 0.72, "Mid": 1.0, "Senior": 1.32, "Lead": 1.58}
REGIONS = {"North America": 1.0, "UK": 0.74, "Europe": 0.7, "India": 0.32, "Remote (global)": 0.82}

# Skill: (premium as a share of salary, {role: base probability}, monthly trend in probability)
SKILLS = {
    "SQL":         (0.00, {"*": 0.85}, 0.0),
    "Python":      (0.03, {"*": 0.55, "Data Scientist": 0.95, "ML Engineer": 0.97, "Data Engineer": 0.9, "Data Analyst": 0.45, "BI Developer": 0.25}, 0.004),
    "Excel":       (-0.04, {"*": 0.15, "Data Analyst": 0.65, "Product Analyst": 0.4, "BI Developer": 0.45}, -0.006),
    "Tableau":     (0.0, {"*": 0.08, "Data Analyst": 0.45, "BI Developer": 0.55, "Product Analyst": 0.3}, -0.002),
    "Power BI":    (0.0, {"*": 0.06, "Data Analyst": 0.4, "BI Developer": 0.7}, 0.002),
    "dbt":         (0.05, {"*": 0.05, "Analytics Engineer": 0.75, "Data Engineer": 0.35, "Data Analyst": 0.12}, 0.012),
    "Airflow":     (0.04, {"*": 0.04, "Data Engineer": 0.6, "Analytics Engineer": 0.3, "ML Engineer": 0.25}, 0.0),
    "Spark":       (0.05, {"*": 0.04, "Data Engineer": 0.55, "ML Engineer": 0.3, "Data Scientist": 0.2}, -0.004),
    "Snowflake":   (0.03, {"*": 0.06, "Analytics Engineer": 0.55, "Data Engineer": 0.45, "BI Developer": 0.2}, 0.008),
    "Statistics":  (0.03, {"*": 0.15, "Data Scientist": 0.75, "Product Analyst": 0.5, "Data Analyst": 0.3}, 0.0),
    "A/B testing": (0.04, {"*": 0.04, "Product Analyst": 0.65, "Data Scientist": 0.4}, 0.003),
    "scikit-learn": (0.03, {"*": 0.03, "Data Scientist": 0.6, "ML Engineer": 0.45}, -0.002),
    "PyTorch":     (0.07, {"*": 0.01, "ML Engineer": 0.6, "Data Scientist": 0.25}, 0.006),
    "LLMs / RAG":  (0.09, {"*": 0.01, "ML Engineer": 0.25, "Data Scientist": 0.12, "Data Engineer": 0.04}, 0.014),
    "R":           (0.0, {"*": 0.02, "Data Scientist": 0.35, "Data Analyst": 0.15}, -0.007),
    "Hadoop":      (0.0, {"*": 0.01, "Data Engineer": 0.25}, -0.009),
    "Looker":      (0.01, {"*": 0.04, "Analytics Engineer": 0.35, "BI Developer": 0.3, "Product Analyst": 0.25}, 0.002),
    "Kubernetes":  (0.05, {"*": 0.01, "ML Engineer": 0.4, "Data Engineer": 0.2}, 0.003),
}

ROLE_MIX = {"Data Analyst": 0.22, "Product Analyst": 0.1, "BI Developer": 0.1, "Analytics Engineer": 0.12, "Data Engineer": 0.19, "Data Scientist": 0.15, "ML Engineer": 0.12}
SEN_MIX = {"Junior": 0.2, "Mid": 0.38, "Senior": 0.3, "Lead": 0.12}
REGION_MIX = {"North America": 0.32, "UK": 0.14, "Europe": 0.2, "India": 0.2, "Remote (global)": 0.14}


def _choice(rng: random.Random, mix: dict[str, float]) -> str:
    r, acc = rng.random(), 0.0
    for k, w in mix.items():
        acc += w
        if r <= acc:
            return k
    return k


def skill_probability(skill: str, role: str, month_index: int) -> float:
    _, base, trend = SKILLS[skill]
    p = base.get(role, base["*"]) + trend * (month_index - 11.5) * (1 if base.get(role, base["*"]) > 0.05 else 0.35)
    return max(0.0, min(0.98, p))


def generate(n: int = N_POSTINGS, seed: int = SEED) -> list[dict]:
    rng = random.Random(seed)
    rows = []
    for i in range(n):
        # Slightly more postings later in the period.
        mi = min(23, int(24 * math.sqrt(rng.random()) if rng.random() < 0.5 else 24 * rng.random()))
        role = _choice(rng, ROLE_MIX)
        sen = _choice(rng, SEN_MIX)
        region = _choice(rng, REGION_MIX)
        skills = [s for s in SKILLS if rng.random() < skill_probability(s, role, mi)]
        premium = sum(SKILLS[s][0] for s in skills)
        salary = ROLES[role] * SENIORITY[sen] * REGIONS[region] * (1 + premium) * (1 + 0.0025 * mi)
        salary *= math.exp(rng.gauss(0, 0.15))
        rows.append({
            "id": f"P{i + 1:05d}",
            "month": MONTHS[mi],
            "role": role,
            "seniority": sen,
            "region": region,
            "skills": skills,
            "salary": int(round(salary, -2)),
        })
    rows.sort(key=lambda r: (r["month"], r["id"]))
    return rows


def to_compact(rows: list[dict]) -> dict:
    """Columnar, index-encoded form used by the website (about 4x smaller)."""
    roles, sens, regs, skills = list(ROLES), list(SENIORITY), list(REGIONS), list(SKILLS)
    return {
        "_comment": "Fictional job postings generated by datapath/generate.py. Not real data.",
        "months": MONTHS, "roles": roles, "seniority": sens, "regions": regs, "skills": skills,
        "columns": ["month", "role", "seniority", "region", "salary", "skills"],
        "rows": [[MONTHS.index(r["month"]), roles.index(r["role"]), sens.index(r["seniority"]), regs.index(r["region"]), r["salary"],
                  [skills.index(s) for s in r["skills"]]] for r in rows],
    }


def from_compact(data: dict) -> list[dict]:
    m, ro, se, rg, sk = data["months"], data["roles"], data["seniority"], data["regions"], data["skills"]
    return [{"id": f"P{i + 1:05d}", "month": m[a], "role": ro[b], "seniority": se[c], "region": rg[d], "salary": s, "skills": [sk[k] for k in ks]}
            for i, (a, b, c, d, s, ks) in enumerate(data["rows"])]


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate fictional job postings.")
    parser.add_argument("--output", type=Path,
                        default=Path(__file__).resolve().parent.parent / "data" / "postings.json",
                        help="Destination file (default: data/postings.json)")
    out = parser.parse_args().output
    out.write_text(json.dumps(to_compact(generate()), separators=(",", ":")) + "\n")
    print(f"Wrote {N_POSTINGS} fictional postings to {out}")


if __name__ == "__main__":
    main()
