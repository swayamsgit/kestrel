"""Pixel round-trip verification.

A classical computer-vision reader recovers the chart's data from the rendered
PNG alone (colour masks plus the known axis calibration). The task template's
answer function is then re-run on the recovered data. A task is accepted only if
that answer matches the ground truth from the underlying data.
"""
from __future__ import annotations

import io
import math

import numpy as np
from PIL import Image
from scipy import ndimage

from .render import hex_rgb
from .spec import Task, T, answer_from_data, is_correct


def load(png: bytes):
    return np.asarray(Image.open(io.BytesIO(png)).convert("RGB")).astype(int)


def _mask(img, rgb, tol=38):
    return (np.abs(img - np.array(rgb)).sum(axis=2) < tol)


def extract(task: Task, png: bytes, meta: dict) -> dict:
    img = load(png)
    H = meta["H"]
    d = task.data
    ct = task.chart_type
    if ct == "pie":
        vals = _read_pie(img, meta, len(d["categories"]))
        return dict(d, series={next(iter(d["series"])): vals})
    if ct == "scatter":
        return dict(d, points=_read_scatter(img, meta))
    series = {}
    for s, centers in meta["cat_px"].items():
        m = _mask(img, hex_rgb(meta["colors"][s]))
        m[:meta["row_lo"], :] = False  # ignore title/legend
        m[meta["row_hi"]:, :] = False
        out = []
        for c in centers:
            if meta["orient"] == "v":
                lo, hi = int(round(c - meta["half_px"] * 0.6)), int(round(c + meta["half_px"] * 0.6)) + 1
                band = m[:, lo:hi]
                rows = np.where(band.sum(axis=1) >= max(1, (hi - lo) // 2))[0]
                if ct == "line":
                    col = m[:, int(round(c))]
                    rows = np.where(col)[0]
                    out.append(((H - float(np.median(rows))) - meta["b"] - 0.0) / meta["a"] if len(rows) else float("nan"))
                    continue
                if not len(rows):
                    out.append(float("nan"))
                    continue
                top = (H - rows.min()) - meta["b"]
                bot = (H - (rows.max() + 1)) - meta["b"]
                out.append((top / meta["a"]) - ((bot / meta["a"]) if meta["stacked"] else 0))
            else:
                lo, hi = int(round(c - meta["half_px"] * 0.6)), int(round(c + meta["half_px"] * 0.6)) + 1
                # c is a row coordinate (already image rows)
                band = m[lo:hi, :]
                cols = np.where(band.sum(axis=0) >= max(1, (hi - lo) // 2))[0]
                out.append(((cols.max() + 1) - meta["b"]) / meta["a"] if len(cols) else float("nan"))
        series[s] = out
    return dict(d, series=series)


def _read_pie(img, meta, n):
    cols = [hex_rgb(c) for c in meta["colors"]][:n]
    counts = np.zeros(n)
    steps = 1440
    r = 0.88 * meta["R"] if meta.get("labels") else 0.72 * meta["R"]
    for k in range(steps):
        th = math.radians(90 - 360 * (k + 0.5) / steps)
        x, y = meta["cx"] + r * math.cos(th), meta["cy"] - r * math.sin(th)
        px = img[int(round(y)), int(round(x))]
        dist = [np.abs(px - np.array(c)).sum() for c in cols]
        j = int(np.argmin(dist))
        if dist[j] < 60:
            counts[j] += 1
    return list(100.0 * counts / max(counts.sum(), 1))


def _read_scatter(img, meta):
    m = _mask(img, hex_rgb(meta["color"]), tol=60)
    lab, n = ndimage.label(m)
    pts = []
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(ys) < 6:
            continue
        cx, cy = xs.mean() + 0.5, ys.mean() + 0.5
        pts.append([(cx - meta["bx"]) / meta["ax"], ((meta["H"] - cy) - meta["by"]) / meta["ay"]])
    return pts


def verify(task: Task, png: bytes, meta: dict) -> dict:
    """Return a report: ok flag, recovered answer, worst data-recovery error."""
    rec = extract(task, png, meta)
    err = None
    if task.chart_type == "scatter":
        a = sorted(map(tuple, task.data["points"]))
        b = sorted(map(tuple, rec["points"]))
        err = float(len(a) != len(b))
    else:
        errs = []
        for s, v in task.data["series"].items():
            for x, y in zip(v, rec["series"][s]):
                errs.append(abs(x - y) if not math.isnan(y) else 1e9)
        err = max(errs) if errs else 0.0
    try:
        pred = answer_from_data(task, rec)
    except Exception:
        pred = None
    ok = is_correct(task.answer, pred, task.answer_type, task.tolerance)
    return dict(ok=bool(ok), recovered_answer=pred, max_recovery_error=err)
