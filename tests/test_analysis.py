import unittest

from datapath import load_postings, recommend, role_profiles, salary_summary, skill_trends
from datapath.analysis import quantile, slope
from datapath.generate import N_POSTINGS, from_compact, generate, to_compact


class TestGenerate(unittest.TestCase):
    def test_seeded_and_round_trips(self):
        a = generate(200)
        self.assertEqual(a, generate(200))
        self.assertEqual(from_compact(to_compact(a))[5]["skills"], a[5]["skills"])

    def test_committed_file_matches_generator(self):
        rows = load_postings()
        self.assertEqual(len(rows), N_POSTINGS)
        self.assertEqual(rows[:3], from_compact(to_compact(generate()))[:3])


class TestAnalysis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = load_postings()

    def test_quantile_matches_linear_interpolation(self):
        self.assertEqual(quantile([1, 2, 3, 4], 0.5), 2.5)
        self.assertEqual(quantile([10], 0.9), 10)

    def test_slope(self):
        self.assertAlmostEqual(slope([1, 3, 5, 7]), 2.0)

    def test_salary_summary_orders_quantiles(self):
        s = salary_summary(self.rows, role="Data Engineer")
        self.assertTrue(s["p10"] < s["p25"] < s["median"] < s["p75"] < s["p90"])
        self.assertEqual(salary_summary(self.rows, role="Astronaut")["count"], 0)

    def test_salary_summary_p10_p90_matches_hand_computed_and_js_twin(self):
        import json
        import shutil
        import subprocess
        from pathlib import Path

        sample = [
            {"role": "DE", "seniority": "Mid", "region": "US", "salary": v, "skills": []}
            for v in [100_000, 120_000, 140_000, 160_000, 200_000]
        ]
        py = salary_summary(sample)
        self.assertAlmostEqual(py["p10"], 108_000.0)
        self.assertAlmostEqual(py["p25"], 120_000.0)
        self.assertAlmostEqual(py["median"], 140_000.0)
        self.assertAlmostEqual(py["p75"], 160_000.0)
        self.assertAlmostEqual(py["p90"], 184_000.0)

        node = shutil.which("node")
        self.assertIsNotNone(node)
        js_path = (Path(__file__).resolve().parent.parent / "site" / "public" / "js" / "datapath.js").as_uri()
        out = subprocess.check_output(
            [
                node,
                "--input-type=module",
                "-e",
                f"import {{ salarySummary }} from {json.dumps(js_path)}; "
                f"const s = salarySummary({json.dumps(sample)}); "
                "console.log(JSON.stringify({count:s.count,p10:s.p10,p25:s.p25,median:s.median,p75:s.p75,p90:s.p90}));",
            ],
            text=True,
        )
        js = json.loads(out)
        for key in ("count", "p10", "p25", "median", "p75", "p90"):
            self.assertAlmostEqual(py[key], js[key])

    def test_trends_recover_generator_direction(self):
        t = {d["skill"]: d["change_pp_per_year"] for d in skill_trends(self.rows)}
        self.assertGreater(t["dbt"], 0)
        self.assertGreater(t["LLMs / RAG"], 0)
        self.assertLess(t["Hadoop"], 0)
        self.assertLess(t["Excel"], 0)

    def test_profiles_are_shares(self):
        p = role_profiles(self.rows)
        self.assertTrue(all(0 < v <= 1 for prof in p.values() for v in prof.values()))
        self.assertGreater(p["Analytics Engineer"]["dbt"], 0.5)

    def test_recommend_excludes_current_role(self):
        recs = recommend(self.rows, "Data Analyst", ["SQL", "Excel", "Tableau"])
        self.assertEqual(len(recs), 3)
        self.assertNotIn("Data Analyst", [r["role"] for r in recs])
        self.assertTrue(all(0 <= r["coverage"] <= 1 for r in recs))


if __name__ == "__main__":
    unittest.main()
