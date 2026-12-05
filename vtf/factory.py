"""Generation pipeline: sample -> render -> pixel-verify -> de-duplicate -> keep."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from .render import render
from .spec import CHART_TYPES, Task, make_task
from .verify import verify


def generate(n: int, seed0: int = 0, chart_types=None, difficulties=(1, 2, 3), out_dir=None, save_png=True):
    """Generate n verified, unique tasks. Returns (tasks, stats). Rejected tasks are counted, never shipped."""
    chart_types = chart_types or CHART_TYPES
    kept, seen = [], set()
    stats = dict(attempted=0, rejected_verify=0, rejected_duplicate=0)
    seed = seed0
    out = Path(out_dir) if out_dir else None
    if out:
        (out / "images").mkdir(parents=True, exist_ok=True)
    while len(kept) < n:
        i = len(kept)
        ct = chart_types[i % len(chart_types)]
        diff = difficulties[(i // len(chart_types)) % len(difficulties)]
        seed += 1
        stats["attempted"] += 1
        t = make_task(seed, ct, diff)
        if t.task_id in seen:
            stats["rejected_duplicate"] += 1
            continue
        png, meta = render(t)
        rep = verify(t, png, meta)
        if not rep["ok"]:
            stats["rejected_verify"] += 1
            continue
        seen.add(t.task_id)
        rec = t.to_json()
        rec["image"] = f"images/{t.task_id}.png"
        rec["image_sha256"] = hashlib.sha256(png).hexdigest()
        rec["verification"] = rep
        kept.append((t, rec))
        if out and save_png:
            (out / rec["image"]).write_bytes(png)
    if out:
        with open(out / "tasks.jsonl", "w") as f:
            for _t, rec in kept:
                f.write(json.dumps(rec, default=float) + "\n")
    return [t for t, _ in kept], stats
