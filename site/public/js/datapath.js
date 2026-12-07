// JavaScript twin of the Python package in datapath/: same formulas, same data file.
// Keep the two in step; tests in tests/ pin the Python behaviour.

/** Expand the compact, index-encoded postings file into objects. */
export function fromCompact(d) {
  return d.rows.map(([m, r, s, g, salary, sk], i) => ({
    id: `P${String(i + 1).padStart(5, "0")}`, month: d.months[m], mi: m,
    role: d.roles[r], seniority: d.seniority[s], region: d.regions[g], salary, skills: sk.map((k) => d.skills[k]),
  }));
}

/** Linear-interpolated quantile (pandas default). */
export function quantile(values, q) {
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.min(lo + 1, s.length - 1);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}
const median = (v) => quantile(v, 0.5);

export function filterPostings(rows, { role, seniority, region } = {}) {
  return rows.filter((r) => (!role || r.role === role) && (!seniority || r.seniority === seniority) && (!region || r.region === region));
}

/** Count, quartiles and the skills with the biggest median salary uplift. */
export function salarySummary(rows, filters) {
  const sel = filterPostings(rows, filters);
  if (!sel.length) return { count: 0, rows: sel };
  const sal = sel.map((r) => r.salary);
  const skills = new Set(sel.flatMap((r) => r.skills));
  const top = [...skills].map((s) => {
    const w = sel.filter((r) => r.skills.includes(s)).map((r) => r.salary);
    const wo = sel.filter((r) => !r.skills.includes(s)).map((r) => r.salary);
    return w.length >= 15 && wo.length >= 15 ? { skill: s, uplift: median(w) / median(wo) - 1, n: w.length } : null;
  }).filter(Boolean).sort((a, b) => b.uplift - a.uplift).slice(0, 5);
  return {
    count: sel.length,
    p10: quantile(sal, 0.1),
    p25: quantile(sal, 0.25),
    median: quantile(sal, 0.5),
    p75: quantile(sal, 0.75),
    p90: quantile(sal, 0.9),
    topSkills: top,
    rows: sel,
  };
}

/** Histogram with round bin edges. */
export function histogram(values, bins = 12) {
  const lo = quantile(values, 0.01), hi = quantile(values, 0.99);
  const raw = (hi - lo) / bins, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const start = Math.floor(lo / step) * step;
  const n = Math.ceil((hi - start) / step);
  const out = Array.from({ length: n }, (_, i) => ({ from: start + i * step, to: start + (i + 1) * step, n: 0 }));
  values.forEach((v) => { const i = Math.min(n - 1, Math.max(0, Math.floor((v - start) / step))); out[i].n++; });
  return out;
}

export function slope(ys) {
  const n = ys.length, mx = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  ys.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) ** 2; });
  return den ? num / den : 0;
}

/** Monthly share of postings per skill, plus the yearly change in percentage points. */
export function skillTrends(rows, months) {
  const total = months.map(() => 0);
  const hits = new Map();
  rows.forEach((r) => {
    total[r.mi]++;
    r.skills.forEach((s) => { if (!hits.has(s)) hits.set(s, months.map(() => 0)); hits.get(s)[r.mi]++; });
  });
  return [...hits.entries()].map(([skill, h]) => {
    const series = h.map((v, i) => (total[i] ? v / total[i] : 0));
    return { skill, series, share: (series.at(-1) + series.at(-2) + series.at(-3)) / 3, changePpPerYear: slope(series) * 12 * 100 };
  }).sort((a, b) => b.changePpPerYear - a.changePpPerYear);
}

export const rolling = (ys, k = 3) => ys.map((_, i) => { const w = ys.slice(Math.max(0, i - k + 1), i + 1); return w.reduce((a, b) => a + b, 0) / w.length; });

export function roleProfiles(rows) {
  const counts = {}, n = {};
  rows.forEach((r) => {
    n[r.role] = (n[r.role] || 0) + 1;
    counts[r.role] ??= {};
    r.skills.forEach((s) => (counts[r.role][s] = (counts[r.role][s] || 0) + 1));
  });
  return Object.fromEntries(Object.entries(counts).map(([role, sk]) => [role, Object.fromEntries(Object.entries(sk).map(([s, c]) => [s, c / n[role]]))]));
}

