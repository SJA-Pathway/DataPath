import { fromCompact, histogram, recommend, rolling, salarySummary, SalaryModel, skillTrends } from "./datapath.js";
import { hBars, legend, lineChart, stackedBars } from "./charts.js";
import { initBoard } from "./board.js";

const REPO = "https://github.com/SJA-Pathway/DataPath";
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const k = (n) => (Math.round(n / 1000) === 0 ? "$0" : `$${Math.round(n / 1000)}k`);
const pct = (n, dp = 0) => `${n >= 0 ? "+" : "−"}${Math.abs(n * 100).toFixed(dp)}%`;
const kpi = (label, value, note) => `<div class="kpi"><dt>${esc(label)}</dt><dd>${esc(value)}</dd>${note ? `<p class="formula">${esc(note)}</p>` : ""}</div>`;
const ICON_BAD = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 7v6M12 17v.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const formVals = (f) => Object.fromEntries([...f.querySelectorAll("select")].map((s) => [s.name, s.value || undefined]));
const checked = (box) => [...box.querySelectorAll("input:checked")].map((i) => i.value);

let meta = null, rows = [], model = null, modelInfo = null;

// ----------------------------------------------------------- Salary insights

function renderInsights() {
  const f = formVals($("#f-insights"));
  const s = salarySummary(rows, f);
  const out = $("#insights-out");
  if (!s.count) {
    $("#insights-skills").innerHTML = "";
    out.innerHTML = `<p class="callout bad">${ICON_BAD}<span>No postings match that combination. Widen one of the filters, for example set the region to All regions.</span></p>`;
    return;
  }
  const bins = histogram(s.rows.map((r) => r.salary), 12);
  out.innerHTML = `
    <dl class="kpis four">
      ${kpi("Postings", s.count.toLocaleString("en-US"), "matching")}
      ${kpi("P25", k(s.p25), "25th percentile")}
      ${kpi("Median", k(s.median), "50th percentile")}
      ${kpi("P75", k(s.p75), "75th percentile")}
    </dl>
    <p class="help" style="margin:8px 0 0">P10–P90 band: <b>${k(s.p10)}–${k(s.p90)}</b> (10th to 90th percentile)</p>
    <h4 class="out-h">Salary distribution</h4>
    <div id="hist"></div>
`;
  $("#insights-skills").innerHTML = `<h4 class="out-h" style="margin-top:8px">Skills with the biggest pay uplift <small>median with vs. without, at least 15 postings each</small></h4><div id="uplift"></div>`;
  stackedBars($("#hist"), {
    labels: bins.map((b) => k(b.from)), rows: bins, stacks: [{ key: "n", name: "Postings", cls: "s1", sign: 1 }],
    fmt: (v) => String(Math.round(v)), height: 240, signed: false, ariaLabel: `Histogram of ${s.count} salaries, median ${k(s.median)}`,
  });
  if (s.topSkills.length) hBars($("#uplift"), { items: s.topSkills.map((t) => ({ label: t.skill, value: Math.max(0, t.uplift * 100), note: `n=${t.n}` })), fmt: (v) => `+${v.toFixed(0)}%`, ariaLabel: "Median salary uplift by skill" });
  else $("#uplift").innerHTML = `<p class="empty">Too few postings in this slice to compare skills fairly. Widen a filter to see uplifts.</p>`;
}

// ---------------------------------------------------------- Salary predictor

function trainModel() {
  const t0 = performance.now();
  const train = rows.filter((_, i) => i % 2 === 0), test = rows.filter((_, i) => i % 2 === 1);
  model = new SalaryModel(1).fit(train);
  modelInfo = { r2: model.r2(test), ms: performance.now() - t0, n: train.length };
}

