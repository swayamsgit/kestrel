// Kestrel Course engines: a guided curriculum over the chart-reading skills,
// mastery rules, and a hashed completion certificate. Pure functions, bulk-tested outside the UI.
import { CHARTS, draw, makeTask, verify, type Task } from './gen';
import { sha256, type Check } from './proofcore';

export type Lesson = { skill: string; diff: 1 | 2 | 3 | 4 };
export const CORE_SKILLS = ['reading', 'extreme', 'comparison', 'counting', 'arithmetic', 'legend_mapping', 'trend'];
export const EXPERT_SKILLS = ['ratio', 'multi_step', 'cross_series', 'trend'];
export const SKILL_LABEL: Record<string, string> = { reading: 'Reading values', extreme: 'Extremes', comparison: 'Comparison', counting: 'Counting', arithmetic: 'Arithmetic', legend_mapping: 'Legend mapping', trend: 'Trends', ratio: 'Ratios', multi_step: 'Multi-step', cross_series: 'Cross-series' };
export const LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'];

export const LESSONS: Lesson[] = [
    ...([1, 2, 3] as const).flatMap((diff) => CORE_SKILLS.map((skill) => ({ skill, diff: diff as 1 | 2 | 3 | 4 }))),
    ...EXPERT_SKILLS.map((skill) => ({ skill, diff: 4 as const })),
];
export const LESSON_N = 6;      // tasks per lesson
export const PASS = 4;          // correct answers needed to pass
export const UNLOCK = 5;        // passed lessons at level d-1 that open level d
export const key = (l: Lesson) => `${l.skill}|${l.diff}`;

// Deterministic from base: the first n verified tasks of this skill at this level, scanning seeds upward. The chart is a pure function of the seed, so a certificate can rebuild each task from its recorded seed and chart.
export function lessonTasks(l: Lesson, base: number, n = LESSON_N): Task[] {
    const out: Task[] = [];
    for (let s = base; s < base + 800 && out.length < n; s++) {
        let t: Task | null = null;
        try { t = makeTask(s, CHARTS[s % CHARTS.length], l.diff as 1 | 2 | 3); } catch { continue; }
        if (t && t.skill === l.skill && verify(t, draw(t)).ok) out.push(t);
    }
    return out;
}

export type TaskRef = { seed: number; chart: string; diff: number; id: string };
export type LessonRec = { ok: number; n: number; passed: boolean; tasks: TaskRef[]; ts: number };
export type CourseState = { recs: Record<string, LessonRec> };
export const emptyCourse = (): CourseState => ({ recs: {} });

export const passedAt = (st: CourseState, diff: number) => LESSONS.filter((l) => l.diff === diff && st.recs[key(l)]?.passed).length;
// Level 1 is open; level d opens once UNLOCK lessons are passed at level d-1. Expert opens from Hard.
export const unlocked = (st: CourseState, l: Lesson) => l.diff === 1 || passedAt(st, l.diff - 1) >= UNLOCK;
export const passedCount = (st: CourseState) => LESSONS.filter((l) => st.recs[key(l)]?.passed).length;
export const totals = (st: CourseState) => {
    const rs = Object.values(st.recs);
    return { ok: rs.reduce((a, r) => a + r.ok, 0), n: rs.reduce((a, r) => a + r.n, 0) };
};

// Record a finished attempt. The passing attempt's task list is what the certificate later proves.
export function recordAttempt(st: CourseState, l: Lesson, results: { ok: boolean; task: Task }[]): CourseState {
    const ok = results.filter((r) => r.ok).length;
    const passed = ok >= PASS;
    const rec: LessonRec = { ok, n: results.length, passed, tasks: results.map((r) => ({ seed: r.task.seed, chart: r.task.chart, diff: r.task.diff as number, id: r.task.id })), ts: Date.now() };
    const prev = st.recs[key(l)];
    // A failed retry never erases a pass.
    const keep = prev?.passed && !passed;
    return { recs: { ...st.recs, [key(l)]: keep ? prev : rec } };
}

// ---------------------------------------------------------------- completion certificate
export type CourseCert = { v: 1; kind: 'kestrel-course'; lessons: number; ok: number; n: number; tasks: TaskRef[]; hash: string };
const cbody = (c: Omit<CourseCert, 'hash'>) => JSON.stringify([c.v, c.kind, c.lessons, c.ok, c.n, c.tasks]);

export async function buildCert(st: CourseState): Promise<CourseCert | null> {
    if (passedCount(st) < LESSONS.length) return null;
    const tasks = LESSONS.flatMap((l) => st.recs[key(l)]?.tasks || []);
    const t = totals(st);
    const c = { v: 1 as const, kind: 'kestrel-course' as const, lessons: LESSONS.length, ok: t.ok, n: t.n, tasks };
    return { ...c, hash: await sha256(cbody(c)) };
}

// Every check re-derives from the recorded seeds: each task must rebuild with the same id and still verify by read-back.
export async function checkCourseCert(raw: unknown): Promise<{ ok: boolean; checks: Check[] }> {
    const checks: Check[] = [];
    const c = raw as CourseCert;
    const shape = !!c && c.v === 1 && c.kind === 'kestrel-course' && Number.isFinite(c.lessons) && Number.isFinite(c.ok) && Number.isFinite(c.n) && Array.isArray(c.tasks) && typeof c.hash === 'string';
    checks.push({ name: 'Format', ok: shape, note: shape ? 'Course certificate v1' : 'Not a Kestrel course certificate' });
    if (!shape) return { ok: false, checks };
    const { hash, ...rest } = c;
    const h = await sha256(cbody(rest as Omit<CourseCert, 'hash'>));
    checks.push({ name: 'Hash', ok: h === hash, note: h === hash ? 'SHA-256 matches the fields' : 'Fields were changed after signing' });
    let rebuilt = 0, bad = '';
    for (const r of c.tasks) {
        try {
            const t = makeTask(r.seed, r.chart as any, r.diff as 1 | 2 | 3);
            if (t.id !== r.id) { bad = `Task ${r.id} does not rebuild from its seed`; break; }
            if (!verify(t, draw(t)).ok) { bad = `Task ${r.id} no longer verifies by read-back`; break; }
            rebuilt++;
        } catch { bad = `Task ${r.id} does not rebuild from its seed`; break; }
    }
    checks.push({ name: 'Tasks', ok: !bad && rebuilt === c.tasks.length, note: bad || `All ${rebuilt} recorded tasks rebuild and re-verify` });
    checks.push({ name: 'Counts', ok: c.n === c.tasks.length && c.ok <= c.n && c.lessons === LESSONS.length, note: c.n === c.tasks.length ? `${c.ok} of ${c.n} answers right across ${c.lessons} lessons` : 'Answer counts do not match the task list' });
    return { ok: checks.every((x) => x.ok), checks };
}
