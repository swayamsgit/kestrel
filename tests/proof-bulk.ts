import { makeTask, CHARTS_ALL } from '/downloads/kestrel/web/src/gen';
import { certify, checkCert, solve } from '/downloads/kestrel/web/src/proofcore';
import { safeTask } from '/downloads/kestrel/web/src/arenacore';
(async () => {
  let n = 0, bad = 0, tamperMiss = 0;
  for (let i = 0; i < 600; i++) {
    const chart = CHARTS_ALL[i % CHARTS_ALL.length]; const diff = ((i % 4) + 1) as 1|2|3|4;
    const t = safeTask(1000 + i * 7, chart, diff);
    const c = await certify(t); n++;
    const r = await checkCert(JSON.parse(JSON.stringify(c)));
    if (!r.ok) { bad++; if (bad < 4) console.log('FAIL', chart, diff, JSON.stringify(r.checks.filter(x=>!x.ok))); }
    const s = solve(t); if (!s.ok) bad++;
    // tamper tests
    const t1 = { ...c, answer: c.answer + '1' }; if ((await checkCert(t1)).ok) tamperMiss++;
    const t2 = { ...c, seed: c.seed + 1 }; if ((await checkCert(t2)).ok) tamperMiss++;
    const t3 = { ...c, verified: !c.verified }; if ((await checkCert(t3)).ok) tamperMiss++;
  }
  console.log({ certs: n, bad, tamperMiss, junk: (await checkCert({})).ok, junk2: (await checkCert(null)).ok });
})();
