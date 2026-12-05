import { runSuite, bootCI, diffCI, mcnemar, runCard } from '/downloads/kestrel/web/src/runscore';
import { rng } from '/downloads/kestrel/web/src/gen';
let fails = 0; const t = (n: string, c: boolean) => { if (!c) { fails++; console.log('FAIL', n); } };
(async () => {
  // McNemar exact values: b=10,c=0 -> p = 2*0.5^10 = 0.001953125 ; 5 vs 5 -> 1
  const mk = (x: number, y: number) => { const a: number[] = [], b: number[] = []; for (let i = 0; i < x; i++) { a.push(1); b.push(0); } for (let i = 0; i < y; i++) { a.push(0); b.push(1); } return [a, b]; };
  let [a, b] = mk(10, 0); t('mcn 10-0', Math.abs(mcnemar(a, b).p - 0.001953125) < 1e-12);
  [a, b] = mk(5, 5); t('mcn 5-5', Math.abs(mcnemar(a, b).p - 1) < 1e-12);
  [a, b] = mk(8, 2); t('mcn 8-2', Math.abs(mcnemar(a, b).p - 0.109375) < 1e-9);
  t('mcn none', mcnemar([1, 0], [1, 0]).p === 1);
  // CI coverage on synthetic Bernoulli(0.7), n=100: expect ~95%
  const r = rng(99); let cov = 0; const T = 400;
  for (let k = 0; k < T; k++) { const bits = Array.from({ length: 100 }, () => (r.next() < 0.7 ? 1 : 0)); const [, lo, hi] = bootCI(bits, 400, k + 1); if (lo <= 0.7 && 0.7 <= hi) cov++; }
  console.log('coverage', cov / T); t('coverage', cov / T > 0.9 && cov / T < 0.99);
  // determinism
  const bits = Array.from({ length: 50 }, (_, i) => (i % 3 ? 1 : 0)); t('deterministic', JSON.stringify(bootCI(bits)) === JSON.stringify(bootCI(bits)));
  // suite: ordering and significance
  const s = await runSuite(300, 1);
  const m = (k: string) => s.results[k].reduce((x, y) => x + y, 0) / s.n;
  console.log('scores', m('sim-strong').toFixed(3), m('sim-mid').toFixed(3), m('sim-weak').toFixed(3));
  t('order', m('sim-strong') > m('sim-mid') && m('sim-mid') > m('sim-weak'));
  const d = diffCI(s.results['sim-strong'], s.results['sim-weak']); t('strong>weak CI excludes 0', d[1] > 0);
  t('strong>weak p small', mcnemar(s.results['sim-strong'], s.results['sim-weak']).p < 0.001);
  const s2 = await runSuite(300, 1); t('reproducible', s2.hash === s.hash && JSON.stringify(s2.results) === JSON.stringify(s.results));
  const c1 = await runCard(s), c2 = await runCard(s2); t('card stable', c1.card_sha256 === c2.card_sha256);
  const s3 = await runSuite(300, 2); t('different seeds differ', s3.hash !== s.hash);
  console.log('fails', fails);
})();
