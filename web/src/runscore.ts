import { PROFILES, makeTask, rng, simulate, type ChartType } from './gen';
import { safeTask } from './arenacore';
import { sha256 } from './proofcore';
import { CHARTS_ALL } from './gen';

export type Suite = { n: number; start: number; ids: string[]; hash: string; results: Record<string, number[]> };

// Same tasks for every solver, so comparisons are paired.
export async function runSuite(n: number, start: number, extra: Record<string, number[]> = {}): Promise<Suite> {
    const tasks = Array.from({ length: n }, (_, i) => safeTask(start + i * 5 + 2, CHARTS_ALL[i % CHARTS_ALL.length] as ChartType, ([1, 2, 3, 4] as const)[(i >> 1) % 4]));
    const results: Record<string, number[]> = {};
    for (const p of PROFILES) {
        const r = rng(start * 31 + p.name.length * 7 + 5);
        results[p.name] = tasks.map((t) => { const pr = simulate(t, p, r); const ok = t.atype === 'number' ? Math.abs(Number(pr) - Number(t.answer)) <= t.tol : t.atype === 'count' ? Math.round(Number(pr)) === Number(t.answer) : t.atype === 'boolean' ? !!pr === !!t.answer : String(pr).trim().toLowerCase() === String(t.answer).trim().toLowerCase(); return ok ? 1 : 0; });
    }
    for (const [k, v] of Object.entries(extra)) if (v.length === n) results[k] = v;
    const ids = tasks.map((t) => t.id);
    return { n, start, ids, hash: (await sha256(ids.join(','))).slice(0, 16), results };
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
// Percentile bootstrap, seeded so the same run always shows the same interval.
export function bootCI(bits: number[], B = 2000, seed = 17): [number, number, number] {
    const r = rng(seed), n = bits.length, ms: number[] = [];
    for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < n; i++) s += bits[Math.floor(r.next() * n)]; ms.push(s / n); }
    ms.sort((x, y) => x - y);
    return [mean(bits), ms[Math.floor(0.025 * B)], ms[Math.floor(0.975 * B) - 1]];
}
export function diffCI(a: number[], b: number[], B = 2000, seed = 29): [number, number, number] {
    const r = rng(seed), n = a.length, ms: number[] = [];
    for (let k = 0; k < B; k++) { let s = 0; for (let i = 0; i < n; i++) { const j = Math.floor(r.next() * n); s += a[j] - b[j]; } ms.push(s / n); }
    ms.sort((x, y) => x - y);
    return [mean(a) - mean(b), ms[Math.floor(0.025 * B)], ms[Math.floor(0.975 * B) - 1]];
}
// Exact two-sided McNemar test on discordant pairs.
export function mcnemar(a: number[], b: number[]) {
    let x = 0, y = 0;
    for (let i = 0; i < a.length; i++) { if (a[i] && !b[i]) x++; else if (!a[i] && b[i]) y++; }
    const n = x + y; if (!n) return { x, y, p: 1 };
    const k = Math.min(x, y); let lp = 0, c = 0; // sum_{i<=k} C(n,i) / 2^n computed in log space
    let t = -n * Math.LN2; const terms: number[] = [];
    for (let i = 0; i <= k; i++) { if (i > 0) t += Math.log((n - i + 1) / i); terms.push(t); }
    c = Math.max(...terms); lp = c + Math.log(terms.reduce((s, v) => s + Math.exp(v - c), 0));
    return { x, y, p: Math.min(1, 2 * Math.exp(lp)) };
}
export type Run = { id: string; ts: number; n: number; start: number; hash: string; scores: Record<string, number> };
export const runCard = async (s: Suite) => {
    const scores = Object.fromEntries(Object.entries(s.results).map(([k, v]) => [k, Math.round(mean(v) * 10000) / 100]));
    const body = { kestrel_run: 1, n: s.n, start_seed: s.start, task_set_sha256_16: s.hash, scores_pct: scores };
    return { ...body, card_sha256: await sha256(JSON.stringify(body)) };
};
export { makeTask };
