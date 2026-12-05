# Kestrel

Innodata AI Hackathon 2026, challenge 2. Generates synthetic charts (bar, horizontal bar, grouped bar, stacked bar, line, pie, scatter) with questions whose answers are verified against the picture, then benchmarks models on them to show where they succeed and fail.

Live demo: https://kestrel-vtf.pages.dev/
Walkthrough video: https://youtu.be/HSMrzRF-N7E

## Setup

    python3 -m venv .venv && . .venv/bin/activate
    pip install -r requirements.txt          # matplotlib, numpy, Pillow, scipy
    python -m unittest discover -s tests     # 8 tests, about 4 s
    python -m vtf.cli demo --chart line --difficulty 3 --seed 5   # one task, writes demo.png
    python -m vtf.cli generate -n 100 --out dataset               # PNGs + tasks.jsonl
    python -m vtf.cli report -n 350 --out outputs                 # full run, about 1 minute

To test a real vision model, set `VTF_API_BASE`, `VTF_API_KEY`, `VTF_MODEL` (any OpenAI-compatible chat endpoint) and add `OpenAICompatSolver()` to `default_solvers()` in `vtf/solvers.py`. This adapter was not run for the shipped results (no key was available).

## Layout

- `vtf/spec.py` data generator, 21 question templates, ground-truth answer functions, scoring
- `vtf/render.py` deterministic matplotlib drawing with exact pixel-to-data calibration
- `vtf/verify.py` pixel round-trip check (colour masks, connected components, pie sampling)
- `vtf/factory.py` generate, verify, de-duplicate
- `vtf/solvers.py`, `vtf/evaluate.py` benchmark harness
- `vtf/metrics.py` diversity, repeatability, negative-control tests
- `outputs/` sample outputs: `dataset/` (350 PNGs + `tasks.jsonl`), `results.json`, `REPORT.md`, `accuracy.png`, `sample-eval-pack.zip` (browser eval pack: 24 PNGs + `eval.jsonl` prompts/answers), `sample-eval-runner.py` (scores a vision endpoint against a pack)
- `web/src/` source of the browser edition (TypeScript, React)

## Technical explanation

1. A seeded generator samples a dataset from a theme and a chart type. Difficulty sets category count, series count, printed values, gridlines and a truncated axis.
2. A question template builds its parameters and refuses the dataset when the answer would be close to a tie. Answers come from a pure function of the data, never from pixels.
3. The chart is drawn with a fixed axes rectangle, so the data-to-pixel mapping is known exactly.
4. A separate reader recovers the data from the PNG alone and re-runs the answer function. The task is kept only when the result matches the ground truth. This catches layout bugs (it found scatter markers that merged and legend swatches that confused the colour masks).
5. Tasks are fingerprinted and de-duplicated. The same seed gives the same question, answer and PNG bytes.
6. Solvers answer from the image. Scores are broken down by chart type, skill, difficulty, labels and truncated axes.

## Validation evidence (outputs/REPORT.md, 350 tasks)

- 350 of 350 tasks pass the pixel round trip. Of 213 pictures altered so the answer changes, 213 were rejected.
- Same seed twice: 70 of 70 identical question, answer and PNG bytes.
- 350 unique datasets, 220 unique questions, 20 of 21 templates used, near-duplicate rate 10.6%.
- The benchmark separates solvers and difficulty levels: simulated strong, mid and weak readers score 94.3, 78.0, 63.7 percent overall, and the mid reader drops from 97.5 (easy) to 67.0 (hard).

## Limits

The three `sim-` solvers are a noise model of imperfect reading, not real models. Charts are program-drawn, so cleaner than scans or photos. Real VLM results need an API key.

## Live app and web source

