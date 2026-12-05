import React, { useEffect, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChartView } from './chart';
import { Chart3D } from './chart3d';
import { answerFrom, bs, CHART_LABEL, CHARTS_ALL, draw, fmtAnswer, isCorrect, readBack, rng, TEMPLATES, type ChartType, type Data, type Task } from './gen';
import { draw3, KIND3_LABEL, readBack3, type Kind3 } from './gen3d';
import { downloadBlob, downloadText } from './xport';

type Form = ChartType | Kind3;
const ALL3: Kind3[] = ['bar3d', 'pie3d', 'surface'];
export const FORMS: Form[] = [...CHARTS_ALL, ...ALL3];
const label = (f: Form) => (ALL3.includes(f as Kind3) ? KIND3_LABEL[f as Kind3] : CHART_LABEL[f as ChartType]);
const baseOf = (f: Form): ChartType => (f === 'bar3d' || f === 'surface' ? 'grouped_bar' : f === 'pie3d' ? 'pie' : bs(f as ChartType));

const PRESETS: { name: string; form: Form; title: string; unit: string; csv: string }[] = [
    { name: 'Quarterly revenue by product', form: 'grouped_bar', title: 'Quarterly revenue', unit: 'k USD', csv: 'Quarter,Alpha,Bravo,Cedar\nQ1,42,35,28\nQ2,55,41,33\nQ3,61,52,30\nQ4,74,58,45' },
    { name: 'Market share', form: 'pie', title: 'Browser share', unit: '%', csv: 'Browser,Share\nChrome,64\nSafari,19\nEdge,6\nFirefox,3\nOther,8' },
    { name: 'Monthly users (trend)', form: 'line', title: 'Monthly active users', unit: 'k', csv: 'Month,Web,Mobile\nJan,12,8\nFeb,14,11\nMar,13,15\nApr,18,19\nMay,21,26\nJun,24,31' },
    { name: 'Heat map as a 3D surface', form: 'surface', title: 'Sensor grid reading', unit: 'units', csv: 'Col,R1,R2,R3,R4\nC1,12,18,25,20\nC2,20,33,48,30\nC3,28,55,72,41\nC4,22,40,58,35\nC5,15,24,32,22' },
    { name: 'Study hours vs score (scatter)', form: 'scatter', title: 'Study hours vs exam score', unit: '', csv: 'Hours,Score\n1,42\n2,48\n2.5,55\n3,58\n4,66\n4.5,70\n5,74\n6,81\n7,86\n7.5,90' },
];

export type BState = { form: Form; title: string; unit: string; csv: string; labels: boolean; palette: number; qid: string };
const DEFAULT: BState = { form: PRESETS[0].form, title: PRESETS[0].title, unit: PRESETS[0].unit, csv: PRESETS[0].csv, labels: true, palette: 0, qid: '' };

