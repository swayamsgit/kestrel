import React, { useRef, useState } from 'react';
import { CHARTS_ALL, CHART_LABEL, type ChartType, type Task } from './gen';
import { audit, dedupe, makeBatch, toJsonl, verifyRate, type Audit as AuditRes } from './auditcore';
import { downloadText } from './xport';

const SIZES = [200, 500, 1000, 2000];
const Bars = ({ m, label }: { m: Record<string, number>; label?: (k: string) => string }) => {
    const mx = Math.max(1, ...Object.values(m));
    return <>{Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} className="in-bar"><span>{label ? label(k) : k}</span><i style={{ width: `${Math.max(2, (v / mx) * 100)}%` }} /><b>{v}</b></div>)}</>;
};
export function Audit() {
    const [size, setSize] = useState(500);
    const [start, setStart] = useState(1);
    const [prog, setProg] = useState(0);
    const [busy, setBusy] = useState(false);
    const [res, setRes] = useState<null | { a: AuditRes; ts: Task[] }>(null);
    const stop = useRef(false);
    const run = async () => {
        setBusy(true); setRes(null); stop.current = false;
        const all: Task[] = []; let ok = 0;
        for (let off = 0; off < size; off += 100) {
            const part = makeBatch(Math.min(100, size - off), start + off * 3, CHARTS_ALL, [1, 2, 3, 4]);
            ok += verifyRate(part); all.push(...part); setProg(Math.round(((off + part.length) / size) * 100));
            await new Promise((r) => setTimeout(r, 0));
            if (stop.current) break;
        }
        setRes({ a: audit(all, ok), ts: all }); setBusy(false);
    };
    const clean = () => { if (!res) return; const d = dedupe(res.ts, true); setRes({ a: audit(d, d.length), ts: d }); };
    const a = res?.a;
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <h2>Dataset audit</h2>
            <p>Generate a batch, then check it the way a benchmark reviewer would: every task re-verified by read-back, duplicates, and how well a blind guess scores.</p>
            <div className="gt-row">
                <label>Tasks <select id="au-size" value={size} onChange={(e) => setSize(Number(e.target.value))}>{SIZES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
                <label>Start seed <input id="au-start" type="number" min={1} value={start} onChange={(e) => setStart(Math.max(1, Math.floor(Number(e.target.value) || 1)))} /></label>
                <button type="button" id="au-run" className="gt-btn" onClick={run} disabled={busy}>{busy ? `Auditing ${prog}%` : 'Run audit'}</button>
                {busy && <button type="button" className="gt-btn" onClick={() => { stop.current = true; }}>Stop</button>}
            </div>
            {a && <div id="au-result">
                <div className={`gt-result ${a.pass ? 'ok' : 'no'}`} role="status"><b id="au-verdict">{a.pass ? 'Audit passed.' : 'Audit found issues.'}</b>
                    <p>{a.verified}/{a.n} verified by read-back. {a.unique} unique ids. {a.dupNear} near duplicates ({Math.round((100 * a.dupNear) / (a.n || 1))}%).</p>
                    {a.flags.map((f) => <p key={f} className="pf-line">Note: {f}</p>)}</div>
                <h3>Charts</h3><Bars m={a.byChart} label={(k) => CHART_LABEL[k as ChartType] || k} />
                <h3>Difficulty</h3><Bars m={a.byDiff} label={(k) => ['Easy', 'Medium', 'Hard', 'Expert'][Number(k) - 1] || k} />
                <h3>Skills</h3><Bars m={a.bySkill} />
            </div>}
        </section>
        <aside className="gt-side"><section className="gt-card">
            <h3>Blind-guess baseline</h3>
            <p className="gt-note">Share of the most common answer on yes/no and choice templates. A high share means a model can score without reading the chart.</p>
            {a ? a.guess.filter((g) => g.atype === 'boolean' || g.atype === 'choice').map((g) => <div key={g.template} className="in-bar"><span>{g.template}</span><i style={{ width: `${g.share * 100}%` }} /><b>{Math.round(g.share * 100)}%</b></div>) : <p className="gt-hint">Run an audit to see it.</p>}
            {a && <><p className="gt-note" id="au-entropy">Template mix entropy {a.entropy.toFixed(2)} bits.</p>
                <div className="gt-row">
                    <button type="button" id="au-dedupe" className="gt-btn" onClick={clean} disabled={a.dupNear === 0}>Remove near duplicates</button>
                    <button type="button" id="au-jsonl" className="gt-btn" onClick={() => downloadText('kestrel-audited.jsonl', toJsonl(res!.ts), 'application/jsonl')}>Download JSONL</button>
                    <button type="button" id="au-json" className="gt-btn" onClick={() => downloadText('kestrel-audit.json', JSON.stringify(a, null, 2), 'application/json')}>Audit report</button>
                </div></>}
        </section></aside>
    </div>;
}
