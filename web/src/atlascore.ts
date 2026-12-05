import { CHARTS_ALL, PROFILES, rng, simulate, type ChartType } from './gen';
import { safeTask } from './arenacore';
import { wilson } from './insightscore';

export type Rec = { id: string; chart: string; difficulty: number; skill: string; ok: boolean };
export type Cell = { row: string; col: string; n: number; ok: number; acc: number; low: number };
export type Dim = 'chart' | 'difficulty' | 'skill';

export function simRecords(profile: string, n: number, start: number): Rec[] {
    const p = PROFILES.find((x) => x.name === profile)!, r = rng(start * 17 + profile.length * 3 + 1), out: Rec[] = [];
    for (let i = 0; i < n; i++) {
        const t = safeTask(start + i * 5 + 2, CHARTS_ALL[i % CHARTS_ALL.length] as ChartType, ([1, 2, 3, 4] as const)[(i >> 1) % 4]);
        const pr = simulate(t, p, r);
        const ok = t.atype === 'number' ? Math.abs(Number(pr) - Number(t.answer)) <= t.tol : t.atype === 'count' ? Math.round(Number(pr)) === Number(t.answer) : t.atype === 'boolean' ? !!pr === !!t.answer : String(pr).trim().toLowerCase() === String(t.answer).trim().toLowerCase();
        out.push({ id: t.id, chart: t.chart, difficulty: t.diff, skill: t.skill, ok });
    }
    return out;
}
export function cells(rs: Rec[], row: Dim, col: Dim): Cell[] {
    const m = new Map<string, { n: number; ok: number }>();
    for (const r of rs) { const k = `${r[row]}\u0001${r[col]}`; const c = m.get(k) || { n: 0, ok: 0 }; c.n++; c.ok += r.ok ? 1 : 0; m.set(k, c); }
    return [...m.entries()].map(([k, c]) => { const [a, b] = k.split('\u0001'); return { row: a, col: b, n: c.n, ok: c.ok, acc: c.ok / c.n, low: wilson(c.ok, c.n) }; });
}
// Weakest cells by Wilson lower bound, ignoring cells with too few tasks to say anything.
export const weakCells = (cs: Cell[], minN = 5, k = 5) => cs.filter((c) => c.n >= minN).sort((a, b) => a.low - b.low).slice(0, k);
export const toCsv = (cs: Cell[]) => ['row,col,n,correct,accuracy', ...cs.map((c) => [c.row, c.col, c.n, c.ok, c.acc.toFixed(4)].join(','))].join('\n');

// Accepts the file the runner writes (summary + results) or a bare results array. Rejects anything else.
export function parseRun(raw: unknown): { model: string; recs: Rec[] } | null {
    const j = raw as any;
    const arr = Array.isArray(j) ? j : Array.isArray(j?.results) ? j.results : null;
    if (!arr || !arr.length) return null;
    const recs: Rec[] = [];
    for (const x of arr) {
        if (!x || typeof x.ok !== 'boolean' || typeof x.chart !== 'string' || typeof x.skill !== 'string' || !Number.isFinite(Number(x.difficulty))) return null;
        recs.push({ id: String(x.id ?? recs.length), chart: x.chart, difficulty: Number(x.difficulty), skill: x.skill, ok: x.ok });
    }
    return { model: String(j?.summary?.model ?? 'imported model'), recs };
}
// Colour from accuracy: red (0) to amber (0.5) to green (1), kept dark enough for light text.
export function heat(acc: number) {
    const a = Math.max(0, Math.min(1, acc));
    const [r, g, b] = a < 0.5 ? [150 + (255 - 150) * (a / 0.5), 40 + (150 - 40) * (a / 0.5), 40] : [255 - (255 - 40) * ((a - 0.5) / 0.5), 150 + (170 - 150) * ((a - 0.5) / 0.5), 40 + (80 - 40) * ((a - 0.5) / 0.5)];
    return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}
