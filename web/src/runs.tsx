import React, { useState } from 'react';
import { bootCI, diffCI, mcnemar, runCard, runSuite, type Run, type Suite } from './runscore';
import { downloadText } from './xport';

const SIZES = [100, 300, 600, 1000];
const ld = (): Run[] => { try { return JSON.parse(localStorage.getItem('kestrel-runs') || '[]'); } catch { return []; } };
const pc = (x: number) => `${(x * 100).toFixed(1)}%`;
const pv = (p: number) => (p < 0.001 ? 'p<0.001' : `p=${p.toFixed(3)}`);
export function Runs() {
    const [n, setN] = useState(300);
    const [start, setStart] = useState(1);
    const [busy, setBusy] = useState(false);
    const [s, setS] = useState<Suite | null>(null);
    const [hist, setHist] = useState<Run[]>(ld);
    const [card, setCard] = useState('');
    const run = async () => {
        setBusy(true); await new Promise((r) => setTimeout(r, 30));
        const suite = await runSuite(n, start); setS(suite);
        const c = await runCard(suite); setCard(JSON.stringify(c, null, 2));
        const r: Run = { id: c.card_sha256.slice(0, 8), ts: Date.now(), n, start, hash: suite.hash, scores: c.scores_pct };
        const h = [...hist, r].slice(-20); setHist(h); try { localStorage.setItem('kestrel-runs', JSON.stringify(h)); } catch { /* private mode */ }
        setBusy(false);
    };
    const names = s ? Object.keys(s.results) : [];
    const rows = s ? names.map((k) => ({ k, ci: bootCI(s.results[k]) })).sort((a, b) => b.ci[0] - a.ci[0]) : [];
    const prev = hist.length >= 2 ? hist[hist.length - 2] : null, last = hist[hist.length - 1];
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <h2>Leaderboard</h2>
            <p>Every solver answers the same tasks, so the comparison is paired. Scores come with a 95% bootstrap interval and an exact McNemar test between solvers. Solvers named sim- are simulated readers, not real models.</p>
            <div className="gt-row">
                <label>Tasks <select id="lb-n" value={n} onChange={(e) => setN(Number(e.target.value))}>{SIZES.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
                <label>Start seed <input id="lb-start" type="number" min={1} value={start} onChange={(e) => setStart(Math.max(1, Math.floor(Number(e.target.value) || 1)))} /></label>
                <button type="button" id="lb-run" className="gt-btn" onClick={run} disabled={busy}>{busy ? 'Running' : 'Run suite'}</button>
            </div>
            {s && <div id="lb-result">
                <h3>Scores (95% interval)</h3>
                {rows.map((r) => <div key={r.k} className="lb-row"><span>{r.k}</span>
                    <div className="lb-track"><i className="lb-ci" style={{ left: `${r.ci[1] * 100}%`, width: `${Math.max(0.5, (r.ci[2] - r.ci[1]) * 100)}%` }} /><b className="lb-dot" style={{ left: `${r.ci[0] * 100}%` }} /></div>
                    <em>{pc(r.ci[0])} [{pc(r.ci[1])}, {pc(r.ci[2])}]</em></div>)}
                <h3>Pairwise</h3>
                {rows.slice(0, -1).map((a, i) => { const b = rows[i + 1]; const d = diffCI(s.results[a.k], s.results[b.k]); const m = mcnemar(s.results[a.k], s.results[b.k]); const sig = m.p < 0.05 && d[1] > 0;
                    return <p key={a.k} className="pf-line lb-pair">{a.k} vs {b.k}: {d[0] >= 0 ? '+' : ''}{(d[0] * 100).toFixed(1)} points [{(d[1] * 100).toFixed(1)}, {(d[2] * 100).toFixed(1)}], {pv(m.p)}, {sig ? 'a real gap' : 'not separable at this size'}.</p>; })}
            </div>}
        </section>
        <aside className="gt-side"><section className="gt-card">
            <h3>Run card</h3>
            {card ? <><pre id="lb-card" className="pf-cert">{card}</pre>
                <button type="button" id="lb-dl" className="gt-btn" onClick={() => downloadText(`kestrel-run-${last?.id ?? 'x'}.json`, card, 'application/json')}>Download run card</button></> : <p className="gt-hint">Run a suite to get a hashed run card. The same seed and size always gives the same card.</p>}
            <h3>History</h3>
            {hist.length === 0 ? <p className="gt-hint">No runs yet.</p> : <>
                {[...hist].reverse().map((r) => <p key={r.id + r.ts} className="pf-line">{r.id} · {r.n} tasks · seed {r.start} · strong {r.scores['sim-strong']}% / mid {r.scores['sim-mid']}% / weak {r.scores['sim-weak']}%</p>)}
                {prev && last && prev.hash === last.hash && <p id="lb-same" className="gt-note">Last two runs used the same tasks and {JSON.stringify(prev.scores) === JSON.stringify(last.scores) ? 'gave identical scores (reproducible).' : 'differ in scores.'}</p>}
                <button type="button" id="lb-clear" className="gt-btn" onClick={() => { setHist([]); try { localStorage.removeItem('kestrel-runs'); } catch { /* private mode */ } }}>Clear history</button></>}
        </section></aside>
    </div>;
}
