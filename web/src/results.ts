// Numbers from outputs/results.json (Python run, 350 tasks).
export const PY = {
 "n": 350,
 "gen": {
  "attempted": 350,
  "rejected_verify": 0,
  "rejected_duplicate": 0
 },
 "div": {
  "n": 350,
  "unique_task_ids": 350,
  "unique_questions": 220,
  "unique_datasets": 350,
  "chart_types": {
   "bar": 50,
   "hbar": 50,
   "grouped_bar": 50,
   "stacked_bar": 50,
   "line": 50,
   "pie": 50,
   "scatter": 50
  },
  "templates_used": 20,
  "templates_available": 21,
  "chart_template_combos": 34,
  "chart_entropy_bits": 2.807,
  "template_entropy_bits": 3.97,
  "answer_type_mix": {
   "number": 115,
   "boolean": 54,
   "choice": 30,
   "category": 108,
   "count": 43
  },
  "skill_mix": {
   "arithmetic": 56,
   "comparison": 31,
   "reading": 72,
   "trend": 45,
   "extreme": 35,
   "counting": 43,
   "legend_mapping": 60,
   "ranking": 8
  },
  "difficulty_mix": {
   "1": 119,
   "2": 119,
   "3": 112
  },
  "majority_answer_rate_boolean": 0.574
 },
 "dup": 0.1057,
 "rep": {
  "n": 70,
  "identical_question_answer": 70,
  "identical_png_bytes": 70
 },
 "mut": {
  "answer_changing_mutations": 213,
  "caught_by_verifier": 213,
  "detection_rate": 1.0
 },
 "overall": {
  "classical-cv (reads pixels)": 1.0,
  "sim-strong (sigma 3%)": 0.9428571428571428,
  "sim-mid (sigma 7%)": 0.78,
  "sim-weak (sigma 14%)": 0.6371428571428571,
  "random-prior": 0.24285714285714285
 },
 "bydiff": {
  "classical-cv (reads pixels)": [
   1.0,
   1.0,
   1.0
  ],
  "sim-strong (sigma 3%)": [
   0.9747899159663865,
   0.9495798319327731,
   0.9017857142857143
  ],
  "sim-mid (sigma 7%)": [
   0.9747899159663865,
   0.6890756302521008,
   0.6696428571428571
  ],
  "sim-weak (sigma 14%)": [
   0.8991596638655462,
   0.5210084033613446,
   0.48214285714285715
  ],
  "random-prior": [
   0.2184873949579832,
   0.2857142857142857,
   0.22321428571428573
  ]
 },
 "byskill": {
  "arithmetic": 0.7857142857142857,
  "comparison": 0.9354838709677419,
  "counting": 0.7906976744186046,
  "extreme": 0.8285714285714286,
  "legend_mapping": 0.75,
  "ranking": 0.375,
  "reading": 0.6527777777777778,
  "trend": 0.9333333333333333
 }
} as const;
