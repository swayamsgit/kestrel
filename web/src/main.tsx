import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CHARTS, CHART_LABEL, PROFILES, TEMPLATES, draw, fmtAnswer, isCorrect, makeTask, randomPrior, rng, simulate, verify, type ChartType, type Task } from './gen';
import { ChartView, optionsFor } from './chart';
import { PY } from './results';
import { csvFor, downloadBlob, downloadText, evalPackJsonl, jsonlFor, pngFor, runnerPy, zipStore } from './xport';
import './app.css';

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
type Tab = 'studio' | 'factory' | 'bench' | 'data' | 'stats' | 'about';

function Logo() {
    return <svg className="gt-logo" width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <defs><linearGradient id="kg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3ddc97" /><stop offset="1" stopColor="#1d9e6c" /></linearGradient></defs>
        <rect className="kl-bg" width="34" height="34" rx="9" fill="url(#kg)" />
        <rect className="kl-el" x="7" y="18" width="4.6" height="9" rx="1.2" fill="#05271a" />
        <rect className="kl-el" x="14.7" y="12" width="4.6" height="15" rx="1.2" fill="#05271a" />
        <rect className="kl-el" x="22.4" y="7" width="4.6" height="20" rx="1.2" fill="#05271a" opacity=".82" />
        <path className="kl-el2" d="M6.5 9.5l2.6 2.6L13.5 7" fill="none" stroke="#05271a" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>;
}

function hashTask(): { seed: number; chart: ChartType; diff: 1 | 2 | 3 } | null {
    const m = /^#(\d+)\/([a-z_]+)\/([123])$/.exec(window.location.hash);
    if (!m) return null;
    const chart = m[2] as ChartType;
    if (!CHARTS.includes(chart)) return null;
    return { seed: Number(m[1]), chart, diff: Number(m[3]) as 1 | 2 | 3 };
}

