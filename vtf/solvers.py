"""Solvers: things that answer a task. All share `solve(task, png, meta) -> prediction`.

- ClassicalCV: reads pixels with verify.extract. A ceiling / sanity reference.
- RandomPrior: knows nothing, guesses from the answer type.
- SimulatedModel: a parametric stand-in for a vision-language model. It perturbs
  the true data the way imperfect perception does (reading noise that is lower
  when value labels are printed, mis-mapped neighbouring categories and series,
  harder when axes are truncated) then answers from that. It exists to exercise
  and calibrate the harness without API keys. It is NOT a real model.
- OpenAICompatSolver: adapter for a real VLM behind an OpenAI-compatible
  /chat/completions endpoint (set VTF_API_BASE, VTF_API_KEY, VTF_MODEL).
"""
from __future__ import annotations

import base64
import json
import math
import os
import random
import re
import urllib.request

from .spec import Task, T, answer_from_data
from .verify import extract


class ClassicalCV:
    name = "classical-cv (reads pixels)"

    def solve(self, task, png, meta):
        return answer_from_data(task, extract(task, png, meta))


class RandomPrior:
    name = "random-prior"

    def __init__(self, seed=0):
        self.rng = random.Random(seed)

    def solve(self, task, png, meta):
        t = task.answer_type
        d = task.data
        if t == "category":
            if task.template == "biggest_jump":
                i = self.rng.randrange(len(d["categories"]) - 1)
                return f"{d['categories'][i]}-{d['categories'][i + 1]}"
            if task.template in ("best_series",):
                return self.rng.choice(list(d["series"]))
            return self.rng.choice(d["categories"])
        if t == "boolean":
            return self.rng.random() < 0.5
        if t == "choice":
            return self.rng.choice(task.options)
        if t == "count":
            return self.rng.randint(1, 6)
        allv = [v for s in d.get("series", {"a": [50]}).values() for v in s]
        return self.rng.uniform(min(allv), max(allv))


class SimulatedModel:
    def __init__(self, name, sigma, swap, label_gain=0.25, trunc_penalty=1.6, seed=0):
        self.name, self.sigma, self.swap, self.label_gain, self.trunc = name, sigma, swap, label_gain, trunc_penalty
        self.rng = random.Random(f"{name}-{seed}")

    def solve(self, task: Task, png, meta):
        r, d, st = self.rng, task.data, task.style
        if task.chart_type == "scatter":
            s = self.sigma * 100 * 0.35
            pts = [[x + r.gauss(0, s), y + r.gauss(0, s)] for x, y in d["points"]]
            miss = r.random() < self.swap * 2          # occasionally merges/overlooks a point
            if miss and len(pts) > 3:
                pts.pop(r.randrange(len(pts)))
            return answer_from_data(task, dict(d, points=pts))
        sig = self.sigma * (self.label_gain if st["labels"] else 1.0) * (self.trunc if st["truncate"] else 1.0)
        nser = len(d["series"])
        p_swap = self.swap * (1 + 0.15 * (len(d["categories"]) - 4)) * (1 + 0.5 * (nser - 1)) * (0.3 if st["labels"] else 1)
        series = {}
        for s, vals in d["series"].items():
            mx = max(vals)
            series[s] = [v + r.gauss(0, sig * mx) for v in vals]
        # category mis-mapping: swap neighbouring items' values
        for s in series:
            v = series[s]
            for i in range(len(v) - 1):
                if r.random() < p_swap:
                    v[i], v[i + 1] = v[i + 1], v[i]
        if nser > 1 and r.random() < p_swap * 1.5:     # legend / colour confusion
            a, b = r.sample(list(series), 2)
            series[a], series[b] = series[b], series[a]
        return answer_from_data(task, dict(d, series=series))


class OpenAICompatSolver:
    """Real model adapter (not exercised in the shipped results: no API key was available)."""

    def __init__(self):
        self.base = os.environ["VTF_API_BASE"].rstrip("/")
        self.key = os.environ["VTF_API_KEY"]
        self.model = os.environ["VTF_MODEL"]
        self.name = f"vlm:{self.model}"

    def solve(self, task, png, meta):
        hint = {"category": "Answer with exactly one category/series label from the chart.",
                "number": "Answer with a single number only.", "count": "Answer with a single integer only.",
                "boolean": "Answer yes or no.", "choice": f"Answer with one of: {', '.join(task.options)}."}[task.answer_type]
        body = {"model": self.model, "temperature": 0, "max_tokens": 20, "messages": [{"role": "user", "content": [
            {"type": "text", "text": f"{task.question}\n{hint} No explanation."},
            {"type": "image_url", "image_url": {"url": "data:image/png;base64," + base64.b64encode(png).decode()}}]}]}
        req = urllib.request.Request(self.base + "/chat/completions", json.dumps(body).encode(),
                                     {"Content-Type": "application/json", "Authorization": f"Bearer {self.key}"})
        txt = json.load(urllib.request.urlopen(req, timeout=60))["choices"][0]["message"]["content"].strip()
        if task.answer_type in ("number", "count"):
            m = re.search(r"-?\d+(\.\d+)?", txt)
            return float(m.group()) if m else None
        if task.answer_type == "boolean":
            return txt.lower().startswith("y")
        return txt.strip(" .'\"")


def default_solvers():
    return [ClassicalCV(),
            SimulatedModel("sim-strong (sigma 3%)", 0.03, 0.008),
            SimulatedModel("sim-mid (sigma 7%)", 0.07, 0.035),
            SimulatedModel("sim-weak (sigma 14%)", 0.14, 0.09),
            RandomPrior()]
