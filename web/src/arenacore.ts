// Kestrel Arena engines: rated play (Elo), calibration scoring, reproducible exams, mistake review.
// Pure functions, so they are bulk-tested outside the UI.
import { CHARTS, makeTask, simulate, isCorrect, rng, PROFILES, type ChartType, type Task } from './gen';

// Expert tasks exist only for some chart forms; fall back one level when a form has none.
export function safeTask(seed: number, chart: ChartType, diff: 1 | 2 | 3 | 4): Task {
    for (let d = diff; d >= 1; d--) { try { return makeTask(seed, chart, d as any); } catch { /* try an easier level */ } }
    return makeTask(seed, 'bar', 1);
}

// ---------------------------------------------------------------- rated play
export const BASE_D: Record<number, number> = { 1: 900, 2: 1100, 3: 1300, 4: 1500 };
export const expected = (r: number, d: number) => 1 / (1 + 10 ** ((d - r) / 400));
export const eloUpdate = (r: number, d: number, ok: boolean, k = 24) => r + k * ((ok ? 1 : 0) - expected(r, d));
export const pickDiff = (r: number): 1 | 2 | 3 | 4 => (r < 1000 ? 1 : r < 1200 ? 2 : r < 1400 ? 3 : 4);
export const tierName = (r: number) => (r < 900 ? 'Rookie' : r < 1100 ? 'Reader' : r < 1300 ? 'Analyst' : r < 1500 ? 'Expert' : 'Master');

// ---------------------------------------------------------------- calibration
export const CONFS = [50, 70, 90, 99];
export type Conf = { conf: number; ok: boolean };
export function calibration(items: Conf[]) {
    const n = items.length;
    const brier = n ? items.reduce((a, x) => a + (x.conf / 100 - +x.ok) ** 2, 0) / n : 0;
    const bins = CONFS.map((c) => { const xs = items.filter((x) => x.conf === c); return { conf: c, n: xs.length, acc: xs.length ? (100 * xs.filter((x) => x.ok).length) / xs.length : null }; });
    const meanConf = n ? items.reduce((a, x) => a + x.conf, 0) / n : 0, acc = n ? (100 * items.filter((x) => x.ok).length) / n : 0;
    return { n, brier, bins, meanConf, acc, gap: meanConf - acc };
}
export const calibrationVerdict = (gap: number, n: number) => (n < 8 ? 'Answer at least 8 to see your calibration.' : gap > 8 ? `Overconfident by ${gap.toFixed(0)} points.` : gap < -8 ? `Underconfident by ${(-gap).toFixed(0)} points.` : 'Well calibrated.');

// ---------------------------------------------------------------- exams
export const EXAM_SIZE = 10;
const EXAM_DIFFS: (1 | 2 | 3 | 4)[] = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4];
export function examTasks(code: number): Task[] {
    const r = rng(code * 31 + 5);
    const charts = r.shuffle(CHARTS).slice(0, EXAM_SIZE);
    const out: Task[] = [];
    for (let i = 0; i < EXAM_SIZE; i++) out.push(safeTask(code * 100 + i, charts[i % charts.length] as ChartType, EXAM_DIFFS[i]));
    return out;
}
export const examCode = () => 100000 + Math.floor(Math.random() * 900000);
export const gradeFor = (score: number, n = EXAM_SIZE) => { const p = score / n; return p >= 0.9 ? 'A' : p >= 0.75 ? 'B' : p >= 0.55 ? 'C' : 'D'; };
// What the simulated solver profiles score on the same exam (simulated, not real models).
export function simScores(code: number, runs = 25): Record<string, number> {
    const tasks = examTasks(code), res: Record<string, number> = {};
    for (const p of PROFILES) { let tot = 0; for (let k = 0; k < runs; k++) { const r = rng(code + k * 977); tot += tasks.filter((t) => isCorrect(t, simulate(t, p, r))).length; } res[p.name] = tot / runs; }
    return res;
}

// ---------------------------------------------------------------- mistake review (box system)
export type RItem = { seed: number; chart: ChartType; diff: number; real: boolean; box: number; due: number };
const GAPS = [2, 4, 9, 20];
export const rkey = (x: { seed: number; chart: string; diff: number; real: boolean }) => `${x.seed}/${x.chart}/${x.diff}${x.real ? '/r' : ''}`;
export function addMistake(items: RItem[], m: { seed: number; chart: ChartType; diff: number; real: boolean }, tick: number): RItem[] {
    if (m.seed < 0) return items;
    const k = rkey(m), ex = items.find((x) => rkey(x) === k);
    if (ex) return items.map((x) => (x === ex ? { ...x, box: 0, due: tick + GAPS[0] } : x));
    return [...items, { ...m, box: 0, due: tick + GAPS[0] }];
}
export const nextDue = (items: RItem[], tick: number): RItem | null => items.filter((x) => x.due <= tick).sort((a, b) => a.due - b.due)[0] ?? null;
export function reviewAnswer(items: RItem[], it: RItem, ok: boolean, tick: number): RItem[] {
    const k = rkey(it);
    if (!ok) return items.map((x) => (rkey(x) === k ? { ...x, box: 0, due: tick + GAPS[0] } : x));
    if (it.box + 1 >= GAPS.length) return items.filter((x) => rkey(x) !== k);
    return items.map((x) => (rkey(x) === k ? { ...x, box: it.box + 1, due: tick + GAPS[it.box + 1] } : x));
}