function renderPredict() {
  if (!model) trainModel();
  const f = formVals($("#f-predict"));
  const skills = checked($('[data-skills="predict"]'));
  const p = model.predict({ ...f, skills });
  const fx = model.skillEffects();
  const lo = 20000, hi = 320000, pos = (v) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`;
  $("#predict-out").innerHTML = `
    <p class="help" style="margin:0 0 6px">Predicted salary for a ${esc(f.seniority)} ${esc(f.role)} in ${esc(f.region)}</p>
    <div class="big-number">${usd.format(Math.round(p.salary / 100) * 100)}</div>
    <div class="range" role="img" aria-label="80% range ${k(p.low)} to ${k(p.high)}"><span style="left:${pos(p.low)};width:calc(${pos(p.high)} - ${pos(p.low)})"></span><i style="left:${pos(p.salary)}"></i></div>
    <div class="range-labels"><span>80% range: ${k(p.low)} to ${k(p.high)}</span><span>${k(lo)}–${k(hi)} scale</span></div>
    <h4 class="out-h" style="margin-top:22px">What each selected skill adds <small>holding role, level and region fixed</small></h4>
    <div id="fx"></div>
    <p class="help" style="margin-top:18px">Ridge regression on log salary, trained in your browser on ${modelInfo.n.toLocaleString("en-US")} postings in ${Math.max(1, Math.round(modelInfo.ms))} ms. R² on the other half: <b>${modelInfo.r2.toFixed(2)}</b>. High because the data is synthetic; real postings are much noisier.</p>`;
  if (skills.length) {
    hBars($("#fx"), { items: skills.map((s) => ({ label: s, value: Math.abs(fx[s] ?? 0) * 100, note: (fx[s] ?? 0) < 0 ? "lower" : "", cls: (fx[s] ?? 0) < 0 ? "s2" : "s1" })).sort((a, b) => b.value - a.value), fmt: (v) => `${v.toFixed(1)}%`, ariaLabel: "Salary effect per skill" });
  } else $("#fx").innerHTML = `<p class="empty">Tick a few skills on the left to see what each one adds.</p>`;
}

// ------------------------------------------------------------ Skills demand

const DEFAULT_TREND = ["dbt", "LLMs / RAG", "Excel", "Spark"];
const slotOf = new Map(); // skill -> series colour, kept while the skill stays selected
function renderTrends() {
  const role = $("#trend-role").value || undefined;
  const sel = checked($("#trend-skills"));
  const subset = role ? rows.filter((r) => r.role === role) : rows;
  const trends = skillTrends(subset, meta.months);
  const by = Object.fromEntries(trends.map((t) => [t.skill, t]));
  const out = $("#trends-out");
  const labels = meta.months.map((m) => { const [y, mo] = m.split("-"); return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+mo - 1]} ${y.slice(2)}`; });
  // Colour follows the skill for as long as it stays selected, never its rank.
  for (const s of [...slotOf.keys()]) if (!sel.includes(s)) slotOf.delete(s);
  sel.forEach((s) => { if (!slotOf.has(s)) slotOf.set(s, ["s1", "s2", "s3", "s4"].find((c) => ![...slotOf.values()].includes(c))); });
  const chosen = sel.filter((s) => by[s]).sort((a, b) => slotOf.get(a).localeCompare(slotOf.get(b)));
  const series = chosen.map((s) => ({ name: s, cls: slotOf.get(s), values: rolling(by[s].series).map((v) => v * 100) }));
  const rising = trends.filter((t) => t.share > 0.02).slice(0, 5);
  const falling = trends.filter((t) => t.share > 0.02).slice(-5).reverse();
  out.innerHTML = `${series.length ? `${legend(series)}<div id="trend-chart"></div>` : `<p class="empty">Pick at least one skill above to plot its demand.</p>`}
    <div class="movers">
      <div><h4 class="out-h">Rising fastest</h4><div id="rising"></div></div>
      <div><h4 class="out-h">Falling fastest</h4><div id="falling"></div></div>
    </div>`;
  if (series.length) lineChart($("#trend-chart"), { labels, series, fmt: (v) => `${v.toFixed(0)}%`, ariaLabel: `Share of ${role || "all"} postings mentioning ${chosen.join(", ")}`, height: 300 });
  hBars($("#rising"), { items: rising.map((t) => ({ label: t.skill, value: Math.max(0, t.changePpPerYear), note: `now ${(t.share * 100).toFixed(0)}%` })), fmt: (v) => `+${v.toFixed(1)} pts/yr`, ariaLabel: "Fastest rising skills" });
  hBars($("#falling"), { items: falling.map((t) => ({ label: t.skill, value: Math.max(0, -t.changePpPerYear), note: `now ${(t.share * 100).toFixed(0)}%`, cls: "s2" })), fmt: (v) => `−${v.toFixed(1)} pts/yr`, ariaLabel: "Fastest falling skills" });
}

// ------------------------------------------------------------- Career paths

