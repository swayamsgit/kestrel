"""Deterministic matplotlib rendering with an exact pixel-to-data calibration.

The axes rectangle is fixed, so the mapping from data to pixel is known exactly
and is returned as metadata. verify.py uses it to read the picture back.
"""
from __future__ import annotations

import io
import math

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Patch

from .spec import Task, _nice_ceil, _totals

W, H, DPI = 640, 400, 100
PALETTES = {
    "vivid": ["#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4", "#46f0f0"],
    "cool": ["#1f77b4", "#2ca02c", "#9467bd", "#e377c2", "#17becf", "#8c564b"],
    "warm": ["#d62728", "#ff7f0e", "#8c564b", "#bcbd22", "#7f3fbf", "#2a9d8f"],
}
AX_RECT = [0.10, 0.20, 0.86, 0.58]


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _setup(task):
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 9, "svg.hashsalt": "vtf"})
    fig = plt.figure(figsize=(W / DPI, H / DPI), dpi=DPI, facecolor="white")
    fig.text(0.5, 0.955, task.title, ha="center", va="center", fontsize=12, fontweight="bold")
    return fig


def render(task: Task):
    """Return (png_bytes, meta)."""
    pal = PALETTES[task.style["palette"]]
    fig = _setup(task)
    d, st = task.data, task.style
    meta = dict(W=W, H=H, chart=task.chart_type)
    ct = task.chart_type
    if ct == "pie":
        _pie(fig, task, pal, meta)
    elif ct == "scatter":
        _scatter(fig, task, pal, meta)
    else:
        _cartesian(fig, task, pal, meta)
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=DPI, metadata={"Software": None})
    plt.close(fig)
    return buf.getvalue(), meta


def _legend(fig, names, colors, ncol):
    fig.legend([Patch(color=c) for c in colors], names, loc="upper center", ncol=ncol,
               bbox_to_anchor=(0.5, 0.925), frameon=False, fontsize=9)


def _cartesian(fig, task, pal, meta):
    d, st, ct = task.data, task.style, task.chart_type
    ax = fig.add_axes(AX_RECT)
    cats, series = d["categories"], d["series"]
    names = list(series)
    n, k = len(cats), len(names)
    colors = pal[:k]
    top_val = max(_totals(d)) if ct == "stacked_bar" else max(max(v) for v in series.values())
    ymax = _nice_ceil(top_val * 1.18)
    lo_val = min(min(v) for v in series.values())
    ymin = 0
    if st["truncate"]:
        ymin = math.floor(lo_val * 0.55 / 10) * 10
    horizontal = ct == "hbar"
    ax.set_axisbelow(True)
    centers = {s: [] for s in names}
    half = 0.0
    xs = np.arange(n)
    if ct in ("bar", "hbar", "grouped_bar", "stacked_bar"):
        width = 0.8 / k if ct == "grouped_bar" else 0.6
        half = width / 2
        bottoms = np.zeros(n)
        for j, s in enumerate(names):
            vals = np.array(series[s], dtype=float)
            off = (j - (k - 1) / 2) * width if ct == "grouped_bar" else 0
            pos = xs + off
            if horizontal:
                ax.barh(pos, vals, height=width, color=colors[j], zorder=3)
            elif ct == "stacked_bar":
                ax.bar(pos, vals, bottom=bottoms, width=width, color=colors[j], zorder=3)
            else:
                ax.bar(pos, vals, width=width, color=colors[j], zorder=3)
            centers[s] = [float(p) for p in pos]
            if st["labels"] and ct != "stacked_bar":
                for p, v in zip(pos, vals):
                    if horizontal:
                        ax.text(v + ymax * 0.01, p, f"{v:g}", va="center", fontsize=8, zorder=5)
                    else:
                        ax.text(p, v + ymax * 0.012, f"{v:g}", ha="center", va="bottom", fontsize=8, zorder=5)
            if ct == "stacked_bar":
                bottoms = bottoms + vals
        if ct == "stacked_bar" and st["labels"]:
            for p, tot in zip(xs, _totals(d)):
                ax.text(p, tot + ymax * 0.012, f"{tot:g}", ha="center", va="bottom", fontsize=8, zorder=5)
    else:  # line
        for j, s in enumerate(names):
            vals = series[s]
            ax.plot(xs, vals, color=colors[j], lw=2.2, marker="o", ms=5.5, zorder=3)
            centers[s] = [float(p) for p in xs]
            if st["labels"]:
                for p, v in zip(xs, vals):
                    ax.annotate(f"{v:g}", (p, v), xytext=(0, 8), textcoords="offset points", ha="center", fontsize=7.5, zorder=5)
        ax.set_xlim(-0.5, n - 0.5)
    if horizontal:
        ax.set_yticks(xs)
        ax.set_yticklabels(cats)
        ax.invert_yaxis() if False else None
        ax.set_xlim(ymin, ymax)
        ax.set_ylim(-0.6, n - 0.4)
        ax.set_xlabel(d["unit"])
        if st["grid"]:
            ax.grid(axis="x", color="#d9d9d9", lw=0.8)
    else:
        ax.set_xticks(xs)
        ax.set_xticklabels(cats, rotation=30 if n > 6 else 0, ha="right" if n > 6 else "center")
        ax.set_ylim(ymin, ymax)
        if ct != "line":
            ax.set_xlim(-0.6, n - 0.4)
        ax.set_ylabel(d["unit"])
        if st["grid"]:
            ax.grid(axis="y", color="#d9d9d9", lw=0.8)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    if k > 1:
        _legend(fig, names, colors, k)
    fig.canvas.draw()
    tr = ax.transData
    if horizontal:
        p0, p1 = tr.transform((0, 0)), tr.transform((100, 0))
        a = (p1[0] - p0[0]) / 100.0
        b = p0[0]
        cat_px = {s: [H - tr.transform((0, c))[1] for c in centers[s]] for s in names}
        half_px = abs(tr.transform((0, half))[1] - tr.transform((0, 0))[1])
        meta.update(orient="h", a=a, b=b)
    else:
        p0, p1 = tr.transform((0, 0)), tr.transform((0, 100))
        a = (p1[1] - p0[1]) / 100.0
        b = p0[1]
        cat_px = {s: [tr.transform((c, 0))[0] for c in centers[s]] for s in names}
        half_px = abs(tr.transform((half, 0))[0] - tr.transform((0, 0))[0])
        meta.update(orient="v", a=a, b=b)
    meta.update(row_lo=int(H * (1 - AX_RECT[1] - AX_RECT[3])), row_hi=int(H * (1 - AX_RECT[1])) + 1,
                cat_px=cat_px, half_px=half_px, colors={s: pal[j] for j, s in enumerate(names)},
                stacked=ct == "stacked_bar")