export function encodeState(s: BState): string { return btoa(unescape(encodeURIComponent(JSON.stringify(s)))); }
export function decodeState(h: string): BState | null {
    try { const o = JSON.parse(decodeURIComponent(escape(atob(h)))); if (FORMS.includes(o.form) && typeof o.csv === 'string') return { ...DEFAULT, ...o }; } catch { /* bad link */ }
    return null;
}
export function builderHash(): BState | null { const m = /^#b=(.+)$/.exec(window.location.hash); return m ? decodeState(m[1]) : null; }

// ---- parsing: first row is a header when its other cells are not numbers
export function parseTable(csv: string): { header: string[]; rows: string[][]; err?: string } {
    const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return { header: [], rows: [], err: 'Enter a header row and at least one data row.' };
    const delim = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
    const cells = lines.map((l) => l.split(delim).map((c) => c.trim()));
    const w = cells[0].length;
    if (w < 2) return { header: [], rows: [], err: 'Each row needs a name and at least one number, separated by commas or tabs.' };
    if (cells.some((r) => r.length !== w)) return { header: [], rows: [], err: `Every row must have ${w} columns.` };
    const headerIsText = cells[0].slice(1).some((c) => c !== '' && !Number.isFinite(Number(c)));
    const header = headerIsText ? cells[0] : ['Name', ...cells[0].slice(1).map((_c, i) => `Series ${i + 1}`)];
    return { header, rows: headerIsText ? cells.slice(1) : cells };
}

export function buildData(s: BState): { data: Data | null; err: string } {
    const t = parseTable(s.csv);
    if (t.err) return { data: null, err: t.err };
    const nums = t.rows.map((r) => r.slice(1).map(Number));
    if (nums.flat().some((x) => !Number.isFinite(x))) return { data: null, err: 'All values must be numbers.' };
    if (nums.flat().some((x) => x < 0)) return { data: null, err: 'Values must be zero or more.' };
    if (t.rows.length > 12) return { data: null, err: 'Use at most 12 rows.' };
    if (s.form === 'scatter') {
        if (t.header.length !== 2) return { data: null, err: 'A scatter chart needs exactly two number columns: x and y.' };
        if (t.rows.length < 6) return { data: null, err: 'Add at least 6 points for a scatter chart.' };
        const pts = t.rows.map((r) => [Number(r[0]), Number(r[1])]);
        if (pts.some((p) => !Number.isFinite(p[0]))) return { data: null, err: 'The first column must be numbers (x values) for a scatter chart.' };
        const mm = (i: number) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))];
        const [x0, x1] = mm(0), [y0, y1] = mm(1);
        if (x1 - x0 < 1e-9 || y1 - y0 < 1e-9) return { data: null, err: 'The points need some spread in both x and y.' };
        const norm = (v: number, lo: number, hi: number) => Math.round((5 + ((v - lo) / (hi - lo)) * 90) * 100) / 100;
        return { data: { categories: [], series: {}, unit: s.unit, points: pts.map((p) => [norm(p[0], x0, x1), norm(p[1], y0, y1)]), xl: `${t.header[0]} (rescaled 0-100)`, yl: `${t.header[1]} (rescaled 0-100)`, mode: '' }, err: '' };
    }
    const series: Record<string, number[]> = {};
    t.header.slice(1).forEach((h, j) => { let name = h || `Series ${j + 1}`; while (series[name]) name += '*'; series[name] = nums.map((r) => r[j]); });
    const names = Object.keys(series);
    if (names.length > 4) return { data: null, err: 'Use at most 4 number columns.' };
    if (t.rows.length < 2) return { data: null, err: 'Use at least 2 rows.' };
    if (new Set(t.rows.map((r) => r[0])).size !== t.rows.length) return { data: null, err: 'Row names must be different from each other.' };
    if (['bar', 'hbar', 'lollipop', 'pie', 'donut', 'pie3d'].includes(s.form) && names.length > 1) {
        // single-series forms use the first number column
        const first = names[0]; Object.keys(series).forEach((k) => { if (k !== first) delete series[k]; });
    }
    if (s.form === 'surface' && (names.length < 2 || t.rows.length < 2)) return { data: null, err: 'A surface needs at least 2 rows and 2 number columns.' };
    if (s.form === 'pie' || s.form === 'donut' || s.form === 'pie3d') { const v = Object.values(series)[0]; if (v.some((x) => x <= 0)) return { data: null, err: 'Pie slices must be above zero.' }; if (v.length > 8) return { data: null, err: 'A pie takes at most 8 slices.' }; }
    return { data: { categories: t.rows.map((r) => r[0]), series, unit: s.unit, points: [], xl: '', yl: '', mode: '' }, err: '' };
}

type Q = { id: string; q: string; p: any; t: (typeof TEMPLATES)[number] };
export function questionsFor(s: BState, data: Data): Q[] {
    const base = baseOf(s.form);
    return TEMPLATES.filter((tp) => tp.charts.includes(base)).map((tp) => { const p = tp.build(rng(7), data, 0.12, base); return p === null ? null : { id: tp.id, q: tp.text(data, p), p, t: tp }; }).filter(Boolean) as Q[];
}

export function taskFor(s: BState, data: Data, q: Q): Task {
    const base = baseOf(s.form);
    const chart = ALL3.includes(s.form as Kind3) ? base : (s.form as ChartType);
    const key = JSON.stringify([s.form, data, q.t.id, q.p]);
    let h = 0; for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
    return { id: 'u' + h.toString(16).padStart(8, '0'), seed: -1, chart, diff: 1, template: q.t.id, skill: q.t.skill, question: q.q, answer: q.t.answer(data, q.p), atype: q.t.atype, tol: q.t.tol ? q.t.tol(data, q.p) : 0, params: q.p, data, style: { labels: s.labels, grid: true, truncate: false, palette: s.palette }, title: s.title || 'My chart', options: q.t.options ?? [] };
}

