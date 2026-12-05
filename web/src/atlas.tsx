import React, { useMemo, useRef, useState } from 'react';
import { CHART_LABEL, type ChartType } from './gen';
import { cells, heat, parseRun, simRecords, toCsv, weakCells, type Dim, type Rec } from './atlascore';
import { downloadText } from './xport';

const PROFILES = ['sim-strong', 'sim-mid', 'sim-weak'];
const DIMS: [Dim, string][] = [['chart', 'Chart'], ['skill', 'Skill'], ['difficulty', 'Difficulty']];
const lab = (d: Dim, v: string) => (d === 'chart' ? CHART_LABEL[v as ChartType] || v : d === 'difficulty' ? ['Easy', 'Medium', 'Hard', 'Expert'][Number(v) - 1] || v : v.replace(/_/g, ' '));
const IMP = 'kestrel-atlas-import';

export function Atlas() {
    const [src, setSrc] = useState<string>('sim-mid');
    const [row, setRow] = useState<Dim>('chart');
    const [col, setCol] = useState<Dim>('skill');
    const [imp, setImp] = useState<{ model: string; recs: Rec[] } | null>(() => { try { return JSON.parse(localStorage.getItem(IMP) || 'null'); } catch { return null; } });
    const [err, setErr] = useState('');
    const [sel, setSel] = useState<string | null>(null);
    const fr = useRef<HTMLInputElement>(null);
    const sims = useMemo(() => Object.fromEntries(PROFILES.map((p) => [p, simRecords(p, 1200, 7)])), []);
    const recs: Rec[] = src === 'imported' && imp ? imp.recs : sims[src] || sims['sim-mid'];
    const cs = useMemo(() => cells(recs, row, col), [recs, row, col]);
    const rows = [...new Set(cs.map((c) => c.row))].sort(), cols = [...new Set(cs.map((c) => c.col))].sort();
    const at = (r: string, c: string) => cs.find((x) => x.row === r && x.col === c);
    const weak = weakCells(cs, 5, 5), tot = recs.filter((r) => r.ok).length;
    const onFile = (f: File) => {
        const rd = new FileReader();
        rd.onload = () => { try { const p = parseRun(JSON.parse(String(rd.result))); if (!p) throw new Error('shape'); setImp(p); setSrc('imported'); setErr(''); try { localStorage.setItem(IMP, JSON.stringify(p)); } catch { /* too big or private mode */ } } catch { setErr('Need the results.json the runner writes (a results list with chart, difficulty, skill and ok on every row).'); } };
        rd.readAsText(f);
    };
    const s = sel ? cs.find((c) => `${c.row}|${c.col}` === sel) : null;
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <h2>Failure atlas</h2>
            <p>Where a solver gets it right and where it breaks, cell by cell. Each cell is accuracy over the tasks in it. Sim- rows are simulated readers (1200 tasks each), not real models. Import a runner results.json to see a real model on the same map.</p>
            <div className="gt-row">
                <label>Solver <select id="at-src" value={src} onChange={(e) => setSrc(e.target.value)}>{PROFILES.map((p) => <option key={p} value={p}>{p}</option>)}{imp && <option value="imported">{imp.model} (imported)</option>}</select></label>
                <label>Rows <select id="at-row" value={row} onChange={(e) => setRow(e.target.value as Dim)}>{DIMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label>Columns <select id="at-col" value={col} onChange={(e) => setCol(e.target.value as Dim)}>{DIMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <button type="button" id="at-import" className="gt-btn" onClick={() => fr.current?.click()}>Import results.json</button>
                <input ref={fr} type="file" accept="application/json,.json" hidden id="at-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
            </div>
            {err && <p className="gt-hint" role="alert" id="at-err">{err}</p>}
            {row === col ? <p className="gt-hint">Pick two different dimensions.</p> : <div className="at-wrap"><table id="at-grid" className="at-grid"><thead><tr><th />{cols.map((c) => <th key={c}>{lab(col, c)}</th>)}</tr></thead>
                <tbody>{rows.map((r) => <tr key={r}><th>{lab(row, r)}</th>{cols.map((c) => { const x = at(r, c); return <td key={c}>{x ? <button type="button" className="at-cell" data-n={x.n} style={{ background: heat(x.acc), opacity: x.n < 5 ? 0.45 : 1 }} aria-pressed={sel === `${r}|${c}`} aria-label={`${lab(row, r)}, ${lab(col, c)}: ${Math.round(x.acc * 100)} percent over ${x.n}`} onClick={() => setSel(`${r}|${c}`)}>{Math.round(x.acc * 100)}</button> : <span className="at-none">·</span>}</td>; })}</tr>)}</tbody></table></div>}
            <p className="gt-note">Dim cells have fewer than 5 tasks. Overall {Math.round((tot / recs.length) * 100)}% over {recs.length} tasks.</p>
            {s && <p id="at-detail" className="gt-result" role="status">{lab(row, s.row)} / {lab(col, s.col)}: {s.ok} of {s.n} right ({Math.round(s.acc * 100)}%), 95% confidence floor {Math.round(s.low * 100)}%.</p>}
        </section>
        <aside className="gt-side"><section className="gt-card">
            <h3>Weakest cells</h3>
            <p className="gt-note">Ranked by confidence floor, so 1 of 1 never makes the list. Cells need 5 tasks.</p>
            {weak.length ? weak.map((c) => <p key={c.row + c.col} className="pf-line at-weak">{lab(row, c.row)} / {lab(col, c.col)}: {c.ok}/{c.n} ({Math.round(c.acc * 100)}%)</p>) : <p className="gt-hint">Not enough tasks per cell.</p>}
            <div className="gt-row"><button type="button" id="at-csv" className="gt-btn" onClick={() => downloadText('kestrel-atlas.csv', toCsv(cs), 'text/csv')}>Download CSV</button>
                {imp && <button type="button" className="gt-btn" onClick={() => { setImp(null); setSrc('sim-mid'); try { localStorage.removeItem(IMP); } catch { /* private mode */ } }}>Remove import</button>}</div>
        </section></aside>
    </div>;
}
