import unittest
from copy import deepcopy

from vtf.factory import generate
from vtf.render import render
from vtf.spec import CHART_TYPES, T, make_task, is_correct, answer_from_data
from vtf.verify import verify


class FactoryTests(unittest.TestCase):
    def test_every_chart_type_verifies(self):
        for i, ct in enumerate(CHART_TYPES * 6):
            t = make_task(500 + i, ct, 1 + i % 3)
            png, meta = render(t)
            self.assertTrue(verify(t, png, meta)["ok"], (ct, t.template, t.seed))

    def test_same_seed_same_task_and_bytes(self):
        a, b = make_task(42, "line", 3), make_task(42, "line", 3)
        self.assertEqual(a.to_json(), b.to_json())
        self.assertEqual(render(a)[0], render(b)[0])

    def test_different_seeds_differ(self):
        ids = {make_task(s, "bar", 2).task_id for s in range(60)}
        self.assertGreater(len(ids), 55)

    def test_answer_matches_recomputation(self):
        for s in range(80):
            t = make_task(s)
            self.assertTrue(is_correct(t.answer, answer_from_data(t, t.data), t.answer_type, t.tolerance))

    def test_wrong_picture_is_rejected(self):
        t = make_task(3, "bar", 2, "argmax")
        bad = deepcopy(t)
        vals = bad.data["series"][next(iter(bad.data["series"]))]
        vals.reverse()
        if answer_from_data(t, bad.data) == t.answer:
            vals.append(vals.pop(0))
        png, meta = render(bad)
        self.assertFalse(verify(t, png, meta)["ok"])

    def test_every_template_reachable(self):
        seen = set()
        for ct in CHART_TYPES:
            for s in range(150):
                seen.add(make_task(s, ct, 1 + s % 3).template)
        self.assertGreaterEqual(len(seen), len(T) - 1)

    def test_generate_returns_unique(self):
        tasks, st = generate(21, 9000, save_png=False)
        self.assertEqual(len({t.task_id for t in tasks}), 21)

    def test_scoring_rules(self):
        self.assertTrue(is_correct(10, 11.5, "number", 2))
        self.assertFalse(is_correct(10, 13, "number", 2))
        self.assertTrue(is_correct(3, 3.2, "count", 0))
        self.assertFalse(is_correct(3, 4, "count", 0))
        self.assertTrue(is_correct(True, "Yes", "boolean", 0))


if __name__ == "__main__":
    unittest.main()
