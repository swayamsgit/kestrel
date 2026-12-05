import React, { useEffect, useState } from 'react';
import { ChartView } from './chart';
import { CHARTS_ALL, CHART_LABEL, draw, type ChartType, type Task } from './gen';
import { safeTask } from './arenacore';
import { certify, checkCert, solve, type Cert, type Check } from './proofcore';
import { downloadBlob } from './xport';

const DIFFS = ['Easy', 'Medium', 'Hard', 'Expert'];
export function Proof() {
    const [seed, setSeed] = useState(() => 1000 + Math.floor(Math.random() * 90000));
    const [chart, setChart] = useState<ChartType>('bar');
    const [diff, setDiff] = useState<1 | 2 | 3 | 4>(2);
    const [shown, setShown] = useState(false);
    const [cert, setCert] = useState<Cert | null>(null);
    const [paste, setPaste] = useState('');
    const [res, setRes] = useState<null | { ok: boolean; checks: Check[] }>(null);
    const t: Task = React.useMemo(() => safeTask(seed, chart, diff), [seed, chart, diff]);
    const dr = React.useMemo(() => draw(t), [t]);
    useEffect(() => { setShown(false); setCert(null); }, [t.id]);
    const reveal = async () => { setShown(true); setCert(await certify(t)); };
    const check = async () => {
        try { setRes(await checkCert(JSON.parse(paste))); } catch { setRes({ ok: false, checks: [{ name: 'Format', ok: false, note: 'That is not valid JSON' }] }); }
    };
    const sol = shown ? solve(t) : null;
    const json = cert ? JSON.stringify(cert, null, 2) : '';
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <div className="gt-card-head"><span className="gt-chip">{CHART_LABEL[t.chart]}</span><span className="gt-chip neutral">{DIFFS[t.diff - 1]}</span><span className="gt-chip neutral">seed {t.seed}</span></div>
            <div className="gt-row">
                <label>Seed <input id="pf-seed" type="number" value={seed} onChange={(e) => setSeed(Math.abs(Math.floor(Number(e.target.value) || 1)))} /></label>
                <label>Chart <select id="pf-chart" value={chart} onChange={(e) => setChart(e.target.value as ChartType)}>{CHARTS_ALL.map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}</select></label>
                <label>Level <select id="pf-diff" value={diff} onChange={(e) => setDiff(Number(e.target.value) as 1 | 2 | 3 | 4)}>{DIFFS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>
                <button type="button" id="pf-new" className="gt-btn" onClick={() => setSeed(1000 + Math.floor(Math.random() * 90000))}>New seed</button>
            </div>
            <ChartView t={t} dr={dr} />
            <h2 className="gt-q">{t.question}</h2>
            {!shown && <button type="button" id="pf-reveal" className="gt-btn" onClick={reveal}>Show answer and proof</button>}
            {sol && <div id="pf-solution" className="gt-result ok" role="status">
                <b>Worked solution</b>
                <p>Skill: {sol.skill}</p>
                {sol.read.length > 0 && <p><b>Read from the drawn chart:</b></p>}
                {sol.read.map((l) => <p key={l} className="pf-line">{l}</p>)}
                <p><b>Answer:</b> {sol.answer}. Recovered from the drawing: {sol.recovered} ({sol.ok ? 'matches' : 'mismatch'}).</p>
            </div>}
        </section>
        <aside className="gt-side"><section className="gt-card">
            <h3>Verification certificate</h3>
            <p className="gt-note">A SHA-256 hash over the task, the answer and the read-back result. Anyone can rebuild the chart from the seed and check it.</p>
            {cert ? <><pre id="pf-cert" className="pf-cert">{json}</pre>
                <div className="gt-row"><button type="button" id="pf-copy" className="gt-btn" onClick={() => { navigator.clipboard?.writeText(json).catch(() => undefined); setPaste(json); }}>Copy and load into checker</button>
                    <button type="button" id="pf-dl" className="gt-btn" onClick={() => downloadBlob(`kestrel-cert-${cert.seed}.json`, new Blob([json], { type: 'application/json' }))}>Download .json</button></div></>
                : <p className="gt-note">Show the answer to generate the certificate.</p>}
            <h3>Check a certificate</h3>
            <textarea id="pf-paste" rows={6} value={paste} onChange={(e) => { setPaste(e.target.value); setRes(null); }} placeholder="Paste a certificate" aria-label="Certificate JSON" />
            <button type="button" id="pf-check" className="gt-btn" onClick={check} disabled={!paste.trim()}>Check</button>
            {res && <div id="pf-res" className={`gt-result ${res.ok ? 'ok' : 'no'}`} role="status"><b>{res.ok ? 'Valid certificate.' : 'Not valid.'}</b>
                {res.checks.map((c) => <p key={c.name} className="pf-line">{c.ok ? 'PASS' : 'FAIL'} {c.name}: {c.note}</p>)}</div>}
        </section></aside>
    </div>;
}
