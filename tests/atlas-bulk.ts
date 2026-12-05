import { simRecords, cells, weakCells, toCsv, parseRun, heat } from '/downloads/kestrel/web/src/atlascore';
let fails = 0; const t = (n: string, c: boolean) => { if (!c) { fails++; console.log('FAIL', n); } };
for (const prof of ['sim-strong', 'sim-mid', 'sim-weak']) {
  const rs = simRecords(prof, 800, 3);
  for (const [a, b] of [['chart', 'skill'], ['chart', 'difficulty'], ['skill', 'difficulty']] as const) {
    const cs = cells(rs, a, b);
    t(`${prof} ${a}x${b} n sums`, cs.reduce((x, c) => x + c.n, 0) === rs.length);
    t('ok sums', cs.reduce((x, c) => x + c.ok, 0) === rs.filter((r) => r.ok).length);
    t('low<=acc', cs.every((c) => c.low <= c.acc + 1e-9 && c.acc >= 0 && c.acc <= 1));
    const w = weakCells(cs, 5, 5); t('weak sorted', w.every((c, i) => i === 0 || c.low >= w[i - 1].low) && w.every((c) => c.n >= 5));
  }
  console.log(prof, (rs.filter((r) => r.ok).length / rs.length).toFixed(3), 'weakest', weakCells(cells(rs, 'chart', 'skill'), 5, 2).map((c) => `${c.row}/${c.col} ${c.ok}/${c.n}`).join(' | '));
}
const rs = simRecords('sim-mid', 200, 9); const rt = JSON.parse(JSON.stringify(simRecords('sim-mid', 200, 9))); t('deterministic', JSON.stringify(rs) === JSON.stringify(rt));
t('csv rows', toCsv(cells(rs, 'chart', 'skill')).split('\n').length === cells(rs, 'chart', 'skill').length + 1);
// import
const file = { summary: { model: 'm' }, results: rs.map((r) => ({ ...r, model_answer: 'x', expected: 1 })) };
const p = parseRun(JSON.parse(JSON.stringify(file))); t('parse ok', !!p && p.recs.length === 200 && p.model === 'm' && cells(p!.recs, 'chart', 'skill').length === cells(rs, 'chart', 'skill').length);
t('parse bare array', !!parseRun(rs));
for (const bad of [null, {}, [], [{ ok: 'yes', chart: 'bar', skill: 'x', difficulty: 1 }], { results: [{ ok: true, chart: 'bar' }] }, 'str', 5]) t('rejects ' + JSON.stringify(bad), parseRun(bad) === null);
t('heat range', /^rgb\(\d+,\d+,\d+\)$/.test(heat(0)) && heat(-1) === heat(0) && heat(2) === heat(1));
console.log('fails', fails);
