"""Benchmark harness: run solvers over verified tasks, score, break down failures."""
from __future__ import annotations

import collections
import math

from .render import render
from .spec import is_correct


def run(tasks, solvers):
    rows = []
    cache = {t.task_id: render(t) for t in tasks}
    for sv in solvers:
        for t in tasks:
            png, meta = cache[t.task_id]
            try:
                pred = sv.solve(t, png, meta)
            except Exception as e:  # a solver crash counts as wrong, and is visible
                pred = None
            rows.append(dict(solver=sv.name, task_id=t.task_id, chart=t.chart_type, diff=t.difficulty,
                             template=t.template, skill=t.skill, truncated=t.style["truncate"], labels=t.style["labels"],
                             ok=is_correct(t.answer, pred, t.answer_type, t.tolerance)))
    return rows


def wilson(k, n, z=1.96):
    if n == 0:
        return (0, 0)
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (max(0, c - h), min(1, c + h))


def table(rows, key):
    out = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0]))
    for r in rows:
        cell = out[r["solver"]][r[key]]
        cell[0] += r["ok"]
        cell[1] += 1
    return {s: {k: dict(acc=v[0] / v[1], n=v[1], ci=wilson(*v)) for k, v in sorted(d.items())} for s, d in out.items()}


def overall(rows):
    return table([dict(r, all="all") for r in rows], "all")