- Live: https://kestrel-vtf.pages.dev/ (runs entirely in the browser, free hosting)
- Web app source: `web/` (React + esbuild). Build with `cd web && npm install && sh build.sh telemetry`; output is `web/dist-telemetry/index.html`, one self-contained file.
- Browser edition (v3.5): nine tabs - Studio (solve live, streaks, timing, shareable task links, all-time stats, 60-second sprint mode, duels against simulated solver profiles, training mode that targets your weakest skill from your answer history), Factory (build a custom task from your own numbers with read-back verification; re-verify any exported JSONL row independently; batch-generate verified datasets; export JSONL, CSV, PNG zip, an eval pack zip, or a one-file Python runner that scores any OpenAI-compatible vision endpoint against a pack), Benchmark (score solver profiles in-browser; import one or two real models' results.json files to rank or compare them next to the profiles; export CSV or a Markdown report), Lab (a live ablation study: the same verified tasks re-drawn with labels removed, axis truncated or gridlines removed, scored per condition to show what presentation alone does to reader accuracy), Samples (filter by chart type, difficulty and seed), Code (solve a verified task by writing JavaScript in an in-browser editor, run in an isolated worker), Quiz (themed timed runs with scoring, a result card and shareable challenge links), Stats (in-browser answer history: accuracy by chart, difficulty and skill, duel record, CSV export), About. Difficulty has four tiers: Easy, Medium, Hard and Expert.
- Python package: the module is named `vtf` (kept for import stability). Run `python -m vtf.cli --help`.
- The simulated solvers (sim-*) are noise models, not real AI models.

## Real-world data (browser app)

Studio and Factory can draw tasks from real public data instead of the synthetic generator.

- Source: World Bank, World Development Indicators, https://data.worldbank.org, licensed CC BY 4.0.
- Indicators: SP.POP.TOTL (population), SP.DYN.LE00.IN (life expectancy at birth), EG.FEC.RNEW.ZS (renewable energy share of final energy use), IT.NET.USER.ZS (individuals using the Internet), NY.GDP.PCAP.CD (GDP per capita, current US$).
- Countries: India, China, USA, Brazil, Japan, Germany, Nigeria, Indonesia, Kenya. Years: up to the 12 most recent with a value for all nine (2010 to 2022; 2010 to 2021 for renewables).
- Fetched from api.worldbank.org on 2026-12-05 (database last updated 2026-11-11), bundled in `web/src/realdata.ts` so the app runs offline. Values are the published figures, only rescaled (millions, US$ thousands) and rounded. Nothing is estimated or invented.
- Bar, horizontal bar, grouped bar, line and pie draw from it; scatter and stacked bar stay synthetic (no meaningful real equivalent). Every real task is drawn and read back like any other: 1,000 real tasks across those five chart types verified 1,000 of 1,000 in testing.
- Exported JSONL rows from real tasks carry a `source` field. The Python package does not include the real datasets.

## Expert tier

Difficulty 4 (Expert) adds multi-step and ratio questions, cross-series comparisons, percentage change and estimates without labels. All 3300 Expert tasks in the bulk check (synthetic and real) round-trip through the drawing.

## Code section

The Code tab gives a verified chart task and an in-browser JavaScript editor. Your code receives `data` (categories, series, points) and returns the answer. It runs in a Web Worker with network objects removed and a 2 second limit, and is checked against the verified ground truth. Three progressive hints, a reveal option and a solved counter are included. No backend.

## Quiz mode

The Quiz tab runs a themed set of 5, 10 or 15 questions (All charts, Bars, Lines, Pie, Scatter, Real world). 30 seconds per question, speed and streak bonuses, difficulty ramp from easy to expert, a result card with grade and per-skill breakdown, and a share link that reproduces the exact same questions. 10800 generated quiz questions across all themes and lengths were verified against the drawing.

## Three more chart forms

Lollipop, area and donut join the original seven (Studio, Factory, Samples, Code, Quiz). Each is drawn from its own shapes and read back by the same verified inversion as its base form (lollipop like bar, area like line, donut like pie), so the draw-and-read-back check holds: 6000 of 6000 generated tasks across synthetic and real data and all four difficulties round-trip. Benchmark and Lab stay on the original seven so their published figures are unchanged.

## Verifier read-back overlay

After answering a task in Studio, "See what the verifier read" overlays amber marks on the chart: the values the verifier rebuilt from the drawn pixels alone (bar tops, line points, pie shares, scatter points), with the data error. It makes the draw-and-read-back check visible in the first minute of use.

## Welcome tour, command palette, shortcuts
- First visit shows a short welcome tour (skipped when opening a shared link; replay from the palette).
- Ctrl/Cmd+K opens a command palette: jump to any tab, replay the tour, show shortcuts, copy the link.
- Press ? for the keyboard shortcuts dialog. None of these touch the generator, verifier or read-back.

## Chart PNG download, daily challenge, random task
- Studio: "Download chart PNG" saves the current task's chart (canonical render, no answer shown).
- Palette: "Daily challenge" opens a task seeded from today's date (same for everyone, shareable link). "Random Studio task" jumps to a fresh one.

## Verification explainer, reduced-motion toggle, share metadata
- Palette: "How answers are verified" opens a five-step explainer of generate, draw, read back, compare, replay.
- Palette: "Toggle reduced motion" turns all animation off and remembers the choice (the OS reduced-motion setting is always honored too).
- Page now carries Open Graph and theme-color metadata for link previews.

## Polish batch: quick starts, streak toasts, report export, accessibility
- Palette quick starts: "Studio: <chart> task" for every chart type, plus a real World Bank data task.
- Studio: "Copy result" shares a one-line result with a link that replays the same task (no answer included).
- Streak toasts at 3, 5, 10 and 20 correct in a row.
- Stats: "Export report (Markdown)" with accuracy by chart, skill and difficulty.
- The page title follows the active tab. A "Skip to content" link appears on first Tab.

## Sprint personal best, data CSV, print styles
- Sprint: the result banner shows your personal best (kept in this browser) and a "Copy score" button.
- Studio: "Download data (CSV)" next to the underlying data table.
- Print stylesheet: Stats, About and the rest print on white with the background effects removed.

## Go-to hotkeys
- Press G then S, F, B, L, C, Q, D, T or A to jump to Studio, Factory, Benchmark, Lab, Code, Quiz, Samples, Stats or About. Listed in the "?" dialog.

## 3D charts (new tab: 3D)
Three 3D forms: 3D bar, 3D pie and 3D surface. Drag to rotate, or use the yaw and pitch sliders or Auto-rotate.

How 3D is verified, exactly: the view is an orthographic projection with a printed yaw, pitch and scale. The reader never sees the data. It measures only projected shapes.
- Bars and surface points: the vertical screen distance from the floor point to the top point. It divides by the known scale and by cos(pitch) (the vertical foreshortening) and maps that to the axis range.
- Pies: the screen position of each slice boundary on the rim. It undoes the known tilt (the ellipse squash) and the known start angle, then converts angles to shares.
- The answer is then recomputed from what was read and compared with the ground truth.
- "Verify 144 angles" sweeps 36 yaws at 4 pitches and checks every view. After answering, "See what the verifier read" overlays the measured values in amber.
- Bulk check (tests/bulk3d.ts): 16,800 of 16,800 drawings verified (3 forms x 800 seeds x 7 views), max recovery error 6e-13.

## Chart builder (new tab: Builder)
Generate your own charts from your own data. Paste or type a table (first row is the header; column one holds names, the other columns hold numbers; commas, semicolons and tabs all work, so a spreadsheet paste works). Pick any of 13 forms: bar, horizontal bar, grouped, stacked, line, area, lollipop, pie, donut, scatter, 3D bar, 3D pie, 3D surface.
- Every chart goes through the same verifier as generated tasks: it is drawn, read back from the drawn shapes, and the answer to a question about it is recomputed. The banner shows Verified with the data error, or Rejected.
- Pick which question to verify from the list of questions that fit your data. Load one of five example datasets to start.
- Export a PNG or an SVG. "Copy link to this chart" encodes the whole chart in the URL, so a shared link rebuilds it exactly (no server). Practice in Studio turns a 2D chart into a Studio task.
- Scatter data is rescaled to 0-100 on both axes (stated on the axis labels) because the scatter axes are fixed.
- Bulk check (tests/builder-bulk.ts): 3,900 random datasets across all 13 forms gave 11,713 questions, 0 rejected, and link encoding round-trips exactly.

## Arena

Rated play (Elo, difficulty adapts), calibration (confidence before answering, Brier score), reproducible 10-task exams with a report card, certificate PNG and `#exam=code` links, and a mistake-review box. Every task is a verified chart. Simulated solvers (sim-strong, sim-mid, sim-weak) are clearly labelled and rank in the expected order. Bulk test: `tests/arena-bulk.ts`, 300/300 exams reproducible and verified.

## Proof

Every task can issue a verification certificate: a SHA-256 hash over the task id, template, answer, the answer recovered from the drawn chart, and the read error. The checker rebuilds the task from its seed and re-runs the read-back, so a certificate passes only if the hash, the seed, the answer and the read-back all agree. A worked solution lists the values read from the drawing and the recovered answer. Bulk test `tests/proof-bulk.ts`: 600 certificates all valid, 1800 tampered copies (answer, seed, verified flag) all rejected.

## Insights

A skill radar, accuracy by chart, weakest skill and chart ranked by the Wilson lower bound (so 1 of 1 does not outrank 18 of 20), a speed and accuracy read (median time on hits and misses), and a rolling accuracy trend. Studio and Arena answers both feed it. Everything stays in the browser. With fewer than 5 answers it offers a clearly labelled sample preview. Tests in `tests/insights-bulk.ts` (400 random histories plus exact radar polygon areas).

## Audit

Generates 200 to 2000 tasks and audits them the way a benchmark reviewer would: every task re-verified by read-back, exact and near duplicates (same chart, template, wording and answer), template mix entropy, and a blind-guess baseline per yes/no or choice template, flagged only when the lower Wilson bound of the majority share is above 60%. One click removes near duplicates; JSONL and an audit report download.

The first audit run found a real skew: the pie "more than half" and bar "more than twice" yes/no templates answered the same way 86% and 85% of the time, so a blind guess scored well. Both generators now pick the target answer first, and the pie question varies its threshold (a quarter, a third, half, 60%). After the fix the worst blind-guess share over 1500 tasks is 58% and every task still verifies (1500/1500).

## Leaderboard

Runs the simulated solvers on an identical task set (paired comparison) and reports each score with a seeded 95% bootstrap interval, the paired difference with its interval, and an exact two-sided McNemar test. A run card (JSON) records the task-set hash, the scores and a SHA-256 over them; the same seed and size always produce the same card. Run history stays in the browser. Tests in `tests/runs-bulk.ts`: McNemar against exact binomial values, bootstrap coverage 95% on 400 synthetic samples, strong > mid > weak with p<0.001, reproducible cards.

## Offline and install (PWA)

Kestrel ships a web manifest, icons and a service worker. After the first load over https the whole app works offline (pages are fetched network-first so a new deploy shows on the next online load; assets and fonts are cached). A header chip shows "Works offline" or "Offline", and an Install button appears when the browser offers it. Everything runs in the browser, so tasks, certificates, exams and audits all work with no connection. Test `tests/pwa-offline.js` loads the app, waits for the worker, goes offline, reloads and opens the Arena tab. The single-file `index.html` in the Drive pack still opens straight from disk (no worker there).

## Failure Atlas

Turns benchmark runs into a failure map. Pick any two dimensions (chart, skill, difficulty) and the Atlas draws an accuracy heatmap, ranks the weakest cells by their Wilson lower bound (so a small sample never outranks a real weakness), and shows the exact n and floor when you click a cell. Three clearly labelled simulated solvers are built in, and you can import a real runner's `results.json` (`{summary:{model}, results:[{id, ok, chart, difficulty, skill, ...}]}`); anything that does not match that shape is rejected with a readable error. The import persists in the browser and exports as CSV for a report. Tests in `tests/atlas-bulk.ts` (engine, Wilson ranking, CSV, parser accept/reject) and `tests/atlas-ui.js` (full browser pass: 51 cells, detail line, weak list, bad and good imports, persistence).

## Course

A guided curriculum over the chart-reading skills: seven skills at Easy, Medium and Hard, then four Expert lessons (25 lessons, 6 verified tasks each, 4 right to pass). A level opens once 5 lessons at the level below are passed, and a failed retry never erases a pass. Finishing all 25 lessons issues a SHA-256 mastery certificate that lists every task seed and chart. The checker rebuilds each task from its seed, confirms its id, and re-verifies it by read-back, so a certificate cannot claim tasks that were not real or verified. Chart choice is a pure function of the seed, which is what makes the rebuild exact. Progress stays in the browser and every answer also feeds Insights. Hotkey g+K. Tests: `tests/course-bulk.ts` (750 lesson tasks verified, deterministic, 8 of 8 tampered certificates rejected, junk rejected) and `tests/course-ui.js` (browser: locks, lesson play, retry, unlock rule, certificate issue, check, tamper).

## Real-model run

`outputs/real-run/` holds a run of `gemini-flash-lite-latest` on 175 verified tasks: 93.7% overall (98.2% easy, 94.8% medium, 88.3% hard). It was weakest at counting marks on scatter plots (off by one on every miss), at legend mapping on stacked bars; three of the 11 misses are format misses where the right answer is in prose (95.4% if counted). It was perfect on labelled-value reads, arithmetic, pie and correlation. Findings with caveats are in `outputs/real-run/FINDINGS.md`. `outputs/gemini-eval-runner.py` reproduces it (standard library only), and `results.json` imports into the Atlas tab.
