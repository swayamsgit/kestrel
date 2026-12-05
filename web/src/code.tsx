import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CHARTS, CHART_LABEL, draw, fmtAnswer, isCorrect, makeTask, type ChartType, type Task } from './gen';
import { ChartView } from './chart';

// Code section: solve a verified chart task by writing JavaScript against its data.
// Code runs in a Web Worker made from a Blob: no network objects, a hard timeout, no DOM.
const WORKER_SRC = `
const BLOCK = ['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts','indexedDB','caches','BroadcastChannel'];
for (const k of BLOCK) { try { Object.defineProperty(self, k, { value: undefined, configurable: false }); } catch (e) {} }
self.onmessage = (e) => {
  const { code, data, question } = e.data;
  const logs = [];
  const con = { log: (...a) => logs.push(a.map((x) => { try { return typeof x === 'string' ? x : JSON.stringify(x); } catch (_) { return String(x); } }).join(' ')) };
  try {
    const fn = new Function('data', 'question', 'console', '"use strict";\\n' + code);
    const r = fn(data, question, con);
    self.postMessage({ ok: true, result: r === undefined ? null : r, logs });
  } catch (err) { self.postMessage({ ok: false, error: String(err && err.message ? err.message : err), logs }); }
};`;

type Run = { state: 'idle' | 'running' | 'correct' | 'wrong' | 'error' | 'timeout'; result?: any; msg?: string; logs?: string[]; ms?: number };

const HINTS: Record<string, string[]> = {
    extreme: ['Find the largest or smallest number first, then look up its position.', 'data.series is an object of arrays; data.categories holds the labels in the same order.', 'Use Math.max on the array, indexOf to find where it sits, then return data.categories[i].'],
    reading: ['The value is a lookup, not a calculation.', 'Find the index of the category with data.categories.indexOf(name), then read data.series[seriesName][index].', 'Return the number itself.'],
    arithmetic: ['Break it into two lookups and one operation.', 'Pull both values out by index before combining them.', 'Return a number. A small tolerance is allowed for readings.'],
    comparison: ['Look up both values and compare them.', 'Return true or false.', 'return a > b'],
    counting: ['Filter the array, then take its length.', 'values.filter((v) => v > threshold).length', 'Return a whole number.'],
    legend_mapping: ['Series names are the keys of data.series.', 'Object.keys(data.series) lists them. Compare the series at one index or across the whole array.', 'Return the series name as a string.'],
    trend: ['Compare points over time, or take differences between neighbours.', 'For consecutive changes, loop i from 1 and compute v[i] - v[i - 1].', 'Return the label, number or word the question asks for.'],
    ratio: ['A ratio is one value divided by another.', 'Look up both values by index first, then divide.', 'Percentages multiply by 100. Return a plain number.'],
    multi_step: ['Do it in stages: sort, slice, then sum or average.', 'values.slice().sort((a, b) => b - a) gives the values from highest to lowest.', 'Average = sum / length. Compare each value against it.'],
    cross_series: ['Work position by position across the series.', 'Loop over data.categories with an index and compare data.series[a][i] with data.series[b][i].', 'Return the label at the index that wins.'],
};

const starter = (t: Task) => `// data.categories: labels. data.series: { name: [numbers] }. data.points: scatter [x, y] pairs.
// Return the answer (${t.atype === 'boolean' ? 'true or false' : t.atype === 'count' ? 'a whole number' : t.atype === 'number' ? 'a number' : t.atype === 'choice' ? `one of: ${t.options.join(', ')}` : 'a label as a string'}).
const names = Object.keys(data.series);
const values = data.series[names[0]];

return null;
`;

function runWorker(code: string, t: Task, onDone: (r: Run) => void): () => void {
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    const w = new Worker(url);
    const t0 = performance.now();
    const finish = (r: Run) => { clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url); onDone({ ...r, ms: Math.round(performance.now() - t0) }); };
    const timer = setTimeout(() => finish({ state: 'timeout', msg: 'Stopped after 2 seconds. Check for an endless loop.' }), 2000);
    w.onmessage = (e) => {
        const m = e.data;
        if (!m.ok) return finish({ state: 'error', msg: m.error, logs: m.logs });
        finish({ state: isCorrect(t, m.result) ? 'correct' : 'wrong', result: m.result, logs: m.logs });
    };
    w.onerror = (e) => finish({ state: 'error', msg: e.message || 'Script error' });
    const dataCopy = JSON.parse(JSON.stringify(t.data));
    w.postMessage({ code, data: dataCopy, question: t.question });
    return () => { clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url); };
}

