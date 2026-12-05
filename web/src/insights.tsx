import React, { useState } from 'react';
import { CHART_LABEL, type ChartType, type Task } from './gen';
import { groups, polygonArea, radar, rolling, speedAccuracy, weakest, wilson, type H } from './insightscore';

export function logHist(t: Task, ok: boolean, secs: number) {
    try { const h = JSON.parse(localStorage.getItem('kestrel-history') || '[]'); h.push({ id: t.id, chart: t.chart, diff: t.diff, skill: t.skill, ok, secs: Math.round(secs), ts: Date.now() }); localStorage.setItem('kestrel-history', JSON.stringify(h.slice(-400))); } catch { /* private mode */ }
}
const load = (): H[] => { try { return JSON.parse(localStorage.getItem('kestrel-history') || '[]'); } catch { return []; } };
const SK = (s: string) => s.replace(/_/g, ' ');
// Fixed sample so an empty history still shows what the page does. Labelled as sample in the UI.
const SAMPLE: H[] = (() => { let s = 11; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; const sk = ['read value', 'compare', 'trend', 'ratio', 'extreme', 'sum']; const ch = ['bar', 'line', 'pie', 'scatter', 'stacked_bar']; return Array.from({ length: 70 }, (_, i) => { const k = sk[i % 6]; const p = [0.9, 0.8, 0.7, 0.45, 0.85, 0.6][i % 6] + Math.min(0.1, i / 700); const ok = r() < p; return { id: 's' + i, chart: ch[i % 5], diff: 1 + (i % 3), skill: k, ok, secs: Math.round(ok ? 6 + r() * 12 : 4 + r() * 25), ts: i }; }); })();

export function Insights() {
    const real = load();
    const [useSample, setUseSample] = useState(false);
    const h = real.length >= 5 || !useSample ? real : SAMPLE;
    const sample = h === SAMPLE;
    if (h.length < 5) return <div className="gt-page"><section className="gt-card"><h2>Insights</h2>
        <p className="gt-hint">Insights need at least 5 answers. You have {h.length}. Solve a few in Studio or Arena and come back.</p>
        <button type="button" id="in-sample" className="gt-btn" onClick={() => setUseSample(true)}>Preview with sample data</button></section></div>;
    const sk = groups(h, 'skill').filter((g) => g.n >= 2), ch = groups(h, 'chart').sort((a, b) => a.acc - b.acc);
    const W = 340, cx = W / 2, cy = 150, R = 110;
    const poly = sk.length >= 3 ? radar(sk.map((g) => g.acc), cx, cy, R) : [];
    const ring = (f: number) => radar(sk.map(() => f), cx, cy, R).map((p) => p.join(',')).join(' ');
    const ro = rolling(h, Math.min(20, Math.max(5, h.length >> 1)));
    const wk = weakest(groups(h, 'skill')), wc = weakest(groups(h, 'chart'));
    const sa = speedAccuracy(h);
    const sp = ro.length > 1 ? ro.map((v, i) => `${(i / (ro.length - 1)) * 300},${60 - v * 56}`).join(' ') : '';
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <h2>Skill radar</h2>
            {sample && <p className="gt-hint" id="in-sample-note">Sample data, not your answers. Solve tasks to replace it.</p>}
            {poly.length ? <svg id="in-radar" viewBox={`0 0 ${W} 300`} role="img" aria-label="Accuracy by skill" className="in-radar">
                {[0.25, 0.5, 0.75, 1].map((f) => <polygon key={f} points={ring(f)} fill="none" stroke="#2a2a2a" />)}
                {radar(sk.map(() => 1), cx, cy, R).map((p, i) => <line key={i} x1={cx} y1={cy} x2={p[0]} y2={p[1]} stroke="#2a2a2a" />)}
                <polygon points={poly.map((p) => p.join(',')).join(' ')} fill="rgba(255,176,0,.22)" stroke="#ffb000" strokeWidth={2} />
                {radar(sk.map(() => 1.16), cx, cy, R).map((p, i) => <text key={i} x={p[0]} y={p[1]} fontSize="10" fill="#b8b0a0" textAnchor="middle" dominantBaseline="middle">{SK(sk[i].key)} {Math.round(sk[i].acc * 100)}%</text>)}
            </svg> : <p className="gt-hint">Need 3 skills with 2 or more answers each.</p>}
            {poly.length > 0 && <p className="gt-note" id="in-area">Coverage {Math.round((polygonArea(poly) / polygonArea(radar(sk.map(() => 1), cx, cy, R))) * 100)}% of a perfect radar.</p>}
            <h3>Accuracy by chart</h3>
            {ch.map((g) => <div key={g.key} className="in-bar"><span>{CHART_LABEL[g.key as ChartType] || g.key}</span><i style={{ width: `${Math.max(2, g.acc * 100)}%` }} /><b>{Math.round(g.acc * 100)}% ({g.ok}/{g.n})</b></div>)}
        </section>
        <aside className="gt-side"><section className="gt-card">
            <h3>Where to work</h3>
            <p id="in-weak">{wk ? <>Weakest skill: <b>{SK(wk.key)}</b>, {Math.round(wk.acc * 100)}% over {wk.n} (confidence floor {Math.round(wilson(wk.ok, wk.n) * 100)}%).</> : 'Not enough answers per skill yet (3 needed).'}</p>
            <p>{wc ? <>Weakest chart: <b>{CHART_LABEL[wc.key as ChartType] || wc.key}</b>, {Math.round(wc.acc * 100)}% over {wc.n}.</> : null}</p>
            <h3>Speed and accuracy</h3>
            <p id="in-speed">{sa.verdict}</p>
            <p className="gt-note">Median time: {sa.medOk.toFixed(0)}s on hits{sa.medNo ? `, ${sa.medNo.toFixed(0)}s on misses` : ''}.</p>
            <h3>Trend</h3>
            {sp ? <svg viewBox="0 0 300 64" className="ar-spark" role="img" aria-label="Rolling accuracy"><polyline fill="none" stroke="#ffb000" strokeWidth={2} points={sp} /></svg> : <p className="gt-hint">A trend line appears after about 10 answers.</p>}
            <a className="gt-btn" href="?tab=arena">Practice in Arena</a>
        </section></aside>
    </div>;
}
