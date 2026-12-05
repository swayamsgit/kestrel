"""python -m vtf.cli {demo,generate,report,solve}"""
import argparse
import json
import sys
from pathlib import Path

from .factory import generate
from .render import render
from .report import run_all
from .spec import CHART_TYPES, make_task
from .verify import verify


def main(argv=None):
    p = argparse.ArgumentParser(prog="vtf")
    sub = p.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("generate", help="write N verified tasks (PNG + tasks.jsonl)")
    g.add_argument("-n", type=int, default=50); g.add_argument("--seed", type=int, default=0)
    g.add_argument("--out", default="dataset"); g.add_argument("--charts", nargs="*", default=None)
    r = sub.add_parser("report", help="full pipeline + benchmark + REPORT.md")
    r.add_argument("-n", type=int, default=350); r.add_argument("--out", default="outputs")
    d = sub.add_parser("demo", help="make one task and verify it")
    d.add_argument("--seed", type=int, default=7); d.add_argument("--chart", choices=CHART_TYPES, default="bar")
    d.add_argument("--difficulty", type=int, choices=[1, 2, 3], default=2)
    a = p.parse_args(argv)
    if a.cmd == "generate":
        tasks, st = generate(a.n, a.seed, a.charts, out_dir=a.out)
        print(json.dumps(st), f"-> {a.out}/tasks.jsonl")
    elif a.cmd == "report":
        res = run_all(a.out, a.n)
        print(Path(a.out, "REPORT.md").read_text())
    else:
        t = make_task(a.seed, a.chart, a.difficulty)
        png, meta = render(t)
        Path("demo.png").write_bytes(png)
        print("Q:", t.question, "\nA:", t.answer, "\nverify:", verify(t, png, meta), "\nwrote demo.png")


if __name__ == "__main__":
    main()
