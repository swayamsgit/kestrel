# Validation report

Tasks: **350** verified, unique tasks (attempted 350, rejected by pixel check 0, duplicates 0).

## Reliable

- Every shipped task passed the pixel round trip: a classical CV reader recovered the data from the PNG alone and re-derived the ground-truth answer (350/350).
- Negative control: of 213 pictures deliberately altered so the answer changes, the verifier rejected 213 (100.0%).

## Repeatable

- Same seed twice, 70 tasks: identical question and answer in 70, byte-identical PNG in 70.

## Varied

- 350 unique datasets, 220 unique question strings, 20/21 question templates, 34 chart-by-template combinations.
- Chart-type entropy 2.807 bits (max 2.807), template entropy 3.97 bits. Near-duplicate rate 10.6%. True/False answers split 57.4% majority.

## Benchmark (does the factory tell solvers apart?)

Solvers: a classical CV reader, three *simulated* perception profiles (stand-ins, not real models), and a random prior. Real VLMs plug in through `OpenAICompatSolver`; none was run here.

| solver | overall | easy | medium | hard |
|---|---|---|---|---|
| classical-cv (reads pixels) | 100.0% | 100.0% | 100.0% | 100.0% |
| sim-strong (sigma 3%) | 94.3% | 97.5% | 95.0% | 90.2% |
| sim-mid (sigma 7%) | 78.0% | 97.5% | 68.9% | 67.0% |
| sim-weak (sigma 14%) | 63.7% | 89.9% | 52.1% | 48.2% |
| random-prior | 24.3% | 21.8% | 28.6% | 22.3% |

### Where the simulated mid profile fails most (by skill)

- ranking: 37.5% (n=8)
- reading: 65.3% (n=72)
- legend_mapping: 75.0% (n=60)
- arithmetic: 78.6% (n=56)
- counting: 79.1% (n=43)
- extreme: 82.9% (n=35)
- trend: 93.3% (n=45)
- comparison: 93.5% (n=31)

Runtime 60.2 s on one CPU core.

## Browser edition (v3.4, kestrel-vtf.pages.dev)

