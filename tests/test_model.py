import unittest

from datapath import SalaryModel, load_postings, r2
from datapath.model import _solve


class TestModel(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        rows = load_postings()
        cls.train, cls.test = rows[::2], rows[1::2]
        cls.model = SalaryModel(alpha=1.0).fit(cls.train)

    def test_generalises(self):
        self.assertGreater(r2(self.model, self.test), 0.8)

    def test_recovers_premium_skills(self):
        fx = self.model.skill_effects()
        self.assertGreater(fx["LLMs / RAG"], fx["Excel"])
        self.assertGreater(fx["PyTorch"], 0)

    def test_interval_brackets_prediction(self):
        p = self.model.predict("Data Engineer", "Senior", "Europe", ["SQL", "Spark", "Airflow"])
        self.assertTrue(p["low"] < p["salary"] < p["high"])

    def test_seniority_raises_salary(self):
        jr = self.model.predict("Data Analyst", "Junior", "UK", ["SQL"])["salary"]
        lead = self.model.predict("Data Analyst", "Lead", "UK", ["SQL"])["salary"]
        self.assertGreater(lead, jr * 1.5)

    def test_solve_known_system(self):
        # Floating-point tolerance: 1e-9 (places=9) for exact linear solve.
        sol = _solve([[2.0, 1.0], [1.0, -3.0]], [5.0, -1.0])
        self.assertAlmostEqual(sol[0], 2.0, places=9)
        self.assertAlmostEqual(sol[1], 1.0, places=9)

    def test_solve_requires_pivoting(self):
        # Zero on the diagonal forces partial pivoting; tolerance 1e-9 (places=9).
        sol = _solve([[0.0, 2.0], [3.0, 1.0]], [4.0, 5.0])
        self.assertAlmostEqual(sol[0], 1.0, places=9)
        self.assertAlmostEqual(sol[1], 2.0, places=9)


if __name__ == "__main__":
    unittest.main()