// The same pipeline as everywhere else: draw, read the drawing back, recompute the answer, compare.
export function verifyUser(s: BState, task: Task) {
    const is3 = ALL3.includes(s.form as Kind3);
    const rec = is3 ? readBack3({ kind: s.form as Kind3, task }, draw3({ kind: s.form as Kind3, task }, { yaw: 32, pitch: 32 })) : readBack(task, draw(task));
    let err = 0; const d = task.data, tc = baseOf(s.form);
    if (tc === 'scatter') err = Math.abs(rec.points.length - d.points.length) + Math.max(0, ...d.points.map((p, i) => Math.max(Math.abs(p[0] - rec.points[i][0]), Math.abs(p[1] - rec.points[i][1]))));
    else if (tc === 'pie') { const nm = Object.keys(d.series)[0], v = d.series[nm], tot = v.reduce((a, b) => a + b, 0) || 1; v.forEach((x, i) => (err = Math.max(err, Math.abs((x / tot) * 100 - rec.series[nm][i]) || 0))); }
    else for (const k of Object.keys(d.series)) d.series[k].forEach((x, i) => (err = Math.max(err, Math.abs(x - rec.series[k][i]) || 0)));
    const pred = answerFrom(task, rec);
    return { ok: isCorrect(task, pred) && err < 1e-6, pred, err };
}

