import { draw, fmtAnswer, makeTask, verify, type ChartType, type Task } from './gen';

export type Cert = { v: 1; seed: number; chart: ChartType; diff: number; real: boolean; taskId: string; template: string; answer: string; recovered: string; readError: number; verified: boolean; hash: string };

export async function sha256(s: string): Promise<string> {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const body = (c: Omit<Cert, 'hash'>) => JSON.stringify([c.v, c.seed, c.chart, c.diff, c.real, c.taskId, c.template, c.answer, c.recovered, c.readError, c.verified]);

export async function certify(t: Task): Promise<Cert> {
    const v = verify(t, draw(t));
    const c = { v: 1 as const, seed: t.seed, chart: t.chart, diff: t.diff as number, real: !!t.src, taskId: t.id, template: t.template, answer: fmtAnswer(t, t.answer), recovered: fmtAnswer(t, v.recovered), readError: Math.round(v.err * 1e6) / 1e6, verified: v.ok };
    return { ...c, hash: await sha256(body(c)) };
}

export type Check = { name: string; ok: boolean; note: string };
// Re-derives everything from the seed. A certificate passes only if every check passes.
export async function checkCert(raw: unknown): Promise<{ ok: boolean; checks: Check[] }> {
    const checks: Check[] = [];
    const c = raw as Cert;
    const shape = !!c && c.v === 1 && Number.isFinite(c.seed) && typeof c.chart === 'string' && [1, 2, 3, 4].includes(c.diff) && typeof c.hash === 'string' && typeof c.answer === 'string';
    checks.push({ name: 'Format', ok: shape, note: shape ? 'Certificate v1' : 'Not a Kestrel v1 certificate' });
    if (!shape) return { ok: false, checks };
    const { hash, ...rest } = c;
    const h = await sha256(body(rest as Omit<Cert, 'hash'>));
    checks.push({ name: 'Hash', ok: h === hash, note: h === hash ? 'SHA-256 matches the fields' : 'Fields were changed after signing' });
    let t: Task | null = null;
    try { t = makeTask(c.seed, c.chart, c.diff as 1 | 2 | 3, c.real); } catch { /* handled below */ }
    if (!t || t.id !== c.taskId || t.diff !== c.diff) { checks.push({ name: 'Regenerate', ok: false, note: 'The seed does not rebuild this task' }); return { ok: false, checks }; }
    checks.push({ name: 'Regenerate', ok: true, note: `Task ${t.id} rebuilt from seed ${c.seed}` });
    const fresh = await certify(t);
    checks.push({ name: 'Answer', ok: fresh.answer === c.answer, note: fresh.answer === c.answer ? `Answer ${c.answer} matches` : 'Answer differs from the task' });
    checks.push({ name: 'Read-back', ok: fresh.verified && c.verified && fresh.recovered === c.recovered, note: fresh.verified ? 'Answer recovered from the drawn chart' : 'Chart read-back disagrees with the answer' });
    return { ok: checks.every((x) => x.ok), checks };
}

// Worked solution: what the reader sees on the drawn chart, then the answer.
export function solve(t: Task) {
    const dr = draw(t), v = verify(t, dr);
    const r = (x: number) => (Number.isFinite(x) ? (Math.round(x * 10) / 10).toString() : '?');
    const lines: string[] = [];
    if (t.chart === 'scatter') lines.push(`Counted ${v.rec.points.length} drawn points.`);
    else if (Object.keys(t.data.series).length) {
        for (const [s, vals] of Object.entries(v.rec.series)) lines.push(`${s}: ` + vals.map((x, i) => `${t.data.categories[i] ?? i + 1} = ${r(x)}`).join(', '));
    }
    return { skill: t.skill, read: lines, answer: fmtAnswer(t, t.answer), recovered: fmtAnswer(t, v.recovered), ok: v.ok };
}
