"""End-to-end run: generate -> verify -> measure -> benchmark -> write results and a report."""
from __future__ import annotations

import json
import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from . import evaluate as ev
from .factory import generate
from .metrics import diversity, mutation_test, near_duplicates, repeatability
from .solvers import default_solvers


def run_all(out="outputs", n=350, seed0=0):
    out = Path(out)
    out.mkdir(exist_ok=True, parents=True)
    t0 = time.time()
    tasks, gstats = generate(n, seed0, out_dir=out / "dataset")
    res = dict(version="1.0.0", n_tasks=len(tasks), generation=gstats, diversity=diversity(tasks),
               near_duplicate_rate=round(near_duplicates(tasks), 4), repeatability=repeatability(70),
               mutation_test=mutation_test(tasks))
    solvers = default_solvers()
    rows = ev.run(tasks, solvers)
    res["accuracy_overall"] = ev.overall(rows)
    for key in ("diff", "chart", "skill", "truncated", "labels"):
        res[f"accuracy_by_{key}"] = ev.table(rows, key)
    res["accuracy_by_template"] = ev.table(rows, "template")
    res["runtime_s"] = round(time.time() - t0, 1)
    res = json.loads(json.dumps(res, default=float))   # normalise keys the way the file will hold them
    (out / "results.json").write_text(json.dumps(res, indent=1))
    _chart(res, out)
    (out / "REPORT.md").write_text(_md(res))
    return res


def _chart(res, out):
    fig, axs = plt.subplots(1, 2, figsize=(11, 4), dpi=110)
    names = list(res["accuracy_by_diff"])
    cols = ["#4363d8", "#3cb44b", "#f58231", "#e6194b", "#999999"]
    for s, c in zip(names, cols):
        d = res["accuracy_by_diff"][s]
        axs[0].plot([1, 2, 3], [d[str(k)]["acc"] for k in (1, 2, 3)], marker="o", label=s, color=c)
    axs[0].set_xticks([1, 2, 3]); axs[0].set_xlabel("difficulty"); axs[0].set_ylabel("accuracy"); axs[0].set_ylim(0, 1.02)
    axs[0].legend(fontsize=7); axs[0].set_title("Accuracy by difficulty")
    ch = list(res["accuracy_by_chart"][names[2]])
    w = 0.25
    for j, s in enumerate(names[1:4]):
        axs[1].bar([i + (j - 1) * w for i in range(len(ch))], [res["accuracy_by_chart"][s][c]["acc"] for c in ch], w, label=s, color=cols[j + 1])
    axs[1].set_xticks(range(len(ch))); axs[1].set_xticklabels(ch, rotation=25, fontsize=8); axs[1].set_ylim(0, 1.02)
    axs[1].set_title("Accuracy by chart type (simulated profiles)")
    fig.tight_layout(); fig.savefig(out / "accuracy.png"); plt.close(fig)


def _pct(x):
    return f"{100 * x:.1f}%"


def _md(r):
    L = ["# Validation report", ""]
    g, dv = r["generation"], r["diversity"]
    L += [f"Tasks: **{r['n_tasks']}** verified, unique tasks (attempted {g['attempted']}, rejected by pixel check {g['rejected_verify']}, duplicates {g['rejected_duplicate']}).", "",
          "## Reliable", "",
          f"- Every shipped task passed the pixel round trip: a classical CV reader recovered the data from the PNG alone and re-derived the ground-truth answer ({r['n_tasks']}/{r['n_tasks']}).",
          f"- Negative control: of {r['mutation_test']['answer_changing_mutations']} pictures deliberately altered so the answer changes, the verifier rejected {r['mutation_test']['caught_by_verifier']} ({_pct(r['mutation_test']['detection_rate'])}).", "",
          "## Repeatable", "",
          f"- Same seed twice, {r['repeatability']['n']} tasks: identical question and answer in {r['repeatability']['identical_question_answer']}, byte-identical PNG in {r['repeatability']['identical_png_bytes']}.", "",
          "## Varied", "",
          f"- {dv['unique_datasets']} unique datasets, {dv['unique_questions']} unique question strings, {dv['templates_used']}/{dv['templates_available']} question templates, {dv['chart_template_combos']} chart-by-template combinations.",
          f"- Chart-type entropy {dv['chart_entropy_bits']} bits (max 2.807), template entropy {dv['template_entropy_bits']} bits. Near-duplicate rate {_pct(r['near_duplicate_rate'])}. True/False answers split {_pct(dv['majority_answer_rate_boolean'])} majority.", "",
          "## Benchmark (does the factory tell solvers apart?)", "",
          "Solvers: a classical CV reader, three *simulated* perception profiles (stand-ins, not real models), and a random prior. Real VLMs plug in through `OpenAICompatSolver`; none was run here.", "",
          "| solver | overall | easy | medium | hard |", "|---|---|---|---|---|"]
    for s, d in r["accuracy_overall"].items():
        dd = r["accuracy_by_diff"][s]
        L.append(f"| {s} | {_pct(d['all']['acc'])} | " + " | ".join(_pct(dd[str(k)]["acc"]) for k in (1, 2, 3)) + " |")
    L += ["", "### Where the simulated mid profile fails most (by skill)", ""]
    mid = [s for s in r["accuracy_by_skill"] if "mid" in s][0]
    for k, v in sorted(r["accuracy_by_skill"][mid].items(), key=lambda kv: kv[1]["acc"]):
        L.append(f"- {k}: {_pct(v['acc'])} (n={v['n']})")
    L += ["", f"Runtime {r['runtime_s']} s on one CPU core.", ""]
    return "\n".join(L)
