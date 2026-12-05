# Real-model run: gemini-flash-lite-latest on 175 verified Kestrel tasks

Pack: 175 tasks sampled from the 350-task verified dataset, stratified (25 per chart form, difficulty 1 to 3). Every task passed the pixel round-trip verifier before it was sent. Model: `gemini-flash-lite-latest` (Gemini API, temperature 0, image plus prompt, no tools). Runner: `outputs/gemini-eval-runner.py` (same pack format and results.json shape as `sample-eval-runner.py`; imports straight into the Atlas tab). Scoring mirrors the Kestrel verifier: exact for categories and yes/no, the task tolerance for numbers. 0 API errors.

## Result

Overall 164 of 175 (93.7%).

| Difficulty | Accuracy |
|---|---|
| 1 (easy) | 98.2% |
| 2 | 94.8% |
| 3 (hard) | 88.3% |

| Chart | Accuracy | | Skill | Accuracy |
|---|---|---|---|---|
| grouped bar | 100% | | arithmetic | 100% |
| horizontal bar | 100% | | comparison | 100% |
| pie | 100% | | reading | 100% |
| bar | 96% | | extreme | 94.1% |
| line | 88% | | legend mapping | 92.6% |
| stacked bar | 88% | | trend | 89.3% |
| scatter | 84% | | counting | 76.5% |
| | | | ranking | 75% |

Each chart row has 25 tasks, so one miss moves a chart by 4 points. Treat per-cell gaps as pointers, not as precise rates.

## Where it breaks

1. **Counting marks in a scatter plot** (`points_above`, 5 of 9). Every miss is off by one (12 vs 14, 11 vs 12, 15 vs 16, 7 vs 8). The model reads the right region and miscounts dense marks. This is the weakest cell with real support.
2. **Which consecutive pair has the biggest jump on a line chart** (`biggest_jump`, 0 of 3). Two of the three are format misses: the model reasoned in prose and ended with the correct pair (Jan-Feb, 2016-2017) instead of answering with just the pair, so the strict scorer marked them wrong. The third named the wrong pair (W7-W8 for W9-W10). Sample is 3 tasks.
3. **Legend mapping on stacked bars** (`argmax`, `series_peak`, `best_series` on stacked bars). The model named a series that was not the one with the largest segment or total (Alpha for Cedar, Mix E for Mix C). Stacked bars need the reader to compare segment lengths against a moving baseline.
4. **Third-highest category** (`kth`, 3 of 4). The one miss is a format miss like item 2: the model listed the ranking in prose and its third-highest category (Pear) was correct.

What did not break it: reading a labelled value (34 of 34), arithmetic on two readings (9 of 9), pie shares and the largest slice (14 of 14), correlation direction (16 of 16), yes/no comparisons (15 of 15).

## Caveats

- Single model, single run, temperature 0, 175 tasks. Intervals are wide for small cells. Wilson 95% floors for the weakest cells: `points_above` 27%, `kth` 30%, `biggest_jump` 0% (n=3).
- Difficulty 3 is the hardest level in this dataset. A flash-lite model finishing at 88% on it says the tasks are readable and the questions are fair, not that they are saturated: the misses cluster on counting and multi-step reading.
- Three of the 11 misses (two `biggest_jump`, one `kth`) contain the correct answer in prose after the model ignored "answer with just the option". The strict score above counts them wrong. A lenient reading gives 167 of 175 (95.4%); the 8 genuine wrong answers are scatter counts (4), stacked-bar legend mapping (3) and one wrong line pair.

## Reproduce

    unzip eval-pack-175.zip -d pack
    GEMINI_API_KEY=... python gemini-eval-runner.py --pack pack --model gemini-flash-lite-latest

Import `results.json` into the Atlas tab (g+M) to see the same numbers as a heatmap.