function Studio() {
    const shared = useMemo(hashTask, []);
    const [chart, setChart] = useState<ChartType | 'any'>(shared ? shared.chart : 'bar');
    const [diff, setDiff] = useState<1 | 2 | 3>(shared ? shared.diff : 2);
    const [seed, setSeed] = useState(shared ? shared.seed : 7);
    const [picked, setPicked] = useState<string | null>(null);
    const [num, setNum] = useState('');
    const [done, setDone] = useState<null | boolean>(null);
    const [stats, setStats] = useState({ n: 0, ok: 0, streak: 0, best: 0, time: 0 });
    const [byChart, setByChart] = useState<Record<string, [number, number]>>({});
    const [log, setLog] = useState<{ id: string; chart: ChartType; ok: boolean }[]>([]);
    const [showData, setShowData] = useState(false);
    const [copied, setCopied] = useState(false);
    const [sprint, setSprint] = useState<null | { left: number; n: number; ok: number; best: number; streak: number; over: boolean }>(null);
    const [allTime, setAllTime] = useState(() => { try { return JSON.parse(localStorage.getItem('kestrel-alltime') || 'null') || { n: 0, ok: 0, best: 0 }; } catch { return { n: 0, ok: 0, best: 0 }; } });
    const t0 = useRef(Date.now());
    const task = useMemo(() => makeTask(seed, chart === 'any' ? undefined : chart, diff), [seed, chart, diff]);
    const dr = useMemo(() => draw(task), [task]);
    const v = useMemo(() => verify(task, dr), [task, dr]);
    const numeric = task.atype === 'number' || task.atype === 'count';
    const reset = () => { setPicked(null); setNum(''); setDone(null); t0.current = Date.now(); };
    const go = (s: number) => { setSeed(s); reset(); };
    const submit = (given: string | null) => {
        if (done !== null || given === null || given === '') return;
        const ok = isCorrect(task, given);
        const secs = (Date.now() - t0.current) / 1000;
        setDone(ok);
        setStats((s) => ({ n: s.n + 1, ok: s.ok + +ok, streak: ok ? s.streak + 1 : 0, best: ok ? Math.max(s.best, s.streak + 1) : s.best, time: s.time + secs }));
        setByChart((m) => { const c = m[task.chart] || [0, 0]; return { ...m, [task.chart]: [c[0] + +ok, c[1] + 1] }; });
        setLog((l) => [{ id: task.id, chart: task.chart, ok }, ...l].slice(0, 6));
        setAllTime((a) => { const nx = { n: a.n + 1, ok: a.ok + +ok, best: ok ? Math.max(a.best, stats.streak + 1) : a.best }; try { localStorage.setItem('kestrel-alltime', JSON.stringify(nx)); } catch { /* private mode */ } return nx; });
        try { const h = JSON.parse(localStorage.getItem('kestrel-history') || '[]'); h.push({ id: task.id, chart: task.chart, diff: task.diff, skill: task.skill, ok, secs: Math.round(secs), ts: Date.now() }); localStorage.setItem('kestrel-history', JSON.stringify(h.slice(-400))); } catch { /* private mode */ }
        if (sprint && !sprint.over) {
            setSprint((sp) => (sp ? { ...sp, n: sp.n + 1, ok: sp.ok + +ok, streak: ok ? sp.streak + 1 : 0, best: ok ? Math.max(sp.best, sp.streak + 1) : sp.best } : sp));
            setTimeout(() => { setSeed((s) => s + 1); reset(); }, 700);
        }
    };
    const opts = optionsFor(task);
    useEffect(() => {
        const h = (e: KeyboardEvent) => {
            const tg = e.target as HTMLElement;
            if (tg && ['INPUT', 'SELECT', 'TEXTAREA'].includes(tg.tagName)) return;
            if (e.key === 'n' || e.key === 'N') go(seed + 1);
            const k = Number(e.key);
            if (k >= 1 && k <= opts.length && done === null) { setPicked(opts[k - 1]); submit(opts[k - 1]); }
        };
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    });
    useEffect(() => {
        const h = () => { const s = hashTask(); if (s) { setChart(s.chart); setDiff(s.diff); go(s.seed); } };
        window.addEventListener('hashchange', h);
        return () => window.removeEventListener('hashchange', h);
    }, []);
    useEffect(() => {
        if (!sprint || sprint.over) return;
        if (sprint.left <= 0) { setSprint({ ...sprint, over: true }); return; }
        const id = setTimeout(() => setSprint((s) => (s ? { ...s, left: s.left - 1 } : s)), 1000);
        return () => clearTimeout(id);
    }, [sprint]);
    const share = () => {
        const link = `${window.location.origin}${window.location.pathname}#${task.seed}/${task.chart}/${task.diff}`;
        window.history.replaceState(null, '', `#${task.seed}/${task.chart}/${task.diff}`);
        const done2 = () => { setCopied(true); setTimeout(() => setCopied(false), 1600); };
        if (navigator.clipboard) navigator.clipboard.writeText(link).then(done2, done2); else done2();
    };
    const rows = task.chart === 'scatter' ? [] : task.data.categories.map((c, i) => [c, ...Object.keys(task.data.series).map((s) => task.data.series[s][i])]);
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <div className="gt-card-head"><span className="gt-chip">{CHART_LABEL[task.chart]}</span><span className="gt-chip neutral">{['Easy', 'Medium', 'Hard'][task.diff - 1]}</span><span className="gt-chip neutral">{task.skill.replace('_', ' ')}</span>{sprint && !sprint.over && <span className="gt-chip on">sprint {sprint.left}s · {sprint.ok}/{sprint.n}</span>}<span className="gt-id">task {task.id}</span></div>
            <div key={task.id} className="gt-enter"><ChartView t={task} dr={dr} /></div>
            <ol className="gt-pipe" key={'p' + task.id} aria-label="Pipeline">{['Sample data', 'Pick question', 'Compute answer', 'Draw chart', 'Read back'].map((l, i) => <li key={l} style={{ animationDelay: `${i * 140}ms` }}>{l}</li>)}<li className={v.ok ? 'last ok' : 'last no'} style={{ animationDelay: '700ms' }}>{v.ok ? 'Verified' : 'Rejected'}</li></ol>
            <h2 className="gt-q">{task.question}</h2>
            <div className="gt-opts">
                {opts.map((o, oi) => <button key={o} type="button" className="gt-opt" aria-pressed={picked === o} data-state={done !== null && String(task.answer).toLowerCase() === (o === 'Yes' ? 'true' : o === 'No' ? 'false' : o.toLowerCase()) ? 'right' : undefined} disabled={done !== null} onClick={() => { setPicked(o); submit(o); }}><kbd>{oi + 1}</kbd>{o}</button>)}
                {numeric && <form className="gt-numform" onSubmit={(e) => { e.preventDefault(); submit(num); }}>
                    <input inputMode="decimal" placeholder={task.atype === 'count' ? 'Whole number' : 'Number'} value={num} disabled={done !== null} onChange={(e) => setNum(e.target.value)} aria-label="Your answer" />
                    <button type="submit" className="gt-btn" disabled={done !== null || num === ''}>Check</button></form>}
            </div>
            {done === null
                ? <div className="gt-row between"><button type="button" className="gt-link" onClick={() => { setDone(false); }}>Give up and show the answer</button>
                    <button type="button" className="gt-link" onClick={share}>{copied ? 'Link copied' : 'Copy link to this task'}</button></div>
                : <div className={`gt-result ${done ? 'ok' : 'no'}`} role="status">
                    <b>{done ? 'Correct.' : 'The answer is'}</b> {fmtAnswer(task, task.answer)}{task.atype === 'number' ? ` (within ±${task.tol.toFixed(1)} counts)` : ''}
                    <button type="button" className="gt-btn gt-next" onClick={() => go(seed + 1)}>Next task</button></div>}
        </section>
        <aside className="gt-side">
            <section className="gt-card">
                <h3>Generate</h3>
                <label className="gt-field">Chart type
                    <select value={chart} onChange={(e) => { setChart(e.target.value as any); reset(); }}>{CHARTS.map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}<option value="any">Any, by seed</option></select></label>
                <div className="gt-field">Difficulty
                    <div className="gt-seg">{([1, 2, 3] as const).map((k) => <button key={k} type="button" aria-pressed={diff === k} onClick={() => { setDiff(k); reset(); }}>{['Easy', 'Medium', 'Hard'][k - 1]}</button>)}</div></div>
                <label className="gt-field">Seed
                    <span className="gt-seedrow"><input type="number" value={seed} onChange={(e) => go(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
                        <button type="button" className="gt-btn alt" onClick={() => go(Math.floor(Math.random() * 100000))}>Random</button></span></label>
                <p className="gt-hint">Same seed always gives the same task. Keys: 1 to 9 answer, N next task.</p>
            </section>
            <section className="gt-card">
                <h3>Verification <span className={`gt-badge ${v.ok ? 'ok' : 'no'}`}>{v.ok ? 'Verified' : 'Rejected'}</span></h3>
                <p className="gt-hint">A reader sees only the drawn shapes and the axis scale, rebuilds the data and answers again.</p>
                <dl className="gt-dl">
                    <dt>Ground truth</dt><dd>{done !== null ? fmtAnswer(task, task.answer) : 'hidden until you answer'}</dd>
                    <dt>Read from drawing</dt><dd>{done !== null ? fmtAnswer(task, v.recovered) : 'hidden until you answer'}</dd>
                    <dt>Data error</dt><dd>{task.chart === 'scatter' ? `${v.err} points off` : `${v.err.toFixed(3)} ${task.data.unit}`}</dd>
                    <dt>Template</dt><dd>{task.template}</dd><dt>Skill</dt><dd>{task.skill.replace('_', ' ')}</dd>
                </dl>
                {rows.length > 0 && <><button type="button" className="gt-link" onClick={() => setShowData(!showData)}>{showData ? 'Hide' : 'Show'} underlying data</button>
                    {showData && <table className="gt-table"><tbody>{rows.map((r) => <tr key={String(r[0])}>{r.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody></table>}</>}
            </section>
            <section className="gt-card">
                <h3>This session</h3>
                <div className="gt-stats">
                    <div><b>{stats.ok}/{stats.n}</b><span>correct</span></div>
                    <div><b>{stats.n ? pct(stats.ok / stats.n) : '-'}</b><span>accuracy</span></div>
                    <div><b>{stats.best}</b><span>best streak</span></div>
                    <div><b>{stats.n ? `${(stats.time / stats.n).toFixed(0)}s` : '-'}</b><span>avg time</span></div>
                </div>
                {Object.keys(byChart).length > 0 && <div className="gt-bars sess">{Object.entries(byChart).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([c, [ok, n]]) => <div key={c}><span>{CHART_LABEL[c as ChartType]}</span><i><u style={{ width: `${(ok / n) * 100}%` }} /></i><b>{ok}/{n}</b></div>)}</div>}
                {log.length > 0 && <ul className="gt-log">{log.map((e, i) => <li key={e.id + i} className={e.ok ? 'ok' : 'no'}><span>{e.ok ? '✓' : '✗'}</span>{e.id}<em>{CHART_LABEL[e.chart]}</em></li>)}</ul>}
                {allTime.n > 0 && <p className="gt-hint">All time: {allTime.ok}/{allTime.n} correct ({pct(allTime.ok / allTime.n)}), best streak {allTime.best}</p>}
                {(!sprint || sprint.over) && <button type="button" className="gt-btn alt" onClick={() => setSprint({ left: 60, n: 0, ok: 0, best: 0, streak: 0, over: false })}>Start 60s sprint</button>}
                {sprint && sprint.over && <div className="gt-banner ok" role="status">Sprint over: {sprint.ok} of {sprint.n} correct, best streak {sprint.best}</div>}
                {sprint && !sprint.over && <p className="gt-hint">Sprint running: answers auto-advance. {sprint.left}s left.</p>}
            </section>
        </aside>
    </div>;
}

function Factory() {
    const [count, setCount] = useState(60);
    const [chart, setChart] = useState<ChartType | 'any'>('any');
    const [diff, setDiff] = useState<0 | 1 | 2 | 3>(0);
    const [start, setStart] = useState(1000);
    const [busy, setBusy] = useState('');
    const gen = useMemo(() => {
        const out: Task[] = [];
        let rejected = 0;
        for (let i = 0; i < count; i++) {
            const c = chart === 'any' ? CHARTS[i % CHARTS.length] : chart;
            const d = (diff === 0 ? ((i + start) % 3) + 1 : diff) as 1 | 2 | 3;
            const t = makeTask(start + i, c, d);
            if (verify(t, draw(t)).ok) out.push(t); else rejected++;
        }
        return { tasks: out, rejected };
    }, [count, chart, diff, start]);
    const exportZip = async () => {
        setBusy('Rendering PNGs...');
        try {
            const files: { name: string; data: Uint8Array }[] = [];
            for (let i = 0; i < gen.tasks.length; i++) {
                const t = gen.tasks[i];
                setBusy(`Rendering PNGs ${i + 1}/${gen.tasks.length}`);
                const blob = await pngFor(t);
                files.push({ name: `${t.id}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
                if (i % 10 === 9) await new Promise((r) => setTimeout(r, 0));
            }
            setBusy('Packing zip...');
            files.push({ name: 'tasks.jsonl', data: new TextEncoder().encode(jsonlFor(gen.tasks)) });
            downloadBlob('kestrel-dataset.zip', zipStore(files));
        } finally { setBusy(''); }
    };
    const exportEval = async () => {
        setBusy('Rendering PNGs...');
        try {
            const files: { name: string; data: Uint8Array }[] = [];
            for (let i = 0; i < gen.tasks.length; i++) {
                const t = gen.tasks[i];
                setBusy(`Rendering PNGs ${i + 1}/${gen.tasks.length}`);
                const blob = await pngFor(t);
                files.push({ name: `images/${t.id}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
                if (i % 10 === 9) await new Promise((r) => setTimeout(r, 0));
            }
            setBusy('Packing zip...');
            files.push({ name: 'eval.jsonl', data: new TextEncoder().encode(evalPackJsonl(gen.tasks)) });
            files.push({ name: 'tasks.jsonl', data: new TextEncoder().encode(jsonlFor(gen.tasks)) });
            downloadBlob('kestrel-eval-pack.zip', zipStore(files));
        } finally { setBusy(''); }
    };
    return <div className="gt-page">
        <section className="gt-card">
            <h2>Dataset factory</h2>
            <p>Generate a verified task set in one click. Every task is drawn, read back from the drawing, and kept only if both answers agree.</p>
            <div className="gt-row">
                <label className="gt-field inline">Tasks<select value={count} onChange={(e) => setCount(Number(e.target.value))}>{[24, 60, 120, 240].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
                <label className="gt-field inline">Chart<select value={chart} onChange={(e) => setChart(e.target.value as any)}><option value="any">All seven types</option>{CHARTS.map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}</select></label>
                <label className="gt-field inline">Difficulty<select value={diff} onChange={(e) => setDiff(Number(e.target.value) as any)}><option value={0}>Mixed</option><option value={1}>Easy</option><option value={2}>Medium</option><option value={3}>Hard</option></select></label>
                <label className="gt-field inline">First seed<input type="number" value={start} onChange={(e) => setStart(Math.max(0, Math.floor(Number(e.target.value) || 0)))} /></label>
            </div>
            <div className="gt-banner ok">{gen.tasks.length} of {count} tasks verified{gen.rejected ? `, ${gen.rejected} rejected by the read-back check` : ''}</div>
            <div className="gt-row btns">
                <button type="button" className="gt-btn" disabled={!!busy} onClick={() => downloadText('kestrel-tasks.jsonl', jsonlFor(gen.tasks), 'application/jsonl')}>Download JSONL</button>
                <button type="button" className="gt-btn alt" disabled={!!busy} onClick={() => downloadText('kestrel-tasks.csv', csvFor(gen.tasks), 'text/csv')}>Download CSV</button>
                <button type="button" className="gt-btn alt" disabled={!!busy} onClick={exportZip}>{busy || 'Download PNG pack (.zip)'}</button>
                <button type="button" className="gt-btn alt" disabled={!!busy} onClick={exportEval}>{busy || 'Download eval pack (.zip)'}</button>
                <button type="button" className="gt-btn alt" onClick={() => downloadText('kestrel_eval_runner.py', runnerPy(), 'text/x-python')}>Download runner (.py)</button>
            </div>
            <p className="gt-hint">JSONL carries question, ground-truth answer, tolerance, and the underlying data for every task. The PNG zip adds a 1280x800 PNG per task, matching the Python package output. The eval pack is a ready model-benchmarking bundle: images plus eval.jsonl with a ready-made prompt, expected answer and tolerance per task. The runner script scores any OpenAI-compatible vision endpoint against a pack and writes results.json - standard library only.</p>
        </section>
        <div className="gt-grid">{gen.tasks.slice(0, 8).map((t) => <article key={t.id} className="gt-card gt-mini">
            <ChartView t={t} dr={draw(t)} />
            <div className="gt-card-head mini"><span className="gt-chip">{CHART_LABEL[t.chart]}</span><span className="gt-chip neutral">{['Easy', 'Medium', 'Hard'][t.diff - 1]}</span></div>
            <p className="gt-q small">{t.question}</p>
            <p className="gt-ans">Answer: <b>{fmtAnswer(t, t.answer)}</b></p>
        </article>)}</div>
        {count > 8 && <p className="gt-hint centre">Showing 8 of {gen.tasks.length} verified tasks. Exports include the full set.</p>}
    </div>;
}

function Bench() {
    const [n, setN] = useState(300);
    const [res, setRes] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const run = () => {
        setBusy(true);
        setTimeout(() => {
            const tasks: Task[] = [];
            for (let i = 0; i < n; i++) tasks.push(makeTask(1000 + i, CHARTS[i % 7], ((Math.floor(i / 7) % 3) + 1) as 1 | 2 | 3));
            const okTasks = tasks.filter((t) => verify(t, draw(t)).ok).length;
            const r = rng(99);
            const solvers = [...PROFILES.map((p) => ({ name: p.name, f: (t: Task) => simulate(t, p, r) })), { name: 'random-prior', f: (t: Task) => randomPrior(t, r) }];
            const rows = solvers.map((s) => {
                const hit = [0, 0, 0], tot = [0, 0, 0];
                const ch: Record<string, [number, number]> = {};
                tasks.forEach((t) => {
                    tot[t.diff - 1]++; hit[t.diff - 1] += +isCorrect(t, s.f(t));
                    const c = ch[t.chart] || [0, 0]; ch[t.chart] = [c[0] + +isCorrect(t, s.f(t)), c[1] + 1];
                });
                return { name: s.name, byDiff: hit.map((h, i) => h / tot[i]), all: hit.reduce((a, b) => a + b, 0) / n, byChart: ch };
            });
            setRes({ n, ok: okTasks, rows });
            setBusy(false);
        }, 30);
    };
    const resMd = () => {
        if (!res) return;
        const lines = ['# Kestrel benchmark report', '', `In-browser run: ${res.ok} of ${res.n} generated tasks passed the drawing check. Solvers marked sim- are noise models of imperfect reading, not real AI models.`, '', '| Solver | Overall | Easy | Medium | Hard |', '| --- | --- | --- | --- | --- |', ...res.rows.map((r: any) => `| ${r.name} | ${pct(r.all)} | ${r.byDiff.map(pct).join(' | ')} |`), '', 'Generated by Kestrel v3.1 (Innodata AI Hackathon 2026).'];
        downloadText('kestrel-benchmark-report.md', lines.join('\n'), 'text/markdown');
    };
    const resCsv = () => {
        if (!res) return;
        const lines = ['solver,overall,easy,medium,hard', ...res.rows.map((r: any) => [r.name, pct(r.all), ...r.byDiff.map(pct)].join(','))];
        downloadText('kestrel-benchmark.csv', lines.join('\n'), 'text/csv');
    };
    return <div className="gt-page">
        <section className="gt-card">
            <h2>Run a benchmark</h2>
            <p>Generates fresh tasks, checks each against its drawing, and scores the solvers. The three <code>sim-</code> solvers are noise models of imperfect reading, not real AI models.</p>
            <div className="gt-row"><label className="gt-field inline">Tasks<select value={n} onChange={(e) => setN(Number(e.target.value))}>{[150, 300, 700, 1400].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
                <button type="button" className="gt-btn" disabled={busy} onClick={run}>{busy ? 'Running...' : 'Run benchmark'}</button>
                {res && <button type="button" className="gt-btn alt" onClick={resCsv}>Export CSV</button>}
                {res && <button type="button" className="gt-btn alt" onClick={resMd}>Export report (.md)</button>}</div>
            {res && <>
                <div className="gt-banner ok">{res.ok} of {res.n} tasks passed the drawing check</div>
                <Table rows={res.rows.map((r: any) => ({ name: r.name, all: r.all, d: r.byDiff }))} />
                <h3 className="gt-sub">Accuracy by chart type</h3>
                <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>Solver</th>{CHARTS.map((c) => <th key={c}>{CHART_LABEL[c]}</th>)}</tr></thead>
                    <tbody>{res.rows.map((r: any) => <tr key={r.name}><td>{r.name}</td>{CHARTS.map((c) => { const x = r.byChart[c]; return <td key={c}>{x ? pct(x[0] / x[1]) : '-'}</td>; })}</tr>)}</tbody></table></div>
            </>}
        </section>
        <section className="gt-card">
            <h2>Reference run, Python package</h2>
            <p>350 PNG tasks. Classical CV reads the pixels; the rest are simulated profiles.</p>
            <Table rows={Object.keys(PY.overall).map((k) => ({ name: k, all: (PY.overall as any)[k], d: (PY.bydiff as any)[k] }))} />
            <h3 className="gt-sub">Mid-strength reader, by skill</h3>
            <div className="gt-bars">{Object.entries(PY.byskill).sort((a, b) => a[1] - b[1]).map(([k, x]) => <div key={k}><span>{k.replace('_', ' ')}</span><i><u style={{ width: `${x * 100}%` }} /></i><b>{pct(x)}</b></div>)}</div>
        </section>
    </div>;
}

function Table({ rows }: { rows: { name: string; all: number; d: number[] }[] }) {
    return <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>Solver</th><th>Overall</th><th>Easy</th><th>Medium</th><th>Hard</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td><b>{pct(r.all)}</b></td>{r.d.map((x, i) => <td key={i}>{pct(x)}</td>)}</tr>)}</tbody></table></div>;
}

function Data() {
    const [start, setStart] = useState(100);
    const [chart, setChart] = useState<ChartType | 'any'>('any');
    const [diff, setDiff] = useState<0 | 1 | 2 | 3>(0);
    const items = useMemo(() => Array.from({ length: 12 }, (_x, i) => {
        const c = chart === 'any' ? CHARTS[i % 7] : chart;
        const d = (diff === 0 ? ((Math.floor(i / 7) + i) % 3 + 1) : diff) as 1 | 2 | 3;
        const t = makeTask(start + i, c, d);
        return { t, dr: draw(t) };
    }), [start, chart, diff]);
    const jsonl = jsonlFor(items.map((x) => x.t));
    return <div className="gt-page">
        <section className="gt-card"><div className="gt-row between"><div><h2>Sample dataset</h2><p>Twelve tasks, ground truth attached. The Python package writes the full set as PNG plus JSONL.</p></div>
            <div className="gt-row btns"><button type="button" className="gt-btn alt" onClick={() => downloadText('kestrel-sample.jsonl', jsonl, 'application/jsonl')}>Download JSONL</button>
                <button type="button" className="gt-btn" onClick={() => setStart(start + 12)}>Next 12</button></div></div>
            <div className="gt-row">
                <label className="gt-field inline">Chart<select value={chart} onChange={(e) => setChart(e.target.value as any)}><option value="any">All seven types</option>{CHARTS.map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}</select></label>
                <label className="gt-field inline">Difficulty<select value={diff} onChange={(e) => setDiff(Number(e.target.value) as any)}><option value={0}>Mixed</option><option value={1}>Easy</option><option value={2}>Medium</option><option value={3}>Hard</option></select></label>
                <label className="gt-field inline">First seed<input type="number" value={start} onChange={(e) => setStart(Math.max(0, Math.floor(Number(e.target.value) || 0)))} /></label>
            </div></section>
        <div className="gt-grid">{items.map(({ t, dr }) => <article key={t.id} className="gt-card gt-mini"><ChartView t={t} dr={dr} /><p className="gt-q small">{t.question}</p><p className="gt-ans">Answer: <b>{fmtAnswer(t, t.answer)}</b></p></article>)}</div>
        <section className="gt-card"><h3>JSONL for these tasks</h3><textarea readOnly className="gt-code" value={jsonl} rows={8} onFocus={(e) => e.currentTarget.select()} /></section>
    </div>;
}

type HistEntry = { id: string; chart: ChartType; diff: number; skill: string; ok: boolean; secs: number; ts: number };
const loadHist = (): HistEntry[] => { try { return JSON.parse(localStorage.getItem('kestrel-history') || '[]'); } catch { return []; } };

function Stats() {
    const [hist, setHist] = useState<HistEntry[]>(loadHist);
    const n = hist.length, ok = hist.filter((h) => h.ok).length;
    const by = (key: 'chart' | 'diff' | 'skill', label: (v: string) => string) => {
        const m2: Record<string, [number, number]> = {};
        hist.forEach((h) => { const k = String(h[key]); const c = m2[k] || [0, 0]; m2[k] = [c[0] + +h.ok, c[1] + 1]; });
        return Object.entries(m2).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([k, [o, t]]) => ({ label: label(k), o, t }));
    };
    const exportCsv = () => {
        const lines = ['task,chart,difficulty,skill,correct,seconds,when', ...hist.map((h) => [h.id, h.chart, h.diff, h.skill, h.ok ? 1 : 0, h.secs, new Date(h.ts).toISOString()].join(','))];
        downloadText('kestrel-history.csv', lines.join('\n'), 'text/csv');
    };
    const clear = () => { try { localStorage.removeItem('kestrel-history'); localStorage.removeItem('kestrel-alltime'); } catch { /* private mode */ } setHist([]); };
    const ticks = hist.slice(-48);
    return <div className="gt-page">
        <section className="gt-card">
            <h2>Your stats</h2>
            <p>Every answer you give in Studio is stored in this browser only. Nothing leaves the device.</p>
            {n === 0 ? <p className="gt-hint">No answers yet. Solve a few tasks in Studio and come back.</p> : <>
                <div className="gt-stats">
                    <div><b>{ok}/{n}</b><span>correct</span></div>
                    <div><b>{pct(ok / n)}</b><span>accuracy</span></div>
                    <div><b>{(hist.reduce((a, h) => a + h.secs, 0) / n).toFixed(0)}s</b><span>avg time</span></div>
                    <div><b>{hist.filter((h) => h.ok).length > 0 ? Math.max(...hist.map((h) => h.secs)) + 's' : '-'}</b><span>slowest</span></div>
                </div>
                <h3 className="gt-sub">Last {ticks.length} answers</h3>
                <div className="gt-ticks">{ticks.map((h, i) => <i key={i} className={h.ok ? 'ok' : ''} title={`${h.id} · ${h.ok ? 'correct' : 'missed'}`} />)}</div>
                <h3 className="gt-sub">By chart type</h3>
                <div className="gt-bars">{by('chart', (v) => CHART_LABEL[v as ChartType]).map((r) => <div key={r.label}><span>{r.label}</span><i><u style={{ width: `${(r.o / r.t) * 100}%` }} /></i><b>{r.o}/{r.t}</b></div>)}</div>
                <h3 className="gt-sub">By difficulty</h3>
                <div className="gt-bars">{by('diff', (v) => ['Easy', 'Medium', 'Hard'][Number(v) - 1]).map((r) => <div key={r.label}><span>{r.label}</span><i><u style={{ width: `${(r.o / r.t) * 100}%` }} /></i><b>{r.o}/{r.t}</b></div>)}</div>
                <h3 className="gt-sub">By skill</h3>
                <div className="gt-bars">{by('skill', (v) => v.replace('_', ' ')).map((r) => <div key={r.label}><span>{r.label}</span><i><u style={{ width: `${(r.o / r.t) * 100}%` }} /></i><b>{r.o}/{r.t}</b></div>)}</div>
                <h3 className="gt-sub">Recent</h3>
                <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>Task</th><th>Chart</th><th>Difficulty</th><th>Skill</th><th>Result</th><th>Time</th></tr></thead>
                    <tbody>{hist.slice(-12).reverse().map((h, i) => <tr key={h.id + i}><td>{h.id}</td><td>{CHART_LABEL[h.chart]}</td><td>{['Easy', 'Medium', 'Hard'][h.diff - 1]}</td><td>{h.skill.replace('_', ' ')}</td><td>{h.ok ? 'correct' : 'missed'}</td><td>{h.secs}s</td></tr>)}</tbody></table></div>
                <div className="gt-row btns"><button type="button" className="gt-btn alt" onClick={exportCsv}>Export history (CSV)</button>
                    <button type="button" className="gt-link" onClick={clear}>Clear stored stats</button></div>
            </>}
        </section>
    </div>;
}

function About() {
    return <div className="gt-page"><section className="gt-card gt-prose">
        <h2>What Kestrel does</h2>
        <p>Kestrel is a task factory for chart-reading evaluation. It generates charts together with questions whose answers are known, verifies each answer against what is actually drawn, and measures how well a solver reads them. Seven chart types, {TEMPLATES.length} question templates in this app (21 in the Python package), three difficulty levels, and every task is exactly reproducible from a single seed.</p>
        <h3>Pipeline</h3>
        <ol><li>Sample a dataset with margins big enough that the answer is never a near tie.</li><li>Pick a question that fits the chart and compute its answer from the data.</li><li>Draw the chart with a fixed layout, so data maps to pixels exactly.</li><li>Read the drawing back, rebuild the data, answer again. Keep the task only if both answers agree.</li><li>Drop duplicates, then score solvers by chart type, skill and difficulty.</li></ol>
        <h3>Features</h3>
        <ul><li><b>Studio</b> - solve generated tasks live, with per-chart accuracy, streaks, timing, shareable task links, all-time stats and a 60-second sprint mode.</li><li><b>Factory</b> - batch-generate verified datasets and export JSONL, CSV, a zip of chart PNGs, or an eval pack (images plus a prompts JSONL) ready for benchmarking a vision model.</li><li><b>Benchmark</b> - score solver profiles by difficulty, chart type and skill, in the browser or via the Python package, and export the run as CSV or a Markdown report.</li><li><b>Eval runner</b> - a one-file Python script from the Factory tab scores any OpenAI-compatible vision endpoint against an eval pack and writes results.json.</li><li><b>Stats</b> - your answer history stays in the browser: accuracy by chart, difficulty and skill, recent tasks, CSV export.</li><li><b>Reproducible</b> - same seed, same question, answer and PNG bytes, every time.</li></ul>
        <h3>Evidence</h3>
        <ul><li>{PY.n} of {PY.n} tasks pass the pixel round trip; {PY.mut.caught_by_verifier} of {PY.mut.answer_changing_mutations} deliberately altered pictures were rejected.</li><li>Same seed, same question, answer and PNG bytes ({PY.rep.identical_png_bytes} of {PY.rep.n}).</li><li>{PY.div.unique_datasets} unique datasets, near-duplicate rate {pct(PY.dup)}.</li></ul>
        <h3>Built to extend</h3>
        <p>The Python package ships an adapter for any OpenAI-compatible endpoint, so a live vision model can be benchmarked against the same verified task set with one command.</p>
    </section></div>;
}

function App() {
    const [tab, setTab] = useState<Tab>(() => { const q = new URLSearchParams(window.location.search).get('tab'); return (['studio', 'factory', 'bench', 'data', 'stats', 'about'] as Tab[]).includes(q as Tab) ? (q as Tab) : 'studio'; });
    const tabs: [Tab, string][] = [['studio', 'Studio'], ['factory', 'Factory'], ['bench', 'Benchmark'], ['data', 'Samples'], ['stats', 'Stats'], ['about', 'About']];
    return <div className="gt-app">
        <header className="gt-bar">
            <div className="gt-brand"><Logo /><div><b>Kestrel</b><span>Vision benchmark task factory</span></div></div>
            <nav aria-label="Sections">{tabs.map(([k, l]) => <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{l}</button>)}</nav>
        </header>
        <main key={tab} className="gt-fade">{tab === 'studio' ? <Studio /> : tab === 'factory' ? <Factory /> : tab === 'bench' ? <Bench /> : tab === 'data' ? <Data /> : tab === 'stats' ? <Stats /> : <About />}</main>
        <footer className="gt-foot">Kestrel v3.1 &middot; Innodata AI Hackathon 2026 &middot; Runs entirely in your browser</footer>
    </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
