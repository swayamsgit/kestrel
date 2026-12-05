import { safeTask, eloUpdate, pickDiff, BASE_D, expected, calibration, examTasks, simScores, gradeFor, addMistake, nextDue, reviewAnswer, CONFS, EXAM_SIZE } from '/downloads/kestrel/web/src/arenacore';
import { makeTask, simulate, isCorrect, rng, PROFILES, verify, draw, CHARTS_ALL } from '/downloads/kestrel/web/src/gen';
let fails = 0; const ck = (c: boolean, m: string) => { if (!c) { fails++; console.log('FAIL', m); } };
// Elo: strong > mid > weak, and ratings stay finite
const finals: Record<string, number[]> = {};
for (const p of PROFILES) { finals[p.name] = []; for (let run = 0; run < 12; run++) { let R = 1000; const r = rng(run * 13 + p.name.length); for (let i = 0; i < 300; i++) { const d = pickDiff(R); const t = safeTask(run * 10000 + i, CHARTS_ALL[i % CHARTS_ALL.length], d); R = eloUpdate(R, BASE_D[d], isCorrect(t, simulate(t, p, r))); } finals[p.name].push(R); } }
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
console.log('elo means', Object.fromEntries(Object.entries(finals).map(([k, v]) => [k, Math.round(avg(v))])));
ck(avg(finals['sim-strong']) > avg(finals['sim-mid']) && avg(finals['sim-mid']) > avg(finals['sim-weak']), 'elo ordering');
ck(Math.abs(expected(1000, 1000) - 0.5) < 1e-12, 'expected 0.5');
// calibration: a perfectly calibrated simulated user has a small gap; an always-99% guesser at 50% accuracy is overconfident
const r = rng(5); const cal = []; for (let i = 0; i < 4000; i++) { const c = CONFS[i % 4]; cal.push({ conf: c, ok: r.next() < c / 100 }); }
const c1 = calibration(cal); ck(Math.abs(c1.gap) < 3, 'calibrated gap ' + c1.gap);
const bad = []; for (let i = 0; i < 2000; i++) bad.push({ conf: 99, ok: r.next() < 0.5 }); ck(calibration(bad).gap > 40, 'overconfident');
ck(calibration(bad).brier > c1.brier, 'brier order');
// exams: reproducible, all verified, 10 tasks; sim ordering
let ex = 0, vok = 0, repro = 0;
for (let code = 100000; code < 100300; code++) { const a = examTasks(code), b = examTasks(code); ex++; ck(a.length === EXAM_SIZE, 'size'); if (JSON.stringify(a) === JSON.stringify(b)) repro++; if (a.every((t) => verify(t, draw(t)).ok)) vok++; }
console.log('exams', ex, 'reproducible', repro, 'all verified', vok); ck(repro === ex && vok === ex, 'exam repro/verify');
const sc = simScores(123456); console.log('sim exam scores', sc); ck(sc['sim-strong'] >= sc['sim-weak'], 'sim exam order');
ck(gradeFor(9) === 'A' && gradeFor(7.4) === 'C' && gradeFor(4) === 'D', 'grades');
// review box system
let items: any[] = []; let tick = 0; items = addMistake(items, { seed: 5, chart: 'bar', diff: 2, real: false }, tick); items = addMistake(items, { seed: 5, chart: 'bar', diff: 2, real: false }, tick); ck(items.length === 1, 'dedupe');
let served = 0; while (items.length && tick < 200) { tick++; const it = nextDue(items, tick); if (it) { served++; items = reviewAnswer(items, it, true, tick); } } ck(items.length === 0 && served === 4, 'graduates after 4 correct, served ' + served);
items = addMistake([], { seed: 9, chart: 'line', diff: 1, real: false }, 0); tick = 5; let it = nextDue(items, tick)!; items = reviewAnswer(items, it, true, tick); it = items[0]; items = reviewAnswer(items, it, false, tick); ck(items[0].box === 0, 'wrong resets');
console.log('fails', fails);
