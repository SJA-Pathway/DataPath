"""Job market analysis on the postings dataset: salary summaries, skill demand
trends and career path recommendations. Pure Python, no dependencies, so the
same logic is easy to port (the website runs a JavaScript twin of this module).
"""
from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path
from statistics import median

DATA = Path(__file__).resolve().parent.parent / "data" / "postings.json"


def load_postings(path: Path = DATA) -> list[dict]:
    from .generate import from_compact  # imported here so `python -m datapath.generate` runs cleanly

    return from_compact(json.loads(Path(path).read_text()))


def quantile(values: list[float], q: float) -> float:
    """Linear-interpolated quantile, matching pandas' default."""
    s = sorted(values)
    if not s:
        raise ValueError("no values")
    pos = (len(s) - 1) * q
    lo, hi = int(pos), min(int(pos) + 1, len(s) - 1)
    return s[lo] + (s[hi] - s[lo]) * (pos - lo)


def filter_postings(rows, role=None, seniority=None, region=None):
    return [r for r in rows if (role is None or r["role"] == role) and (seniority is None or r["seniority"] == seniority) and (region is None or r["region"] == region)]


def salary_summary(rows, **filters) -> dict:
    """Count, p10, p25, median, p75, p90 and the top-paying skills (median uplift vs. postings without it)."""
    sel = filter_postings(rows, **filters)
    if not sel:
        return {"count": 0}
    sal = [r["salary"] for r in sel]
    uplift = []
    skills = {s for r in sel for s in r["skills"]}
    for s in skills:
        with_s = [r["salary"] for r in sel if s in r["skills"]]
        without = [r["salary"] for r in sel if s not in r["skills"]]
        if len(with_s) >= 15 and len(without) >= 15:
            uplift.append((s, median(with_s) / median(without) - 1, len(with_s)))
    uplift.sort(key=lambda x: -x[1])
    return {
        "count": len(sel),
        "p10": quantile(sal, 0.1),
        "p25": quantile(sal, 0.25),
        "median": quantile(sal, 0.5),
        "p75": quantile(sal, 0.75),
        "p90": quantile(sal, 0.9),
        "top_skills": [{"skill": s, "uplift": u, "n": n} for s, u, n in uplift[:5]],
    }


def skill_share_by_month(rows, skill: str) -> list[tuple[str, float]]:
    total, hits = defaultdict(int), defaultdict(int)
    for r in rows:
        total[r["month"]] += 1
        hits[r["month"]] += skill in r["skills"]
    return [(m, hits[m] / total[m]) for m in sorted(total)]


def slope(ys: list[float]) -> float:
    """Least-squares slope of ys against 0..n-1."""
    n = len(ys)
    mx, my = (n - 1) / 2, sum(ys) / n
    den = sum((i - mx) ** 2 for i in range(n))
    return sum((i - mx) * (y - my) for i, y in enumerate(ys)) / den if den else 0.0


def skill_trends(rows, skills=None) -> list[dict]:
    """Share of postings mentioning each skill per month, with the yearly change in
    percentage points (slope x 12) so rising and falling skills can be ranked."""
    skills = skills or sorted({s for r in rows for s in r["skills"]})
    out = []
    for s in skills:
        series = skill_share_by_month(rows, s)
        ys = [v for _, v in series]
        out.append({"skill": s, "series": series, "share": sum(ys[-3:]) / 3, "change_pp_per_year": slope(ys) * 12 * 100})
    return sorted(out, key=lambda d: -d["change_pp_per_year"])


def role_profiles(rows) -> dict[str, dict[str, float]]:
    """For each role, the share of its postings that ask for each skill."""
    counts, n = defaultdict(lambda: defaultdict(int)), defaultdict(int)
    for r in rows:
        n[r["role"]] += 1
        for s in r["skills"]:
            counts[r["role"]][s] += 1
    return {role: {s: c / n[role] for s, c in sk.items()} for role, sk in counts.items()}


def recommend(rows, current_role: str, skills: list[str], seniority: str = "Mid", top: int = 3) -> list[dict]:
    """Rank next roles by weighted skill coverage (70%) and salary uplift (30%).

    Coverage is the share of a role's skill demand (weights = how often postings ask
    for a skill, counting skills asked for by at least 20% of postings) that the
    person already has. Uplift compares median salaries at the same seniority.
    """
    profiles = role_profiles(rows)
    have = set(skills)
    med = {role: median([r["salary"] for r in rows if r["role"] == role and r["seniority"] == seniority] or [0]) for role in profiles}
    base = med.get(current_role) or 1
    results = []
    for role, prof in profiles.items():
        if role == current_role:
            continue
        core = {s: w for s, w in prof.items() if w >= 0.2}
        total = sum(core.values()) or 1
        coverage = sum(w for s, w in core.items() if s in have) / total
        uplift = med[role] / base - 1
        score = 0.7 * coverage + 0.3 * max(-1.0, min(1.0, uplift / 0.5))
        missing = sorted((s for s in core if s not in have), key=lambda s: -core[s])
        results.append({"role": role, "score": score, "coverage": coverage, "uplift": uplift, "median_salary": med[role], "missing": missing[:4]})
    return sorted(results, key=lambda d: -d["score"])[:top]
