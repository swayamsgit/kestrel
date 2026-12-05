"""Task specs: random chart data, question templates and ground-truth answers.

Every answer is computed from the underlying data (never from pixels) by a pure
function `answer(data, params)`. The same function is later re-run on data that
was recovered from the rendered image (see verify.py), which is how a task is
proven to be consistent with its picture.
"""
from __future__ import annotations

import hashlib
import json
import math
import random
from dataclasses import dataclass, field, asdict

CHART_TYPES = ["bar", "hbar", "grouped_bar", "stacked_bar", "line", "pie", "scatter"]

THEMES = [
    ("Monthly sales by region", ["North", "South", "East", "West", "Central", "Coastal", "Hills", "Metro", "Valley"], "units", (20, 180)),
    ("Fruit stall weekly stock", ["Apple", "Mango", "Banana", "Grape", "Papaya", "Guava", "Lychee", "Pear", "Plum"], "kg", (15, 140)),
    ("Library visits by weekday", ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Hol", "Eve"], "visits", (30, 260)),
    ("Streaming hours per genre", ["Drama", "Comedy", "Sci-fi", "Docs", "Anime", "Sports", "News", "Kids", "Music"], "hours", (10, 95)),
    ("Plant growth by fertiliser", ["Mix A", "Mix B", "Mix C", "Mix D", "Mix E", "Mix F", "Mix G", "Mix H", "Mix I"], "cm", (8, 70)),
    ("Cafe orders by drink", ["Latte", "Mocha", "Tea", "Cold brew", "Espresso", "Chai", "Matcha", "Soda", "Juice"], "orders", (25, 220)),
    ("App downloads by country", ["India", "Brazil", "Japan", "Kenya", "Chile", "Spain", "Peru", "Norway", "Egypt"], "k", (40, 400)),
    ("Quarterly bike rentals by hub", ["Hub 1", "Hub 2", "Hub 3", "Hub 4", "Hub 5", "Hub 6", "Hub 7", "Hub 8", "Hub 9"], "rentals", (50, 500)),
]
TIME_AXES = [
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    ["2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"],
    ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9", "W10", "W11", "W12"],
]
SERIES_NAMES = ["Alpha", "Bravo", "Cedar", "Delta"]
SCATTER_THEMES = [("Study hours vs exam score", "Hours studied", "Score"),
                  ("Ad spend vs revenue", "Ad spend", "Revenue"),
                  ("Temperature vs ice-cream sales", "Temperature", "Sales"),
                  ("Engine size vs fuel economy", "Engine size", "km per litre")]

DIFFICULTY = {  # n categories, n series, value labels, gridlines, truncated axis, min relative gap
    1: dict(ncat=(4, 5), nser=1, labels=True, grid=False, truncate=False, gap=0.12),
    2: dict(ncat=(6, 7), nser=2, labels=False, grid=True, truncate=False, gap=0.08),
    3: dict(ncat=(8, 9), nser=3, labels=False, grid=True, truncate=True, gap=0.05),
}


@dataclass
class Task:
    task_id: str
    seed: int
    chart_type: str
    difficulty: int
    template: str
    skill: str
    question: str
    answer: object
    answer_type: str          # category | number | boolean | count | choice
    tolerance: float
    params: dict
    data: dict
    style: dict
    title: str
    options: list = field(default_factory=list)

    def to_json(self):
        return asdict(self)


# ---------------------------------------------------------------- data

def _nice_ceil(v):
    mag = 10 ** math.floor(math.log10(max(v, 1)))
    for m in (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10):
        if m * mag >= v:
            return m * mag
    return 10 * mag


def gen_data(rng: random.Random, chart_type: str, diff: int):
    d = DIFFICULTY[diff]
    if chart_type == "scatter":
        return gen_scatter(rng, diff)
    theme = rng.choice(THEMES)
    title, pool, unit, (lo, hi) = theme
    if chart_type in ("line",):
        ncat = rng.randint(*d["ncat"]) + 1
        cats = rng.choice(TIME_AXES)[:min(ncat, 12)]
    else:
        ncat = rng.randint(*d["ncat"])
        if chart_type == "pie":
            ncat = min(ncat, 6)
        cats = rng.sample(pool, ncat)
    nser = d["nser"]
    if chart_type in ("bar", "hbar", "pie"):
        nser = 1
    elif nser == 1:
        nser = 2
    if chart_type == "stacked_bar":
        lo, hi = lo // 2 + 5, hi // 2 + 10
    names = SERIES_NAMES[:nser]
    series = {}
    for s in names:
        if chart_type == "line":
            v = rng.randint(lo, hi)
            vals = []
            for _ in cats:
                v = int(min(hi, max(lo, v + rng.randint(-(hi - lo) // 4, (hi - lo) // 4))))
                vals.append(v)
        elif chart_type == "pie":
            vals = [rng.randint(8, 60) for _ in cats]
        else:
            vals = [rng.randint(lo, hi) for _ in cats]
        series[s] = vals
    if chart_type == "line" and len(names) > 1:
        sep = max(3, int(0.07 * (hi - lo)))
        for i in range(len(cats)):
            order = sorted(names, key=lambda n: series[n][i])
            for a, b in zip(order, order[1:]):
                if series[b][i] - series[a][i] < sep:
                    series[b][i] = series[a][i] + sep
    return dict(categories=cats, series=series, unit=unit, theme=title,
                x_label="" if chart_type == "pie" else ("Period" if chart_type == "line" else "Category"))


def gen_scatter(rng, diff):
    title, xl, yl = rng.choice(SCATTER_THEMES)
    n = {1: 18, 2: 28, 3: 40}[diff]
    mode = rng.choice(["pos", "neg", "none", "clusters"])
    pts = []
    if mode == "clusters":
        k = rng.randint(2, 4)
        centers = []
        tries = 0
        while len(centers) < k and tries < 500:
            tries += 1
            c = (rng.uniform(15, 85), rng.uniform(15, 85))
            if all(math.dist(c, o) > 38 for o in centers):
                centers.append(c)
        k = len(centers)
        per = max(6, n // k)
        for c in centers:
            for _ in range(per):
                a, r = rng.uniform(0, 2 * math.pi), 6.5 * math.sqrt(rng.random())
                pts.append([c[0] + r * math.cos(a), c[1] + r * math.sin(a)])
    else:
        for _ in range(n):
            x = rng.uniform(8, 92)
            noise = rng.gauss(0, {1: 6, 2: 9, 3: 12}[diff])
            if mode == "pos":
                y = 0.85 * x + 8 + noise
            elif mode == "neg":
                y = 100 - 0.85 * x - 6 + noise
            else:
                y = rng.uniform(10, 90)
            pts.append([x, y])
    # clamp, then enforce min separation so markers never merge
    out = []
    for p in pts:
        p = [min(96, max(4, p[0])), min(96, max(4, p[1]))]
        if all(math.hypot((p[0] - q[0]) * 5.5, (p[1] - q[1]) * 2.3) > 12 for q in out):  # >12 px apart so markers never merge
            out.append([round(p[0], 2), round(p[1], 2)])
    return dict(points=out, x_label=xl, y_label=yl, theme=title, mode=mode, unit="")


# ---------------------------------------------------------------- helpers

def _vals(data, s=None):
    ser = data["series"]
    return ser[s] if s else next(iter(ser.values()))


def _range(data):
    allv = [v for s in data["series"].values() for v in s]
    return max(allv) - min(allv) if allv else 1


def _totals(data):
    cats = data["categories"]
    return [sum(data["series"][s][i] for s in data["series"]) for i in range(len(cats))]


def _unique_gap(values, gap, top=True):
    srt = sorted(values, reverse=top)
    return len(srt) > 1 and (srt[0] - srt[1]) >= gap


def _largest_gap_threshold(values, min_gap):
    srt = sorted(values)
    best = None
    for a, b in zip(srt, srt[1:]):
        if b - a >= min_gap and (best is None or abs(srt.index(a) - len(srt) / 2) < abs(best[2] - len(srt) / 2)):
            best = (a, b, srt.index(a))
    return None if best is None else (best[0] + best[1]) / 2


def _link_components(points, thr):
    n = len(points)
    parent = list(range(n))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i in range(n):
        for j in range(i + 1, n):
            if math.dist(points[i], points[j]) <= thr:
                parent[find(i)] = find(j)
    return len({find(i) for i in range(n)})


def _corr(points):
    n = len(points)
    mx = sum(p[0] for p in points) / n
    my = sum(p[1] for p in points) / n
    sx = math.sqrt(sum((p[0] - mx) ** 2 for p in points))
    sy = math.sqrt(sum((p[1] - my) ** 2 for p in points))
    return sum((p[0] - mx) * (p[1] - my) for p in points) / (sx * sy + 1e-9)


# ---------------------------------------------------------------- templates
# Each template: (id, charts, skill, answer_type, build, text, answer)
# build(rng, data, gapfrac) -> params or None (None = not safely answerable).

def _first_series(data):
    return next(iter(data["series"]))


def _multi(data):
    return len(data["series"]) > 1


T = {}


def _reg(tid, charts, skill, atype, build, text, answer, tol=lambda d, p: 0.0, options=None):
    T[tid] = dict(id=tid, charts=set(charts), skill=skill, atype=atype, build=build, text=text,
                  answer=answer, tol=tol, options=options)


SINGLE = ["bar", "hbar", "pie"]
CART1 = ["bar", "hbar"]


# --- argmax / argmin / kth over a single series (or stacked totals)
def _b_arg(top):
    def build(rng, data, gap, chart):
        vals = _totals(data) if chart == "stacked_bar" else _vals(data, _first_series(data))
        g = gap * (max(vals) - min(vals))
        if not _unique_gap(vals, max(g, 1), top):
            return None
        return {"series": None if chart == "stacked_bar" else _first_series(data), "stacked": chart == "stacked_bar"}
    return build


def _a_arg(top):
    def ans(data, p):
        vals = _totals(data) if p["stacked"] else _vals(data, p["series"])
        i = max(range(len(vals)), key=lambda k: vals[k]) if top else min(range(len(vals)), key=lambda k: vals[k])
        return data["categories"][i]
    return ans


_reg("argmax", ["bar", "hbar", "stacked_bar"], "extreme", "category", _b_arg(True),
     lambda d, p: ("Which category has the highest total?" if p["stacked"] else "Which category has the highest value?"), _a_arg(True))
_reg("argmin", ["bar", "hbar", "stacked_bar"], "extreme", "category", _b_arg(False),
     lambda d, p: ("Which category has the lowest total?" if p["stacked"] else "Which category has the lowest value?"), _a_arg(False))


def _b_kth(rng, data, gap, chart):
    vals = _vals(data, _first_series(data))
    k = rng.choice([2, 3])
    if len(vals) < 5:
        return None
    srt = sorted(vals, reverse=True)
    g = max(gap * (srt[0] - srt[-1]), 1)
    if srt[k - 2] - srt[k - 1] < g or srt[k - 1] - srt[k] < g:
        return None
    return {"k": k, "series": _first_series(data)}


def _a_kth(data, p):
    vals = _vals(data, p["series"])
    order = sorted(range(len(vals)), key=lambda i: -vals[i])
    return data["categories"][order[p["k"] - 1]]


_reg("kth", CART1, "ranking", "category", _b_kth,
     lambda d, p: f"Which category has the {'second' if p['k'] == 2 else 'third'}-highest value?", _a_kth)


def _b_read(rng, data, gap, chart):
    s = rng.choice(list(data["series"]))
    cat = rng.choice(data["categories"])
    return {"series": s, "cat": cat}


def _a_read(data, p):
    return data["series"][p["series"]][data["categories"].index(p["cat"])]


def _t_read(d, p):
    if len(d["series"]) > 1 and "series" in p:
        return f"What is the value of {p['series']} for {p['cat']}? ({d['unit']})"
    return f"What is the value for {p['cat']}? ({d['unit']})"


_reg("read_value", ["bar", "hbar", "grouped_bar", "line"], "reading", "number", _b_read, _t_read, _a_read,
     tol=lambda d, p: 0.05 * max(max(s) for s in d["series"].values()))


def _b_diff(rng, data, gap, chart):
    cats = data["categories"]
    a, b = rng.sample(cats, 2)
    s = _first_series(data)
    va, vb = data["series"][s][cats.index(a)], data["series"][s][cats.index(b)]
    if abs(va - vb) < gap * _range(data) * 1.5:
        return None
    return {"a": a, "b": b, "series": s}


def _a_diff(data, p):
    cats, v = data["categories"], data["series"][p["series"]]
    return abs(v[cats.index(p["a"])] - v[cats.index(p["b"])])


_reg("difference", CART1, "arithmetic", "number", _b_diff,
     lambda d, p: f"By how much do {p['a']} and {p['b']} differ? ({d['unit']})", _a_diff,
     tol=lambda d, p: 0.08 * max(max(s) for s in d["series"].values()))


def _b_cmp(rng, data, gap, chart):
    cats = data["categories"]
    a, b = rng.sample(cats, 2)
    s = _first_series(data)
    v = data["series"][s]
    if abs(v[cats.index(a)] - v[cats.index(b)]) < max(gap * _range(data), 1):
        return None
    return {"a": a, "b": b, "series": s}


def _a_cmp(data, p):
    cats, v = data["categories"], data["series"][p["series"]]
    return v[cats.index(p["a"])] > v[cats.index(p["b"])]


_reg("compare", ["bar", "hbar", "pie"], "comparison", "boolean", _b_cmp,
     lambda d, p: f"Is {p['a']} larger than {p['b']}?", _a_cmp)


def _b_count_above(rng, data, gap, chart):
    vals = _vals(data, _first_series(data))
    thr = _largest_gap_threshold(vals, max(gap * _range(data), 1.5))
    if thr is None:
        return None
    n = sum(v > thr for v in vals)
    if n in (0, len(vals)):
        return None
    return {"thr": round(thr, 1), "series": _first_series(data)}


def _a_count_above(data, p):
    return sum(v > p["thr"] for v in _vals(data, p["series"]))


_reg("count_above", CART1, "counting", "count", _b_count_above,
     lambda d, p: f"How many categories have a value above {p['thr']:g}?", _a_count_above)


def _b_series_cat(rng, data, gap, chart):
    cat = rng.choice(data["categories"])
    i = data["categories"].index(cat)
    vals = [data["series"][s][i] for s in data["series"]]
    if not _unique_gap(vals, max(gap * _range(data), 1)):
        return None
    return {"cat": cat}


def _a_series_cat(data, p):
    i = data["categories"].index(p["cat"])
    return max(data["series"], key=lambda s: data["series"][s][i])


_reg("best_series", ["grouped_bar", "stacked_bar", "line"], "legend_mapping", "category", _b_series_cat,
     lambda d, p: f"In {p['cat']}, which series has the highest value?", _a_series_cat)


def _b_series_top(rng, data, gap, chart):
    s = rng.choice(list(data["series"]))
    vals = data["series"][s]
    if not _unique_gap(vals, max(gap * _range(data), 1)):
        return None
    return {"series": s}


def _a_series_top(data, p):
    v = data["series"][p["series"]]
    return data["categories"][max(range(len(v)), key=lambda i: v[i])]


_reg("series_peak", ["grouped_bar", "line", "stacked_bar"], "legend_mapping", "category", _b_series_top,
     lambda d, p: f"For series {p['series']}, which category has its highest value?", _a_series_top)


def _b_stack_total(rng, data, gap, chart):
    return {"cat": rng.choice(data["categories"])}


_reg("stack_total", ["stacked_bar"], "arithmetic", "number", _b_stack_total,
     lambda d, p: f"What is the total for {p['cat']}? ({d['unit']})",
     lambda data, p: sum(s[data["categories"].index(p["cat"])] for s in data["series"].values()),
     tol=lambda d, p: 0.06 * max(_totals(d)))


def _b_stack_seg(rng, data, gap, chart):
    return {"cat": rng.choice(data["categories"]), "series": rng.choice(list(data["series"]))}


_reg("stack_segment", ["stacked_bar"], "reading", "number", _b_stack_seg,
     lambda d, p: f"How large is the {p['series']} segment in {p['cat']}? ({d['unit']})",
     lambda data, p: data["series"][p["series"]][data["categories"].index(p["cat"])],
     tol=lambda d, p: 0.07 * max(_totals(d)))


# --- line
def _b_peak(rng, data, gap, chart):
    s = rng.choice(list(data["series"]))
    v = data["series"][s]
    if not _unique_gap(v, max(gap * _range(data) * 0.6, 1)):
        return None
    return {"series": s}


_reg("line_peak", ["line"], "extreme", "category", _b_peak,
     lambda d, p: (f"At which point does {p['series']} peak?" if len(d["series"]) > 1 else "At which point does the line peak?"),
     _a_series_top)


def _b_trend(rng, data, gap, chart):
    s = rng.choice(list(data["series"]))
    v = data["series"][s]
    if abs(v[-1] - v[0]) < 0.25 * _range(data):
        return None
    return {"series": s}


_reg("net_trend", ["line"], "trend", "choice", _b_trend,
     lambda d, p: (f"Comparing the first and last point, did {p['series']} increase or decrease?" if len(d["series"]) > 1
                   else "Comparing the first and last point, did the line increase or decrease?"),
     lambda data, p: "increase" if data["series"][p["series"]][-1] > data["series"][p["series"]][0] else "decrease",
     options=["increase", "decrease"])


def _b_jump(rng, data, gap, chart):
    s = rng.choice(list(data["series"]))
    v = data["series"][s]
    j = sorted((abs(b - a) for a, b in zip(v, v[1:])), reverse=True)
    if len(j) < 3 or j[0] - j[1] < max(gap * _range(data) * 0.8, 2):
        return None
    return {"series": s}


def _a_jump(data, p):
    v = data["series"][p["series"]]
    i = max(range(len(v) - 1), key=lambda k: abs(v[k + 1] - v[k]))
    return f"{data['categories'][i]}-{data['categories'][i + 1]}"


_reg("biggest_jump", ["line"], "trend", "category", _b_jump,
     lambda d, p: (f"Between which two consecutive points does {p['series']} change the most?" if len(d["series"]) > 1
                   else "Between which two consecutive points does the line change the most?"), _a_jump)


def _b_cross(rng, data, gap, chart):
    names = list(data["series"])
    if len(names) < 2:
        return None
    a, b = names[0], names[1]
    diff = [x - y for x, y in zip(data["series"][a], data["series"][b])]
    if min(abs(x) for x in diff) < max(gap * _range(data) * 0.5, 2):
        return None
    return {"a": a, "b": b}


def _a_cross(data, p):
    diff = [x - y for x, y in zip(data["series"][p["a"]], data["series"][p["b"]])]
    return any(d1 * d2 < 0 for d1, d2 in zip(diff, diff[1:]))


_reg("lines_cross", ["line"], "trend", "boolean", _b_cross,
     lambda d, p: f"Do the lines for {p['a']} and {p['b']} cross at any point?", _a_cross)


# --- pie
def _b_pie_top(rng, data, gap, chart):
    v = _vals(data)
    if not _unique_gap(v, max(0.12 * sum(v) / len(v), 3)):
        return None
    return {"series": _first_series(data)}


_reg("pie_largest", ["pie"], "extreme", "category", _b_pie_top,
     lambda d, p: "Which slice is the largest?", _a_arg(True))
T["pie_largest"]["build"] = lambda rng, data, gap, chart: (
    {"series": _first_series(data), "stacked": False} if _unique_gap(_vals(data), max(0.12 * sum(_vals(data)) / len(_vals(data)), 3)) else None)


def _b_pie_share(rng, data, gap, chart):
    return {"cat": rng.choice(data["categories"]), "series": _first_series(data)}


_reg("pie_share", ["pie"], "arithmetic", "number", _b_pie_share,
     lambda d, p: f"What percentage of the pie is {p['cat']}?",
     lambda data, p: 100.0 * data["series"][p["series"]][data["categories"].index(p["cat"])] / sum(data["series"][p["series"]]),
     tol=lambda d, p: 3.0)


def _b_pie_half(rng, data, gap, chart):
    v = _vals(data)
    tot = sum(v)
    cats = data["categories"]
    a, b = rng.sample(cats, 2)
    s = v[cats.index(a)] + v[cats.index(b)]
    if abs(s / tot - 0.5) < 0.07:
        return None
    return {"a": a, "b": b, "series": _first_series(data)}


_reg("pie_half", ["pie"], "arithmetic", "boolean", _b_pie_half,
     lambda d, p: f"Do {p['a']} and {p['b']} together make up more than half of the pie?",
     lambda data, p: (data["series"][p["series"]][data["categories"].index(p["a"])] + data["series"][p["series"]][data["categories"].index(p["b"])])
     > 0.5 * sum(data["series"][p["series"]]))


# --- scatter
def _b_corr(rng, data, gap, chart):
    r = _corr(data["points"])
    if data.get("mode") == "clusters" or abs(r) < 0.0 or (0.25 < abs(r) < 0.55):
        return None
    return {}


def _a_corr(data, p):
    r = _corr(data["points"])
    return "positive" if r > 0.4 else ("negative" if r < -0.4 else "none")


_reg("correlation", ["scatter"], "trend", "choice", _b_corr,
     lambda d, p: "Is the relationship between the two variables positive, negative or is there no clear relationship?", _a_corr,
     options=["positive", "negative", "none"])


def _b_above_line(rng, data, gap, chart):
    ys = [p[1] for p in data["points"]]
    thr = _largest_gap_threshold(ys, 2.2)
    if thr is None:
        return None
    n = sum(y > thr for y in ys)
    if n in (0, len(ys)):
        return None
    return {"thr": round(thr, 1)}


_reg("points_above", ["scatter"], "counting", "count", _b_above_line,
     lambda d, p: f"How many points lie above the dashed horizontal line?",
     lambda data, p: sum(q[1] > p["thr"] for q in data["points"]))


def _b_clusters(rng, data, gap, chart):
    if data.get("mode") != "clusters":
        return None
    return {}


_reg("cluster_count", ["scatter"], "counting", "count", _b_clusters,
     lambda d, p: "How many separate clusters of points are there?",
     lambda data, p: _link_components(data["points"], 14.0))


TEMPLATES_FOR = {c: [t for t in T.values() if c in t["charts"]] for c in CHART_TYPES}


# ---------------------------------------------------------------- factory

def fingerprint(chart_type, data, template, params):
    blob = json.dumps([chart_type, data, template, params], sort_keys=True)
    return hashlib.sha256(blob.encode()).hexdigest()[:12]


def make_task(seed: int, chart_type: str | None = None, difficulty: int | None = None,
              template: str | None = None) -> Task:
    rng = random.Random(seed)
    chart = chart_type or CHART_TYPES[rng.randrange(len(CHART_TYPES))]
    diff = difficulty or rng.choice([1, 2, 3])
    cfg = DIFFICULTY[diff]
    for attempt in range(400):
        data = gen_data(rng, chart, diff)
        cands = list(TEMPLATES_FOR[chart]) if template is None else [T[template]]
        rng.shuffle(cands)
        for t in cands:
            params = t["build"](rng, data, cfg["gap"], chart)
            if params is None:
                continue
            ans = t["answer"](data, params)
            tol = t["tol"](data, params)
            if chart == "pie":
                params = dict(params)
            style = dict(labels=cfg["labels"], grid=cfg["grid"], truncate=cfg["truncate"] and chart in ("bar", "hbar", "grouped_bar", "line"),
                         palette=rng.choice(["vivid", "cool", "warm"]))
            theme = data.get("theme", "Chart")
            tid = fingerprint(chart, data, t["id"], params)
            return Task(task_id=tid, seed=seed, chart_type=chart, difficulty=diff, template=t["id"],
                        skill=t["skill"], question=t["text"](data, params), answer=ans,
                        answer_type=t["atype"], tolerance=tol, params=params, data=data, style=style,
                        title=theme, options=list(t["options"] or []))
    raise RuntimeError(f"could not build a task for seed={seed} chart={chart}")


def is_correct(task_answer, pred, answer_type, tol):
    if pred is None:
        return False
    if answer_type == "number":
        try:
            return abs(float(pred) - float(task_answer)) <= tol
        except (TypeError, ValueError):
            return False
    if answer_type == "count":
        try:
            return int(round(float(pred))) == int(task_answer)
        except (TypeError, ValueError):
            return False
    if answer_type == "boolean":
        if isinstance(pred, str):
            pred = pred.strip().lower() in ("yes", "true")
        return bool(pred) == bool(task_answer)
    return str(pred).strip().lower() == str(task_answer).strip().lower()


def answer_from_data(task: Task, data):
    return T[task.template]["answer"](data, task.params)