export function CodeLab() {
    const [seed, setSeed] = useState(() => 400 + Math.floor(Math.random() * 400));
    const [chart, setChart] = useState<ChartType>('bar');
    const [diff, setDiff] = useState<1 | 2 | 3 | 4>(2);
    const task = useMemo(() => makeTask(seed, chart, diff), [seed, chart, diff]);
    const dr = useMemo(() => draw(task), [task]);
    const [code, setCode] = useState(() => starter(task));
    const [run, setRun] = useState<Run>({ state: 'idle' });
    const [hints, setHints] = useState(0);
    const [gaveUp, setGaveUp] = useState(false);
    const [solved, setSolved] = useState<number>(() => { try { return Number(localStorage.getItem('kestrel-code-solved') || 0); } catch { return 0; } });
    const stop = useRef<null | (() => void)>(null);
    const ta = useRef<HTMLTextAreaElement>(null);
    useEffect(() => { stop.current?.(); setCode(starter(task)); setRun({ state: 'idle' }); setHints(0); setGaveUp(false); }, [task]);
    useEffect(() => () => stop.current?.(), []);
    const go = () => {
        stop.current?.(); setRun({ state: 'running' });
        stop.current = runWorker(code, task, (r) => {
            setRun(r);
            if (r.state === 'correct') setSolved((n) => { const v = n + 1; try { localStorage.setItem('kestrel-code-solved', String(v)); } catch { /* private mode */ } return v; });
        });
    };
    const hintList = HINTS[task.skill] ?? HINTS.extreme;
    const show = run.state === 'correct' || run.state === 'wrong' || gaveUp;
    const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Tab') { e.preventDefault(); const el = e.currentTarget, s = el.selectionStart, en = el.selectionEnd; const v = el.value.slice(0, s) + '  ' + el.value.slice(en); setCode(v); requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = s + 2; }); }
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); go(); }
    };
    const banner = run.state === 'correct' ? <div className="gt-banner ok">Correct. Your code returned {fmtAnswer(task, run.result)} in {run.ms} ms. Solved so far: {solved}.</div>
        : run.state === 'wrong' ? <div className="gt-banner no">Not quite. Your code returned {typeof run.result === 'object' ? JSON.stringify(run.result) : String(run.result)}. Check the question and try again.</div>
        : run.state === 'error' ? <div className="gt-banner no">Error: {run.msg}</div>
        : run.state === 'timeout' ? <div className="gt-banner no">{run.msg}</div> : null;
    return <div className="gt-page">
        <section className="gt-card">
            <div className="gt-row between"><div><h2>Code</h2><p>Write JavaScript that computes the answer from the chart data. It runs in an isolated worker with no network and a 2 second limit, and is checked against the verified answer.</p></div>
                <span className="gt-badge neutral">{solved} solved</span></div>
            <div className="gt-row">
                <label className="gt-field inline">Chart<select value={chart} onChange={(e) => setChart(e.target.value as ChartType)}>{CHARTS.filter((c) => c !== 'scatter' || true).map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}</select></label>
                <label className="gt-field inline">Difficulty<select value={diff} onChange={(e) => setDiff(Number(e.target.value) as 1 | 2 | 3 | 4)}><option value={1}>Easy</option><option value={2}>Medium</option><option value={3}>Hard</option><option value={4}>Expert</option></select></label>
                <button type="button" className="gt-btn alt" onClick={() => setSeed(Math.floor(Math.random() * 100000))}>New task</button>
            </div>
        </section>
        <div className="gt-code-grid">
            <section className="gt-card">
                <div className="gt-card-head"><span className="gt-chip">{CHART_LABEL[task.chart]}</span><span className="gt-chip neutral">{['Easy', 'Medium', 'Hard', 'Expert'][task.diff - 1]}</span><span className="gt-chip neutral">{task.skill.replace('_', ' ')}</span></div>
                <ChartView t={task} dr={dr} />
                <h3 className="gt-q">{task.question}</h3>
                {task.options.length > 0 && <p className="gt-hint">Valid answers: {task.options.join(', ')}</p>}
                <details className="gt-det"><summary>Show the data your code receives</summary>
                    <textarea readOnly className="gt-code" rows={8} value={JSON.stringify(task.chart === 'scatter' ? { points: task.data.points } : { categories: task.data.categories, series: task.data.series, unit: task.data.unit }, null, 1)} /></details>
            </section>
            <section className="gt-card">
                <h3>Your code</h3>
                <textarea ref={ta} className="gt-code gt-editor" spellCheck={false} aria-label="JavaScript editor" rows={14} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={onKey} />
                <div className="gt-row btns">
                    <button type="button" className="gt-btn" onClick={go} disabled={run.state === 'running'}>{run.state === 'running' ? 'Running...' : 'Run code'}</button>
                    <button type="button" className="gt-btn alt" onClick={() => setHints(Math.min(3, hints + 1))} disabled={hints >= 3}>Hint ({hints}/3)</button>
                    <button type="button" className="gt-btn alt" onClick={() => setCode(starter(task))}>Reset</button>
                    <button type="button" className="gt-btn alt" onClick={() => setGaveUp(true)}>Reveal answer</button>
                </div>
                <p className="gt-hint">Run with Ctrl or Cmd + Enter. Tab indents.</p>
                {banner}
                {run.logs && run.logs.length > 0 && <pre className="gt-log">{run.logs.join('\n')}</pre>}
                {hints > 0 && <ol className="gt-hints">{hintList.slice(0, hints).map((h, i) => <li key={i}>{h}</li>)}</ol>}
                <dl className="gt-dl"><dt>Verified answer</dt><dd>{show ? fmtAnswer(task, task.answer) : 'hidden until you run or reveal'}</dd></dl>
            </section>
        </div>
    </div>;
}