function renderCareer() {
  const f = formVals($("#f-career"));
  const skills = checked($('[data-skills="career"]'));
  const out = $("#career-out");
  if (!skills.length) {
    out.innerHTML = `<p class="empty">Tick the skills you already have and your best next roles appear here.</p>`;
    return;
  }
  const recs = recommend(rows, f.role, skills, f.seniority);
  out.innerHTML = `<h4 class="out-h" style="margin-top:0">Best next roles from ${esc(f.role)}</h4><ol class="recs">${recs.map((r, i) => `
    <li class="rec">
      <header><h4>${esc(r.role)}</h4><span class="rank">#${i + 1} · score ${(r.score * 100).toFixed(0)}</span></header>
      <div class="bar" role="img" aria-label="Skill coverage ${(r.coverage * 100).toFixed(0)}%"><span style="width:${(r.coverage * 100).toFixed(0)}%"></span></div>
      <p class="meta"><span>Skill coverage <b>${(r.coverage * 100).toFixed(0)}%</b></span><span>Median ${esc(f.seniority)} pay <b>${k(r.medianSalary)}</b> (${pct(r.uplift)})</span></p>
      ${r.missing.length ? `<div class="group" style="margin:12px 0 0"><h4>Learn next</h4><ul class="chips">${r.missing.map((m) => `<li class="chip warn">${esc(m.skill)} · ${(m.share * 100).toFixed(0)}% of postings</li>`).join("")}</ul></div>` : `<p class="help" style="margin:10px 0 0">You already have every core skill for this role.</p>`}
    </li>`).join("")}</ol>`;
}

// ---------------------------------------------------------------------- UI

const RENDER = { insights: renderInsights, predict: renderPredict, trends: renderTrends, career: renderCareer };
let tool = "insights";
function selectTool(next) {
  tool = next;
  document.querySelectorAll("#demo .tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tool === next)));
  document.querySelectorAll("#demo .panel").forEach((p) => { p.hidden = p.id !== `p-${next}`; if (!p.hidden) p.classList.add("in"); });
  if (rows.length) RENDER[next]();
}

function fillControls() {
  document.querySelectorAll("select[data-opts]").forEach((s) => {
    const all = s.dataset.all ? `<option value="">${esc(s.dataset.all)}</option>` : "";
    s.innerHTML = all + meta[s.dataset.opts].map((o) => `<option>${esc(o)}</option>`).join("");
  });
  const box = (name, pre) => meta.skills.map((sk) => `<label><input type="checkbox" name="${name}" value="${esc(sk)}"${pre.includes(sk) ? " checked" : ""}>${esc(sk)}</label>`).join("");
  $('[data-skills="predict"]').innerHTML = box("p-skill", ["SQL", "Python", "dbt", "Snowflake"]);
  $('[data-skills="career"]').innerHTML = box("c-skill", ["SQL", "Excel", "Tableau", "Python", "Statistics"]);
  $("#trend-skills").innerHTML = box("t-skill", DEFAULT_TREND);
  $("#f-predict").role.value = "Analytics Engineer"; $("#f-predict").seniority.value = "Mid"; $("#f-predict").region.value = "Europe";
  $("#f-career").role.value = "Data Analyst"; $("#f-career").seniority.value = "Mid";
}

document.querySelectorAll("#demo .tabs button").forEach((b) => b.addEventListener("click", () => selectTool(b.dataset.tool)));
document.querySelectorAll("form").forEach((f) => f.addEventListener("submit", (e) => e.preventDefault()));
$("#f-insights").addEventListener("change", renderInsights);
$("#f-predict").addEventListener("change", renderPredict);
$("#f-career").addEventListener("change", renderCareer);
$("#trend-role").addEventListener("change", renderTrends);
$("#trend-skills").addEventListener("change", (e) => {
  const on = checked($("#trend-skills"));
  if (on.length > 4) { e.target.checked = false; return; }
  renderTrends();
});
let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => rows.length && RENDER[tool](), 200); });

fetch("/data/postings.json")
  .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
  .then((d) => { meta = d; rows = fromCompact(d); fillControls(); selectTool(tool); })
  .catch(() => {
    document.querySelectorAll("#demo .output, #trends-out").forEach((o) => (o.innerHTML = `<p class="callout bad">${ICON_BAD}<span>The dataset didn't load. Refresh the page, or open <a href="${REPO}/blob/main/data/postings.json">data/postings.json</a> on GitHub.</span></p>`));
  });

initBoard({ repo: REPO, site: "https://datapath.sjapathway.com", extraStats: (t) => [["Open AI tasks", t.filter((x) => x.track === "ai").length]] });
