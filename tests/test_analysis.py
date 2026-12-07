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
        self.assertAlmostEqual(slope([4, 4, 4]), 0.0)
        self.assertAlmostEqual(slope([7, 5, 3, 1]), -2.0)
        self.assertAlmostEqual(slope([5]), 0.0)

    def test_salary_summary_orders_quantiles(self):
        s = salary_summary(self.rows, role="Data Engineer")
        self.assertTrue(s["p25"] < s["median"] < s["p75"])
        self.assertEqual(salary_summary(self.rows, role="Astronaut")["count"], 0)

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
