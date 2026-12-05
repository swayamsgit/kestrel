import { LESSONS, lessonTasks, LESSON_N, emptyCourse, recordAttempt, buildCert, checkCourseCert, passedCount, unlocked, key, PASS } from '/downloads/kestrel/web/src/coursecore';
import { verify, draw } from '/downloads/kestrel/web/src/gen';
let fails = 0; const F = (m: string) => { fails++; console.log('FAIL', m); };
// 1. every lesson has full verified task lists for many bases, deterministic
let nt = 0;
for (const l of LESSONS) for (const base of [1, 77, 4242, 51000, 89999]) {
  const a = lessonTasks(l, base), b = lessonTasks(l, base);
  if (a.length !== LESSON_N) F(`short ${key(l)} @${base}: ${a.length}`);
  if (a.map((t) => t.id).join() !== b.map((t) => t.id).join()) F('nondeterministic ' + key(l));
  for (const t of a) { nt++; if (t.skill !== l.skill || t.diff !== l.diff) F('wrong skill/diff'); if (!verify(t, draw(t)).ok) F('unverified'); }
}
console.log('lessons', LESSONS.length, 'tasks checked', nt);
// 2. progression + cert
let st = emptyCourse();
if (unlocked(st, LESSONS.find((l) => l.diff === 2)!)) F('level 2 open at start');
const play = (l: any, good: number) => recordAttempt(st, l, lessonTasks(l, 1234).map((t, i) => ({ ok: i < good, task: t })));
for (const l of LESSONS.slice(0, 6)) st = play(l, PASS);
if (passedCount(st) !== 6) F('count');
const l0 = LESSONS[0]; st = play(l0, 0);
if (!st.recs[key(l0)].passed) F('fail retry erased pass');
(async () => {
  if (await buildCert(st)) F('cert before complete');
  for (const l of LESSONS) st = play(l, l.diff === 1 ? PASS + 1 : PASS);
  const c = (await buildCert(st))!;
  if (!c) { F('no cert'); return; }
  const r = await checkCourseCert(JSON.parse(JSON.stringify(c)));
  if (!r.ok) F('valid cert rejected ' + JSON.stringify(r.checks));
  const muts: any[] = [
    (x: any) => { x.ok += 1; }, (x: any) => { x.n -= 1; }, (x: any) => { x.tasks[3].seed += 1; },
    (x: any) => { x.tasks[10].id = 'zzz'; }, (x: any) => { x.tasks.pop(); }, (x: any) => { x.hash = x.hash.replace(/^./, (ch: string) => (ch === 'a' ? 'b' : 'a')); },
    (x: any) => { x.kind = 'other'; }, (x: any) => { x.lessons = 3; },
  ];
  let rej = 0;
  for (const m of muts) { const x = JSON.parse(JSON.stringify(c)); m(x); if (!(await checkCourseCert(x)).ok) rej++; else F('tampered accepted'); }
  for (const bad of [null, 5, {}, 'x']) if ((await checkCourseCert(bad)).ok) F('junk accepted');
  console.log('cert tasks', c.tasks.length, 'tampered rejected', rej, '/', muts.length, 'FAILS:', fails);
})();