async function svgToPng(svg: string): Promise<Blob> {
    const url = URL.createObjectURL(new Blob([svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" ')], { type: 'image/svg+xml' }));
    try {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
        const c = document.createElement('canvas'); c.width = 1280; c.height = 800;
        const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1280, 800); ctx.drawImage(img, 0, 0, 1280, 800);
        return await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
    } finally { URL.revokeObjectURL(url); }
}

export function Builder({ onPractice }: { onPractice: (t: Task) => void }) {
    const [s, setS] = useState<BState>(() => builderHash() ?? DEFAULT);
    const [yaw, setYaw] = useState(32), [pitch, setPitch] = useState(32);
    const [copied, setCopied] = useState(false);
    const set = (p: Partial<BState>) => setS((o) => ({ ...o, ...p }));
    const built = useMemo(() => buildData(s), [s.csv, s.form, s.unit]);
    const qs = useMemo(() => (built.data ? questionsFor(s, built.data) : []), [built.data, s.form]);
    const q = qs.find((x) => x.id === s.qid) ?? qs[0];
    const task = useMemo(() => (built.data && q ? taskFor(s, built.data, q) : null), [built.data, q, s.title, s.labels, s.palette, s.form]);
    const v = useMemo(() => (task ? verifyUser(s, task) : null), [task, s.form]);
    const is3 = ALL3.includes(s.form as Kind3);
    const t3 = useMemo(() => (task && is3 ? { kind: s.form as Kind3, task } : null), [task, s.form]);
    const dr3 = useMemo(() => (t3 ? draw3(t3, { yaw, pitch }) : null), [t3, yaw, pitch]);
    const dr2 = useMemo(() => (task && !is3 ? draw(task) : null), [task, is3]);
    useEffect(() => { if (v && task) { try { window.history.replaceState(null, '', '#b=' + encodeState(s)); } catch { /* ignore */ } } }, [s, v, task]);
    const svgMarkup = () => (is3 && t3 && dr3 ? renderToStaticMarkup(<Chart3D t3={t3} dr={dr3} canonical />) : task && dr2 ? renderToStaticMarkup(<ChartView t={task} dr={dr2} canonical />) : '');
    const dlPng = async () => { const m = svgMarkup(); if (m) downloadBlob('kestrel-chart.png', await svgToPng(m)); };
    const dlSvg = () => { const m = svgMarkup(); if (m) downloadText('kestrel-chart.svg', m.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" '), 'image/svg+xml'); };
    const share = () => { const link = `${window.location.origin}${window.location.pathname}#b=${encodeState(s)}`; const d2 = () => { setCopied(true); setTimeout(() => setCopied(false), 1600); }; if (navigator.clipboard) navigator.clipboard.writeText(link).then(d2, d2); else d2(); };
    return <div className="gt-page">
        <section className="gt-card">
            <h2>Chart builder</h2>
            <p>Paste or type your own data, pick any chart form (2D or 3D), and Kestrel draws it, reads the drawing back and confirms the answer to a question about it. First row is the header. Column one holds the names, the other columns hold numbers.</p>
            <div className="gt-row">
                <label className="gt-field inline">Chart<select value={s.form} id="bd-form" onChange={(e) => set({ form: e.target.value as Form, qid: '' })}>{FORMS.map((f) => <option key={f} value={f}>{label(f)}</option>)}</select></label>
                <label className="gt-field inline">Title<input value={s.title} onChange={(e) => set({ title: e.target.value })} /></label>
                <label className="gt-field inline">Unit<input value={s.unit} onChange={(e) => set({ unit: e.target.value })} /></label>
                <label className="gt-field inline">Example data<select value="" onChange={(e) => { const p = PRESETS[Number(e.target.value)]; if (p) set({ form: p.form, title: p.title, unit: p.unit, csv: p.csv, qid: '' }); }}><option value="">Load an example...</option>{PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}</select></label>
            </div>
            <label className="gt-field">Data (CSV or tab separated, paste from a spreadsheet)
                <textarea id="bd-csv" className="bd-csv" rows={7} spellCheck={false} value={s.csv} onChange={(e) => set({ csv: e.target.value, qid: '' })} /></label>
            <div className="gt-row">
                <label className="bd-chk"><input type="checkbox" checked={s.labels} onChange={(e) => set({ labels: e.target.checked })} /> Value labels</label>
                <label className="gt-field inline">Palette<select value={s.palette} onChange={(e) => set({ palette: Number(e.target.value) })}><option value={0}>Classic</option><option value={1}>Cool</option><option value={2}>Warm</option></select></label>
                {qs.length > 0 && <label className="gt-field inline">Question<select value={q?.id ?? ''} onChange={(e) => set({ qid: e.target.value })}>{qs.map((o) => <option key={o.id} value={o.id}>{o.q}</option>)}</select></label>}
            </div>
            {built.err && <div className="gt-banner no" id="bd-err">{built.err}</div>}
            {!built.err && !task && <div className="gt-banner no" id="bd-err">No question fits this data yet. Try values that differ more clearly, or another chart form.</div>}
            {task && v && <>
                <div className={`gt-banner ${v.ok ? 'ok' : 'no'}`} id="bd-ver">{v.ok ? <>Verified: the drawing reproduces your data (max error {v.err.toExponential(1)}) and the answer <b>{fmtAnswer(task, task.answer)}</b>.</> : 'Rejected by the read-back check. Adjust the data or pick another form.'}</div>
                <div className="gt-custom-grid">
                    <div>{is3 && t3 && dr3 ? <><Chart3D t3={t3} dr={dr3} /><div className="gt-row"><label className="k3-sl">Yaw <input type="range" min={0} max={359} value={yaw} onChange={(e) => setYaw(Number(e.target.value))} aria-label="Yaw" /></label><label className="k3-sl">Pitch <input type="range" min={12} max={72} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} aria-label="Pitch" /></label></div></> : dr2 ? <ChartView t={task} dr={dr2} /> : null}</div>
                    <div>
                        <p className="gt-q small">{task.question}</p>
                        <dl className="gt-dl">
                            <dt>Answer</dt><dd>{fmtAnswer(task, task.answer)}{task.atype === 'number' ? ` (±${task.tol.toFixed(1)})` : ''}</dd>
                            <dt>Read from drawing</dt><dd>{fmtAnswer(task, v.pred)}</dd>
                            <dt>Skill</dt><dd>{task.skill.replace('_', ' ')}</dd>
                        </dl>
                        <div className="gt-row btns">
                            <button type="button" className="gt-btn" id="bd-png" onClick={dlPng}>Download PNG</button>
                            <button type="button" className="gt-btn alt" id="bd-svg" onClick={dlSvg}>Download SVG</button>
                            <button type="button" className="gt-btn alt" id="bd-link" onClick={share}>{copied ? 'Link copied' : 'Copy link to this chart'}</button>
                            {!is3 && s.form !== 'scatter' && <button type="button" className="gt-btn alt" disabled={!v.ok} onClick={() => onPractice(task)}>Practice in Studio</button>}
                        </div>
                    </div>
                </div>
            </>}
        </section>
    </div>;
}
