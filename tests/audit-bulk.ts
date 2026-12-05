import { makeBatch, verifyRate, audit, dedupe, nearKey, toJsonl } from '/downloads/kestrel/web/src/auditcore';
import { CHARTS_ALL } from '/downloads/kestrel/web/src/gen';
let fails = 0; const t = (n: string, c: boolean) => { if (!c) { fails++; console.log('FAIL', n); } };
const ts = makeBatch(1500, 5000, CHARTS_ALL, [1, 2, 3, 4]);
const v = verifyRate(ts); t('all verified', v === ts.length);
const a = audit(ts, v);
const sum = (o: Record<string, number>) => Object.values(o).reduce((x, y) => x + y, 0);
t('counts', [a.byChart, a.byDiff, a.byTemplate, a.bySkill, a.byType].every((m) => sum(m) === a.n));
t('unique+dup', a.unique + a.dupExact === a.n);
console.log({ n: a.n, verified: a.verified, unique: a.unique, dupNear: a.dupNear, worstGuess: a.worstGuess.toFixed(2), entropy: a.entropy.toFixed(2), pass: a.pass, flags: a.flags });
// injected duplicates are detected exactly
const inj = [...ts.slice(0, 100), ...ts.slice(0, 40)]; const ai = audit(inj, inj.length); t('inject dup count', ai.dupExact === 40);
const dd = dedupe(inj, false); t('dedupe exact', dd.length === 100);
const dn = dedupe(ts, true); t('dedupe near unique', new Set(dn.map(nearKey)).size === dn.length && dn.length <= ts.length && audit(dn, dn.length).dupNear === 0);
t('jsonl lines', toJsonl(ts).split('\n').length === ts.length && !toJsonl(ts).includes('"data"'));
// answer-hiding: jsonl is for datasets, so it does carry answers; ensure each line parses
toJsonl(ts.slice(0, 50)).split('\n').forEach((l) => JSON.parse(l));
// guess baseline on a hand-built skewed set
const skew = ts.filter((x) => x.atype === 'boolean' || x.atype === 'choice');
console.log('bool/choice tasks', skew.length, 'guess rows', a.guess.filter((g) => g.atype === 'boolean' || g.atype === 'choice').map((g) => g.template + ':' + g.share.toFixed(2)).join(' '));
console.log('fails', fails);
