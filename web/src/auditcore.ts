import { draw, makeTask, verify, type ChartType, type Task } from './gen';
import { safeTask } from './arenacore';
import { wilson } from './insightscore';

export type Counts = Record<string, number>;
export type Audit = {
    n: number; verified: number; unique: number; dupExact: number; dupNear: number;
    byChart: Counts; byDiff: Counts; byTemplate: Counts; bySkill: Counts; byType: Counts;
    guess: { template: string; atype: string; n: number; majority: string; share: number }[];
    worstGuess: number; entropy: number; flags: string[]; pass: boolean;
};
const inc = (m: Counts, k: string) => { m[k] = (m[k] || 0) + 1; };
export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
// Near duplicate: same chart, template, wording and answer. Different data, but a model that memorised the pair gets credit.
export const nearKey = (t: Task) => [t.chart, t.template, norm(t.question), String(t.answer)].join('|');

export function makeBatch(n: number, start: number, charts: ChartType[], diffs: (1 | 2 | 3 | 4)[]): Task[] {
    const out: Task[] = [];
    for (let i = 0; i < n; i++) out.push(safeTask(start + i * 3 + 1, charts[i % charts.length], diffs[(i >> 1) % diffs.length]));
    return out;
}
export function verifyRate(ts: Task[]) { let ok = 0; for (const t of ts) if (verify(t, draw(t)).ok) ok++; return ok; }

export function audit(ts: Task[], verified: number): Audit {
    const a: Audit = { n: ts.length, verified, unique: 0, dupExact: 0, dupNear: 0, byChart: {}, byDiff: {}, byTemplate: {}, bySkill: {}, byType: {}, guess: [], worstGuess: 0, entropy: 0, flags: [], pass: false };
    const ids = new Set<string>(), near = new Set<string>(), lab: Record<string, Counts> = {}, meta: Record<string, string> = {};
    for (const t of ts) {
        if (ids.has(t.id)) a.dupExact++; else ids.add(t.id);
        const nk = nearKey(t); if (near.has(nk)) a.dupNear++; else near.add(nk);
        inc(a.byChart, t.chart); inc(a.byDiff, String(t.diff)); inc(a.byTemplate, t.template); inc(a.bySkill, t.skill); inc(a.byType, t.atype);
        if (t.atype !== 'number' && t.atype !== 'count') { (lab[t.template] ||= {}); inc(lab[t.template], String(t.answer)); meta[t.template] = t.atype; }
    }
    a.unique = ids.size;
    for (const [tp, c] of Object.entries(lab)) {
        const n = Object.values(c).reduce((x, y) => x + y, 0), [maj, mc] = Object.entries(c).sort((x, y) => y[1] - x[1])[0];
        a.guess.push({ template: tp, atype: meta[tp], n, majority: maj, share: mc / n });
    }
    a.guess.sort((x, y) => y.share - x.share);
    // Only templates with a small answer space and enough samples can be gamed by guessing.
    const small = a.guess.filter((g) => g.n >= 20 && (g.atype === 'boolean' || g.atype === 'choice'));
    a.worstGuess = small.length ? small[0].share : 0;
    // Small samples wobble, so flag only when even the lower confidence bound is above 60%.
    const skewed = small.filter((g) => wilson(Math.round(g.share * g.n), g.n) > 0.6);
    const tot = Object.values(a.byTemplate), N = tot.reduce((x, y) => x + y, 0) || 1;
    a.entropy = -tot.reduce((s, c) => s + (c / N) * Math.log2(c / N), 0);
    if (a.verified < a.n) a.flags.push(`${a.n - a.verified} task(s) fail read-back verification`);
    if (a.dupExact > 0) a.flags.push(`${a.dupExact} exact duplicate task(s)`);
    if (a.n && a.dupNear / a.n > 0.2) a.flags.push(`${Math.round((100 * a.dupNear) / a.n)}% near duplicates (same wording and answer)`);
    for (const g of skewed) a.flags.push(`Guessing "${g.majority}" on ${g.template} scores ${Math.round(g.share * 100)}% over ${g.n} tasks`);
    a.pass = a.n > 0 && a.verified === a.n && a.dupExact === 0 && skewed.length === 0;
    return a;
}
// Remove exact and near duplicates, keeping first occurrence.
export function dedupe(ts: Task[], near = true): Task[] {
    const seen = new Set<string>(); const out: Task[] = [];
    for (const t of ts) { const k = near ? nearKey(t) : t.id; if (seen.has(k)) continue; seen.add(k); out.push(t); }
    return out;
}
export const toJsonl = (ts: Task[]) => ts.map((t) => JSON.stringify({ id: t.id, seed: t.seed, chart: t.chart, difficulty: t.diff, skill: t.skill, question: t.question, answer: t.answer, type: t.atype })).join('\n');
export { makeTask };
