"""Quality metrics for a generated task set: variety, reliability, repeatability."""
from __future__ import annotations

import collections
import hashlib
import math

from .factory import generate
from .render import render
from .spec import CHART_TYPES, T, make_task


def entropy(counter):
    n = sum(counter.values())
    return -sum(c / n * math.log2(c / n) for c in counter.values())


def diversity(tasks):
    n = len(tasks)
    combos = collections.Counter((t.chart_type, t.template) for t in tasks)
    return dict(
        n=n,
        unique_task_ids=len({t.task_id for t in tasks}),
        unique_questions=len({t.question for t in tasks}),
        unique_datasets=len({str(t.data) for t in tasks}),
        chart_types=dict(collections.Counter(t.chart_type for t in tasks)),
        templates_used=len({t.template for t in tasks}),
        templates_available=len(T),
        chart_template_combos=len(combos),
        chart_entropy_bits=round(entropy(collections.Counter(t.chart_type for t in tasks)), 3),
        template_entropy_bits=round(entropy(collections.Counter(t.template for t in tasks)), 3),
        answer_type_mix=dict(collections.Counter(t.answer_type for t in tasks)),
        skill_mix=dict(collections.Counter(t.skill for t in tasks)),
        difficulty_mix=dict(collections.Counter(t.difficulty for t in tasks)),
        majority_answer_rate_boolean=_maj(tasks, "boolean"),
    )


def _maj(tasks, typ):
    vals = [bool(t.answer) for t in tasks if t.answer_type == typ]
    return round(max(vals.count(True), vals.count(False)) / len(vals), 3) if vals else None


def repeatability(n=70, seed0=1000):
    """Same seed twice must give byte-identical images and identical question/answer."""
    a, _ = generate(n, seed0, save_png=False)
    b, _ = generate(n, seed0, save_png=False)
    same_qa = sum((x.question, x.answer, x.task_id) == (y.question, y.answer, y.task_id) for x, y in zip(a, b))
    same_png = sum(hashlib.sha256(render(x)[0]).digest() == hashlib.sha256(render(y)[0]).digest() for x, y in zip(a, b))
    return dict(n=n, identical_question_answer=same_qa, identical_png_bytes=same_png)


def near_duplicates(tasks):
    """Share of tasks whose (chart, template, answer, categories) tuple repeats an earlier task."""
    seen, dup = set(), 0
    for t in tasks:
        k = (t.chart_type, t.template, str(t.answer), tuple(t.data.get("categories", [])))
        dup += k in seen
        seen.add(k)
    return dup / max(1, len(tasks))


def mutation_test(tasks):
    """Negative control: render a picture whose data was rotated by one slot but keep the old
    question and answer. When the rotation really changes the answer, verification must reject it."""
    from copy import deepcopy
    from .spec import answer_from_data, is_correct
    from .verify import verify
    changed = caught = 0
    for t in tasks:
        if t.chart_type == "scatter":
            continue
        m = deepcopy(t)
        if t.chart_type == "pie" or True:
            m.data["series"] = {s: v[1:] + v[:1] for s, v in t.data["series"].items()}
        try:
            new_ans = answer_from_data(t, m.data)
        except Exception:
            continue
        if is_correct(t.answer, new_ans, t.answer_type, t.tolerance):
            continue                      # rotation did not change the answer; not informative
        changed += 1
        png, meta = render(m)
        caught += not verify(t, png, meta)["ok"]   # judged against the ORIGINAL answer
    return dict(answer_changing_mutations=changed, caught_by_verifier=caught,
                detection_rate=round(caught / changed, 4) if changed else None)