The same generator, verifier and benchmark run in the browser app: Studio (live solving, shareable task links, all-time stats, 60-second sprint, duels against simulated solver profiles with a persistent win-loss record, and a training mode that targets the solver's weakest skill from their answer history), Factory (a custom-task builder that verifies user-entered data through the same read-back check; an independent re-verifier that redraws any exported JSONL row and confirms or rejects its stated answer; batch generation; JSONL with full params for re-verification, CSV, PNG zip, an eval pack zip of images plus eval.jsonl with ready-made prompts/answers/tolerances, and a one-file Python runner that scores any OpenAI-compatible vision endpoint against a pack), Benchmark (in-browser runs exportable as CSV or a Markdown report; import one or two runner results.json files to rank or compare real models next to the simulated profiles), Lab (a live ablation study: identical verified tasks re-drawn under controlled presentation changes - labels off, axis truncated, gridlines off - with per-condition solver accuracy, e.g. removing data labels costs the mid reader about 20pp while gridlines barely matter), Samples (chart/difficulty/seed filters), Code (solve a verified task by writing JavaScript in an isolated in-browser worker, checked against the ground truth), Quiz (themed timed runs, scoring, result card, shareable challenge links), and Stats (in-browser answer history with accuracy breakdowns, duel record and CSV export). After answering, a read-back overlay shows the values the verifier rebuilt from pixels. Difficulty has four tiers including Expert (multi-step, ratio and cross-series questions). Lollipop, area and donut charts join the original seven, and a Real data mode uses World Bank WDI figures (CC BY 4.0) with the source shown. In-browser checks: 1400 of 1400 original-set tasks (1000 real-data), 3300 of 3300 Expert tasks, 6000 of 6000 new-chart-form tasks and 10800 of 10800 quiz questions passed the drawing check.
- Welcome tour, Ctrl/Cmd+K command palette, shortcuts dialog (UI only; verifier unchanged).
- Studio chart PNG download; daily challenge and random task via palette (UI only; verifier unchanged).
- Verification explainer dialog; reduced-motion toggle (persisted); Open Graph/theme-color metadata (UI only; verifier unchanged).
- Palette quick starts per chart type and real-data task; Copy result; streak toasts; Stats Markdown report; per-tab page title; skip link (UI only; verifier unchanged).
- Sprint personal best and Copy score; Studio data CSV download; print stylesheet (UI only; verifier unchanged).
- G-then-letter go-to hotkeys for all nine tabs (UI only; verifier unchanged). Second set of 10 complete.
- 3D charts: 3D bar, 3D pie, 3D surface in a new 3D tab; rotatable; verified by inverting a known orthographic projection; 16800/16800 bulk and a 144-angle sweep in the UI.
- Chart builder: paste your own data into any of 13 forms (including 3D), verified by read-back, with PNG/SVG export and share-by-URL; 11713 random questions verified, 0 rejected.

## Big update 3: Arena
Rated Elo play, calibration scoring, reproducible exams with certificate, and mistake review. Engines tested in tests/arena-bulk.ts (0 failures, 300/300 reproducible exams, sim solver ordering holds). UI tested end to end in a browser with no console errors.

## Big update 4: Proof
Verification certificates (SHA-256), a certificate checker that rebuilds the task from its seed, and worked solutions. 600/600 certificates valid, 1800/1800 tampered certificates rejected. Browser-tested with no console errors.

## Big update 5: Insights
Skill radar, chart accuracy, Wilson-ranked weakest skill, speed-accuracy read and rolling trend. Arena answers now also feed the history. Engine tested on 400 random histories and exact radar areas.

## Big update 6: Audit
Dataset audit tab: read-back re-verification, duplicate detection, template entropy, blind-guess baseline, one-click dedupe, JSONL and report export. The audit found two yes/no templates with 85%+ answer skew; both generators were rebalanced (worst blind guess now 58%). All earlier bulk suites re-run clean (10800/10800 verified, 16800/16800 3D, 600 certificates).

## Big update 7: Leaderboard
Paired solver comparison with bootstrap intervals, exact McNemar tests, hashed run cards and run history. Bootstrap coverage measured at 95%; McNemar matches exact binomial values; runs are reproducible.

## Big update 8: Offline and install
Manifest, icons, service worker and an install chip. Verified in a browser: worker registers, the app reloads while offline and the Arena tab still works. The nav was tightened to a single row at 1280px.

## Big update 9: Failure Atlas
Accuracy heatmap over any two of chart/skill/difficulty, Wilson-ranked weakest cells with per-cell detail, CSV export, and import of a real eval runner's results.json (shape-checked, persisted). Simulated profiles remain clearly labelled. Engine tests 0 failures; browser pass clean.

## Big update 10: Course
25-lesson guided curriculum with mastery thresholds, level unlocks and a hashed completion certificate that re-verifies every task from its seed. 750 lesson tasks verified and deterministic; 8/8 tampered certificates and all junk inputs rejected. Browser-tested end to end. All earlier regression suites re-run clean.

## Real-model findings
gemini-flash-lite-latest on 175 verified tasks (25 per chart form, difficulty 1 to 3): 164 of 175, 93.7%. By difficulty 98.2 / 94.8 / 88.3. Strong: labelled reads (34/34), arithmetic (9/9), pie (14/14), correlation (16/16). Weak: scatter mark counting (5/9, all off by one), stacked-bar legend mapping. Three of the 11 misses are format misses (right answer given in prose, 95.4% if counted). Single model, single run; small cells have wide intervals (Wilson floors in FINDINGS.md). Full write-up, pack, runner and results.json are in outputs/real-run/.

## Walkthrough video
https://youtu.be/HSMrzRF-N7E (about 2 minutes: Studio, Factory, Proof, Audit, Leaderboard, Failure Atlas with the real-model run, 3D, Course, Builder).
