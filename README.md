# DataPath

### ▶️ Live: **[datapath.sjapathway.com](https://datapath.sjapathway.com)**

**Open data tooling for the job market: salary insights, a salary prediction model, a skills demand tracker and a career path recommender.**

DataPath is an open-source project by [SJA Pathway](https://sjapathway.com) for the **Data analysis & data science** track. It is built in the open by the community: pick a task, ship real analysis and build a portfolio you can point to.

![DataPath hero, light mode](assets/hero-light.jpg)

## The problem it solves

People choosing their next role are told to "follow the data", but job market data is scattered, paywalled or impossible to check. DataPath gives everyone the same open, reproducible dataset and four tools on top of it, with every method written down and tested. Because the data is generated from documented rules, contributors can prove their analysis recovers the truth before pointing it at real postings.

## The tools

| Tool | What it does | Code |
|---|---|---|
| **Job market analyzer** | Filter by role, seniority and region; quartiles, a salary histogram and the skills with the biggest median pay uplift | [`datapath/analysis.py`](datapath/analysis.py) |
| **Salary prediction model** | Ridge regression on log salary from role, level, region and skills, with an 80% range and what each skill adds. Trains in the browser in milliseconds | [`datapath/model.py`](datapath/model.py) |
| **Skills demand tracker** | Monthly share of postings asking for each skill, a rolling average and the fastest rising and falling skills, per role | [`datapath/analysis.py`](datapath/analysis.py) |
| **Career path recommender** | Ranks next roles by weighted skill coverage and salary uplift, and lists the skills to learn next | [`datapath/analysis.py`](datapath/analysis.py) |

**All data is fictional.** [`datapath/generate.py`](datapath/generate.py) creates 2,400 job postings (Jan 2025 to Dec 2026) from seeded, documented rules: base pay per role, seniority and region multipliers, skill premiums and skill demand trends. No real company, person or posting is included.

![Skills demand tracker, dark mode](assets/skills-demand-dark.jpg)

## Run it locally

You need Python 3.10+ (standard library only) and, for the site, Node 20+.

```bash
git clone https://github.com/SJA-Pathway/DataPath.git
cd DataPath
python3 -m unittest discover -s tests   # no installs needed
python3 -m datapath.generate            # rebuild data/postings.json (same output every time)
node scripts/check-tasks.mjs            # validate tasks.json and issues.json

cd site
npm install
npm run dev                             # live site at http://localhost:8787
```

Optional extras for notebooks: `pip install -e ".[notebooks]"` (pandas, Plotly, Jupyter).

Use the package in Python:

```python
from datapath import load_postings, salary_summary, skill_trends, recommend, SalaryModel

rows = load_postings()
salary_summary(rows, role="Data Engineer", region="Europe")      # count, p25, median, p75, top_skills
skill_trends(rows)[:3]                                            # fastest rising skills
recommend(rows, "Data Analyst", ["SQL", "Excel", "Tableau"])      # top 3 next roles
SalaryModel().fit(rows).predict("Data Scientist", "Senior", "UK", ["Python", "PyTorch"])
```

### Environment variables

None are needed to run or test. See [`.env.example`](.env.example): `CLOUDFLARE_ACCOUNT_ID` is only used if you deploy the site yourself, and future AI features will read `AI_API_KEY` from a Cloudflare Worker secret, never from the repo.

## Project layout

| Path | What it is |
|---|---|
| `datapath/` | The Python package: `generate.py` (dataset), `analysis.py` (summaries, trends, recommender), `model.py` (salary model) |
| `tests/` | `unittest` suites, including checks that the analysis recovers the generator's rules |
| `data/postings.json` | 2,400 fictional postings in a compact, index-encoded format |
| `site/` | The static site: `public/` (HTML, CSS, JS, including `js/datapath.js`, the JavaScript twin of the package), `scripts/build.mjs`, `wrangler.jsonc` |
| `scripts/check-tasks.mjs` | Validates `tasks.json` and `issues.json` |
| `tasks.json` | The 100-task board, the source of truth for the site |
| `issues.json` | The same tasks formatted as GitHub issues |

## How the site and task board work

`site/scripts/build.mjs` copies `site/public/` into `site/dist/` along with `data/postings.json` and `tasks.json`, so the live tools analyse exactly the file the Python tests check. `site/public/js/datapath.js` mirrors the Python formulas (quartiles, trends, recommender, ridge regression) so everything runs in the browser and nothing is uploaded.

The task board renders `tasks.json`: filter by track (AI, web, content, design), tool, level and status. **Claim on GitHub** opens a pre-filled issue titled with the task id. When your PR ships the work, set that task's `status` to `"done"` in the same PR.

## Design notes

DataPath shares the SJA Pathway open-source look with [AIPath](https://aipath.sjapathway.com), [FinPath](https://finpath.sjapathway.com) and [Cairn](https://webpath.sjapathway.com): warm paper neutrals, the SJA Pathway gold as the single accent, Fraunces for display, Instrument Sans for text and JetBrains Mono for code. Light and dark mode are separately picked palettes that follow your system, with a toggle that remembers your choice. The hero shows salaries as data points: dots rain into a histogram with a density curve, then lift into a salary-versus-experience scatter where a regression line draws itself.

Charts are dependency-free SVG with hover tooltips, legends and direct labels. The four series colours were validated for colour-blind separation and contrast in both themes, and a skill keeps its colour for as long as it stays selected. Motion respects `prefers-reduced-motion`, tap targets are at least 44px and the layout is phone-first.

## Who can contribute

Contributing is completely free and open to everyone. This track is aimed at people with **2–3 years of data analysis or data science experience**. If you have strong projects, 1 year works too.

1. Pick an open task on the [task board](https://datapath.sjapathway.com/#tasks). Good first issues are a gentle start.
2. Click **Claim on GitHub** so nobody duplicates your work.
3. Fork, branch as `feat/<task-id>-short-name`, and open a PR with tests.
4. Mark the task `"status": "done"` in `tasks.json` in the same PR.
5. Run [local verification](CONTRIBUTING.md#verify-locally) before you push. There is no hosted CI.

### Monthly challenge

Make **50 meaningful commits this month** and you'll get a **certificate of appreciation**, plus a feature on SJA Pathway's LinkedIn and website. Meaningful means real work: features, fixes, tests and docs.

> This is separate from the **internship certificate and reference letter** that come with the paid [internship plans](https://sjapathway.com/#pricing).

## Community

| | |
|---|---|
| Discord (100+ members) | [discord.gg/N2hvaYvQDS](https://discord.gg/N2hvaYvQDS) |
| WhatsApp channel (1,000+ followers) | [Follow the channel](https://whatsapp.com/channel/0029Vb6wksoL7UVaeAyIRA1N) |
| GitHub | [github.com/SJA-Pathway/DataPath](https://github.com/SJA-Pathway/DataPath) |
| Other Paths | [Cairn (WebPath)](https://webpath.sjapathway.com) · [AIPath](https://aipath.sjapathway.com) · [Lifeloop (AppPath)](https://apppath.sjapathway.com) · [PlayPath](https://playpath.sjapathway.com) · [FinPath](https://finpath.sjapathway.com) |
| Contact | info@sjapathway.com |

## Deployment

The live site at [datapath.sjapathway.com](https://datapath.sjapathway.com) is served by one shared Cloudflare Worker that hosts every SJA Pathway Path site. Its source is in [`SJA-Pathway/AIPath` → `hub/`](https://github.com/SJA-Pathway/AIPath/tree/main/hub). `npm run deploy` in `site/` builds `site/dist` locally; maintainers then deploy from the hub (`cd hub && node build.mjs && npx wrangler deploy`), which picks up this repo's `site/` build.

## Licence

MIT. See [LICENSE](LICENSE).