/** Rank next roles: 70% weighted skill coverage, 30% salary uplift at the same seniority. */
export function recommend(rows, currentRole, skills, seniority = "Mid", top = 3) {
  const profiles = roleProfiles(rows);
  const have = new Set(skills);
  const med = Object.fromEntries(Object.keys(profiles).map((role) => {
    const v = rows.filter((r) => r.role === role && r.seniority === seniority).map((r) => r.salary);
    return [role, v.length ? median(v) : 0];
  }));
  const base = med[currentRole] || 1;
  return Object.entries(profiles).filter(([role]) => role !== currentRole).map(([role, prof]) => {
    const core = Object.entries(prof).filter(([, w]) => w >= 0.2);
    const total = core.reduce((a, [, w]) => a + w, 0) || 1;
    const coverage = core.filter(([s]) => have.has(s)).reduce((a, [, w]) => a + w, 0) / total;
    const uplift = med[role] / base - 1;
    const score = 0.7 * coverage + 0.3 * Math.max(-1, Math.min(1, uplift / 0.5));
    const missing = core.filter(([s]) => !have.has(s)).sort((a, b) => b[1] - a[1]).map(([s, w]) => ({ skill: s, share: w })).slice(0, 4);
    const matched = core.filter(([s]) => have.has(s)).map(([s]) => s);
    return { role, score, coverage, uplift, medianSalary: med[role], missing, matched };
  }).sort((a, b) => b.score - a.score).slice(0, top);
}

function solve(a, b) {
  const n = b.length, m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = c + 1; r < n; r++) { const f = m[r][c] / m[c][c]; for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k]; }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = m[r][n]; for (let k = r + 1; k < n; k++) s -= m[r][k] * x[k]; x[r] = s / m[r][r]; }
  return x;
}

/** Ridge regression on log salary: one-hot role, seniority, region, plus skill flags. */
export class SalaryModel {
  constructor(alpha = 1) { this.alpha = alpha; }
  keys(r) { return [`role=${r.role}`, `seniority=${r.seniority}`, `region=${r.region}`, ...r.skills.map((s) => `skill=${s}`)]; }
  x(r) { const on = new Set(this.keys(r)); return [1, ...this.features.map((f) => (on.has(f) ? 1 : 0))]; }
  fit(rows) {
    this.features = [...new Set(rows.flatMap((r) => this.keys(r)))].sort();
    const X = rows.map((r) => this.x(r)), y = rows.map((r) => Math.log(r.salary)), d = X[0].length;
    const xtx = Array.from({ length: d }, () => Array(d).fill(0)), xty = Array(d).fill(0);
    X.forEach((row, n) => { for (let i = 0; i < d; i++) { if (!row[i]) continue; xty[i] += y[n]; for (let j = 0; j < d; j++) if (row[j]) xtx[i][j] += 1; } });
    for (let i = 1; i < d; i++) xtx[i][i] += this.alpha;
    this.w = solve(xtx, xty);
    const res = X.map((row, n) => y[n] - row.reduce((a, v, i) => a + v * this.w[i], 0));
    this.rmse = Math.sqrt(res.reduce((a, e) => a + e * e, 0) / res.length);
    return this;
  }
  predict(r) {
    const mu = this.x(r).reduce((a, v, i) => a + v * this.w[i], 0);
    return { salary: Math.exp(mu), low: Math.exp(mu - 1.2816 * this.rmse), high: Math.exp(mu + 1.2816 * this.rmse) };
  }
  skillEffects() { return Object.fromEntries(this.features.map((f, i) => [f, this.w[i + 1]]).filter(([f]) => f.startsWith("skill=")).map(([f, w]) => [f.slice(6), Math.exp(w) - 1])); }
  r2(rows) {
    const y = rows.map((r) => Math.log(r.salary)), p = rows.map((r) => Math.log(this.predict(r).salary));
    const my = y.reduce((a, b) => a + b, 0) / y.length;
    return 1 - y.reduce((a, v, i) => a + (v - p[i]) ** 2, 0) / y.reduce((a, v) => a + (v - my) ** 2, 0);
  }
}
