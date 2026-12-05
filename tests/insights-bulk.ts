import { groups, wilson, weakest, rolling, speedAccuracy, radar, polygonArea, median, type H } from '/downloads/kestrel/web/src/insightscore';
let fails = 0; const t = (n: string, c: boolean) => { if (!c) { fails++; console.log('FAIL', n); } };
let s = 7; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
for (let k = 0; k < 400; k++) {
  const n = 5 + Math.floor(r() * 120); const skills = ['a', 'b', 'c', 'd', 'e'];
  const h: H[] = Array.from({ length: n }, (_, i) => { const sk = skills[Math.floor(r() * 5)]; const p = 0.4 + 0.1 * skills.indexOf(sk); return { id: String(i), chart: 'bar', diff: 1 + Math.floor(r() * 3), skill: sk, ok: r() < p, secs: Math.round(2 + r() * 30), ts: i }; });
  const g = groups(h, 'skill');
  t('sum n', g.reduce((a, x) => a + x.n, 0) === n);
  t('sum ok', g.reduce((a, x) => a + x.ok, 0) === h.filter((x) => x.ok).length);
  g.forEach((x) => t('acc range', x.acc >= 0 && x.acc <= 1 && wilson(x.ok, x.n) <= x.acc + 1e-9));
  const w = weakest(g, 3); if (w) t('weakest is min wilson', g.filter((x) => x.n >= 3).every((x) => wilson(x.ok, x.n) >= wilson(w.ok, w.n) - 1e-12));
  const ro = rolling(h, 20); t('rolling len', ro.length === Math.max(0, n - 19)); ro.forEach((v) => t('rolling range', v >= 0 && v <= 1));
  const sa = speedAccuracy(h); t('verdict', typeof sa.verdict === 'string' && sa.medOk >= 0);
}
// geometry: regular polygon of full accuracy on n axes has area n/2 R^2 sin(2pi/n)
for (const n of [3, 4, 5, 6, 8]) { const R = 100, p = radar(Array(n).fill(1), 0, 0, R); const want = (n / 2) * R * R * Math.sin((2 * Math.PI) / n); t('area ' + n, Math.abs(polygonArea(p) - want) < 1e-6); const h = radar(Array(n).fill(0.5), 0, 0, R); t('half area', Math.abs(polygonArea(h) - want / 4) < 1e-6); }
t('wilson 1/1 < 18/20', wilson(1, 1) < wilson(18, 20)); t('median', median([3, 1, 2]) === 2 && median([1, 2, 3, 4]) === 2.5 && median([]) === 0);
console.log('fails', fails);