def _pie(fig, task, pal, meta):
    d, st = task.data, task.style
    cats = d["categories"]
    vals = next(iter(d["series"].values()))
    S = 300 / W
    ax = fig.add_axes([0.04, 0.06, S, 300 / H])
    colors = pal[:len(cats)]
    wedges, _t, *auto = ax.pie(vals, colors=colors, startangle=90, counterclock=False, radius=1.0,
                               wedgeprops=dict(edgecolor="white", linewidth=1.2),
                               autopct=(lambda p: f"{p:.0f}%") if st["labels"] else None, pctdistance=0.58,
                               textprops=dict(color="white", fontsize=9, fontweight="bold"))
    ax.set_xlim(-1.05, 1.05)
    ax.set_ylim(-1.05, 1.05)
    ax.set_aspect("equal")
    fig.legend([Patch(color=c) for c in colors], cats, loc="center right", bbox_to_anchor=(0.97, 0.45), frameon=False, fontsize=10)
    fig.canvas.draw()
    c = ax.transData.transform((0, 0))
    r = abs(ax.transData.transform((1, 0))[0] - c[0])
    meta.update(cx=float(c[0]), cy=float(H - c[1]), R=float(r), colors=colors, labels=bool(st["labels"]))


def _scatter(fig, task, pal, meta):
    d, st = task.data, task.style
    ax = fig.add_axes(AX_RECT)
    pts = np.array(d["points"])
    col = pal[0]
    ax.scatter(pts[:, 0], pts[:, 1], s=34, color=col, linewidths=0, zorder=3)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.set_xlabel(d["x_label"])
    ax.set_ylabel(d["y_label"])
    if task.template == "points_above":
        ax.axhline(task.params["thr"], color="#555555", ls="--", lw=1.3, zorder=2)
    if st["grid"]:
        ax.grid(color="#e3e3e3", lw=0.8)
        ax.set_axisbelow(True)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    fig.canvas.draw()
    tr = ax.transData
    p0, p1 = tr.transform((0, 0)), tr.transform((100, 100))
    meta.update(ax=(p1[0] - p0[0]) / 100.0, bx=float(p0[0]), ay=(p1[1] - p0[1]) / 100.0, by=float(p0[1]), color=col)
