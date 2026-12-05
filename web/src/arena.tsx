import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChartView, optionsFor } from './chart';
import { CHARTS_ALL, CHART_LABEL, draw, fmtAnswer, isCorrect, verify, type ChartType, type Task } from './gen';
import { addMistake, BASE_D, calibration, calibrationVerdict, CONFS, eloUpdate, EXAM_SIZE, examCode, examTasks, gradeFor, nextDue, pickDiff, reviewAnswer, rkey, safeTask, simScores, tierName, type RItem } from './arenacore';
import { downloadBlob } from './xport';
import { logHist } from './insights';

type Mode = 'rated' | 'calib' | 'exam' | 'review';
const MODES: [Mode, string][] = [['rated', 'Rated'], ['calib', 'Calibrate'], ['exam', 'Exam'], ['review', 'Review']];
const ld = <T,>(k: string, d: T): T => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch { return d; } };
const sv = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
export const examHash = () => { const m = /^#exam=(\d{6})$/.exec(window.location.hash); return m ? Number(m[1]) : null; };
const mkInfo = (t: Task) => ({ seed: t.seed, chart: t.chart, diff: t.diff as number, real: !!t.src });
export function logMistake(t: Task) { if (t.seed < 0) return; const tick = ld('kestrel-rtick', 0); sv('kestrel-review', addMistake(ld<RItem[]>('kestrel-review', []), mkInfo(t), tick)); }

// One task: chart, question, answer controls. Calls onDone once with the result.
export function TaskCard({ task, onDone, locked, hideResult }: { task: Task; onDone: (ok: boolean, secs: number) => void; locked?: boolean; hideResult?: boolean }) {
    const [picked, setPicked] = useState<string | null>(null);
    const [num, setNum] = useState('');
    const [done, setDone] = useState<null | boolean>(null);
    const t0 = useRef(Date.now());
    const dr = useMemo(() => draw(task), [task]);
    const v = useMemo(() => verify(task, dr), [task, dr]);
    useEffect(() => { setPicked(null); setNum(''); setDone(null); t0.current = Date.now(); }, [task.id, task.seed]);
    const numeric = task.atype === 'number' || task.atype === 'count';
    const opts = numeric ? [] : optionsFor(task);
    const submit = (g: string) => { if (done !== null || locked || g === '') return; const ok = isCorrect(task, g); setDone(ok); if (task.seed >= 0) logHist(task, ok, (Date.now() - t0.current) / 1000); onDone(ok, (Date.now() - t0.current) / 1000); };
    useEffect(() => {
        const h = (e: KeyboardEvent) => { const tg = e.target as HTMLElement; if (tg && ['INPUT', 'SELECT', 'TEXTAREA'].includes(tg.tagName)) return; const k = Number(e.key); if (k >= 1 && k <= opts.length && done === null && !locked) { setPicked(opts[k - 1]); submit(opts[k - 1]); } };
        window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
    });
    return <div>
        <div className="gt-card-head"><span className="gt-chip">{CHART_LABEL[task.chart]}</span><span className="gt-chip neutral">{['Easy', 'Medium', 'Hard', 'Expert'][task.diff - 1]}</span><span className="gt-chip neutral">{task.skill.replace('_', ' ')}</span><span className={`gt-badge ${v.ok ? 'ok' : 'no'}`}>{v.ok ? 'Verified' : 'Rejected'}</span></div>
        <div key={task.id} className="gt-enter"><ChartView t={task} dr={dr} /></div>
        <h2 className="gt-q">{task.question}</h2>
        <div className="gt-opts">
            {opts.map((o, oi) => <button key={o} type="button" className="gt-opt" aria-pressed={picked === o} data-state={done !== null && !hideResult && isCorrect(task, o) ? 'right' : undefined} disabled={done !== null || locked} onClick={() => { setPicked(o); submit(o); }}><kbd>{oi + 1}</kbd>{o}</button>)}
            {numeric && <form className="gt-numform" onSubmit={(e) => { e.preventDefault(); submit(num); }}>
                <input inputMode="decimal" placeholder={task.atype === 'count' ? 'Whole number' : 'Number'} value={num} disabled={done !== null || locked} onChange={(e) => setNum(e.target.value)} aria-label="Your answer" />
                <button type="submit" className="gt-btn" disabled={done !== null || locked || num === ''}>Check</button></form>}
        </div>
        {done !== null && !hideResult && <div className={`gt-result ${done ? 'ok' : 'no'}`} role="status"><b>{done ? 'Correct.' : 'The answer is'}</b> {fmtAnswer(task, task.answer)}{task.atype === 'number' ? ` (within ±${task.tol.toFixed(1)})` : ''}</div>}
        {done !== null && hideResult && <div className="gt-result" role="status">Answer recorded.</div>}
    </div>;
}

function Spark({ pts }: { pts: number[] }) {
    if (pts.length < 2) return <p className="gt-hint">Play a few tasks to draw your rating curve.</p>;
    const lo = Math.min(...pts) - 10, hi = Math.max(...pts) + 10, W = 300, H = 70;
    return <svg viewBox={`0 0 ${W} ${H}`} className="ar-spark" role="img" aria-label="Rating history"><polyline fill="none" stroke="#ffb000" strokeWidth={2} points={pts.map((p, i) => `${(i / (pts.length - 1)) * W},${H - ((p - lo) / (hi - lo)) * H}`).join(' ')} /></svg>;
}

// ---------------------------------------------------------------- rated
function Rated() {
    const [st, setSt] = useState(() => ld('kestrel-elo', { r: 1000, peak: 1000, n: 0, hist: [1000] as number[] }));
    const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 90000));
    const [last, setLast] = useState<{ ok: boolean; d: number } | null>(null);
    const diff = pickDiff(st.r);
    const ci = useMemo(() => CHARTS_ALL[seed % CHARTS_ALL.length] as ChartType, [seed]);
    const task = useMemo(() => safeTask(seed, ci, diff), [seed, ci, diff]);
    const done = useRef(false);
    useEffect(() => { done.current = false; }, [seed]);
    const onDone = (ok: boolean) => {
        if (done.current) return; done.current = true;
        const d = BASE_D[task.diff], nr = eloUpdate(st.r, d, ok);
        const nx = { r: nr, peak: Math.max(st.peak, nr), n: st.n + 1, hist: [...st.hist, Math.round(nr)].slice(-80) };
        setSt(nx); sv('kestrel-elo', nx); setLast({ ok, d: nr - st.r });
        if (!ok) logMistake(task);
    };
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <TaskCard task={task} onDone={onDone} />
            {last && <div className="gt-row between"><span id="ar-delta" className={`gt-badge ${last.d >= 0 ? 'ok' : 'no'}`}>{last.d >= 0 ? '+' : ''}{last.d.toFixed(1)} rating</span><button type="button" className="gt-btn gt-next" id="ar-next" onClick={() => { setSeed((s) => s + 7919); setLast(null); }}>Next task</button></div>}
        </section>
        <aside className="gt-side"><section className="gt-card">
            <h3>Your rating</h3>
            <div className="ar-big" id="ar-rating">{Math.round(st.r)}</div>
            <p className="gt-hint">{tierName(st.r)}. Peak {Math.round(st.peak)}, {st.n} rated tasks. Tasks get harder as you improve: a correct answer on a hard task moves you more.</p>
            <Spark pts={st.hist} />
            <button type="button" className="gt-link" onClick={() => { const z = { r: 1000, peak: 1000, n: 0, hist: [1000] }; setSt(z); sv('kestrel-elo', z); }}>Reset rating</button>
        </section></aside>
    </div>;
}

// ---------------------------------------------------------------- calibration
function Calibrate() {
    const [items, setItems] = useState(() => ld<{ conf: number; ok: boolean }[]>('kestrel-calib', []));
    const [conf, setConf] = useState<number | null>(null);
    const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 90000));
    const [answered, setAnswered] = useState(false);
    const task = useMemo(() => safeTask(seed, CHARTS_ALL[seed % CHARTS_ALL.length] as ChartType, (1 + (seed % 3)) as 1 | 2 | 3), [seed]);
    const cal = useMemo(() => calibration(items), [items]);
    const onDone = (ok: boolean) => { if (conf === null) return; const nx = [...items, { conf, ok }].slice(-200); setItems(nx); sv('kestrel-calib', nx); setAnswered(true); if (!ok) logMistake(task); };
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <p className="gt-hint">Say how sure you are first, then answer. A good reader is right about as often as they claim.</p>
            <div className="gt-row" role="group" aria-label="Confidence">{CONFS.map((c) => <button key={c} type="button" className="gt-btn alt" aria-pressed={conf === c} disabled={answered} id={`ar-conf-${c}`} onClick={() => setConf(c)}>{c}% sure</button>)}</div>
            <TaskCard task={task} locked={conf === null || answered} onDone={onDone} />
            {answered && <div className="gt-row between"><span className="gt-hint">Logged at {conf}% confidence.</span><button type="button" className="gt-btn gt-next" id="ar-next" onClick={() => { setSeed((s) => s + 7919); setConf(null); setAnswered(false); }}>Next task</button></div>}
        </section>
        <aside className="gt-side"><section className="gt-card">
            <h3>Calibration</h3>
            <p id="ar-verdict" className="gt-q small">{calibrationVerdict(cal.gap, cal.n)}</p>
            <dl className="gt-dl"><dt>Answered</dt><dd>{cal.n}</dd><dt>Accuracy</dt><dd>{cal.acc.toFixed(0)}%</dd><dt>Mean confidence</dt><dd>{cal.meanConf.toFixed(0)}%</dd><dt>Brier score</dt><dd>{cal.brier.toFixed(3)} (lower is better)</dd></dl>
            <table className="gt-table"><tbody><tr><td>Said</td><td>n</td><td>Right</td></tr>{cal.bins.map((b) => <tr key={b.conf}><td>{b.conf}%</td><td>{b.n}</td><td>{b.acc === null ? '-' : `${b.acc.toFixed(0)}%`}</td></tr>)}</tbody></table>
            <button type="button" className="gt-link" onClick={() => { setItems([]); sv('kestrel-calib', []); }}>Clear</button>
        </section></aside>
    </div>;
}

// ---------------------------------------------------------------- exam
async function certificate(name: string, code: number, score: number, secs: number): Promise<Blob> {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 800;
    const x = c.getContext('2d')!;
    x.fillStyle = '#0b0b0b'; x.fillRect(0, 0, 1200, 800);
    x.strokeStyle = '#ffb000'; x.lineWidth = 4; x.strokeRect(30, 30, 1140, 740); x.lineWidth = 1; x.strokeRect(44, 44, 1112, 712);
    x.textAlign = 'center'; x.fillStyle = '#ffb000'; x.font = '600 26px monospace'; x.fillText('// KESTREL', 600, 120);
    x.fillStyle = '#f5efe4'; x.font = '700 54px monospace'; x.fillText('Certificate of Chart Reading', 600, 220);
    x.font = '24px monospace'; x.fillStyle = '#a8a094'; x.fillText('awarded to', 600, 290);
    x.fillStyle = '#ffffff'; x.font = '700 60px monospace'; x.fillText(name || 'Anonymous reader', 600, 370);
    x.fillStyle = '#ffb000'; x.font = '700 90px monospace'; x.fillText(`${score}/${EXAM_SIZE}  ${gradeFor(score)}`, 600, 500);
    x.fillStyle = '#a8a094'; x.font = '22px monospace';
    x.fillText(`Exam #${code}  |  ${Math.round(secs)} seconds  |  ${new Date().toISOString().slice(0, 10)}`, 600, 560);
    x.fillText('Every chart in this exam was verified by read-back before it was asked.', 600, 610);
    let h = 5381; for (const ch of `${name}|${code}|${score}`) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
    x.fillStyle = '#6f685c'; x.font = '18px monospace'; x.fillText(`reference ${h.toString(16).padStart(8, '0')}  |  kestrel-vtf.pages.dev/#exam=${code}`, 600, 700);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
}

function Exam() {
    const [code, setCode] = useState<number>(() => examHash() ?? examCode());
    const [phase, setPhase] = useState<'start' | 'run' | 'end'>('start');
    const [i, setI] = useState(0);
    const [res, setRes] = useState<{ ok: boolean; secs: number }[]>([]);
    const [left, setLeft] = useState(600);
    const [name, setName] = useState(() => ld('kestrel-name', ''));
    const [copied, setCopied] = useState(false);
    const tasks = useMemo(() => examTasks(code), [code]);
    const [answered, setAnswered] = useState(false);
    useEffect(() => { if (phase !== 'run') return; if (left <= 0) { setPhase('end'); return; } const id = setTimeout(() => setLeft((l) => l - 1), 1000); return () => clearTimeout(id); }, [phase, left]);
    const onDone = (ok: boolean, secs: number) => { setRes((r) => [...r, { ok, secs }]); setAnswered(true); if (!ok) logMistake(tasks[i]); };
    const next = () => { if (i + 1 >= EXAM_SIZE) setPhase('end'); else { setI(i + 1); setAnswered(false); } };
    const score = res.filter((r) => r.ok).length, total = res.reduce((a, r) => a + r.secs, 0);
    const sims = useMemo(() => (phase === 'end' ? simScores(code) : {}), [phase, code]);
    const bySkill = useMemo(() => { const m: Record<string, [number, number]> = {}; res.forEach((r, k) => { const s = tasks[k].skill; const c = m[s] || [0, 0]; m[s] = [c[0] + +r.ok, c[1] + 1]; }); return Object.entries(m); }, [res, tasks]);
    if (phase === 'start') return <div className="gt-page"><section className="gt-card">
        <h2>Exam</h2>
        <p>Ten charts from easy to expert, ten minutes, no feedback until the end. The same exam number always gives the same ten tasks, so you can share it and compare scores.</p>
        <div className="gt-row"><label className="gt-field inline">Exam number<input type="number" id="ar-code" value={code} onChange={(e) => setCode(Math.max(0, Math.floor(Number(e.target.value) || 0)))} /></label>
            <button type="button" className="gt-btn alt" onClick={() => setCode(examCode())}>New exam</button>
            <button type="button" className="gt-btn" id="ar-start" onClick={() => { setPhase('run'); setI(0); setRes([]); setLeft(600); setAnswered(false); }}>Start</button></div>
    </section></div>;
    if (phase === 'run') return <div className="gt-page"><section className="gt-card">
        <div className="gt-row between"><span className="gt-chip on">Question {i + 1} of {EXAM_SIZE}</span><span className="gt-chip neutral" id="ar-timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span></div>
        <TaskCard key={tasks[i].id + i} task={tasks[i]} onDone={onDone} hideResult />
        {answered && <div className="gt-row"><button type="button" className="gt-btn gt-next" id="ar-next" onClick={next}>{i + 1 >= EXAM_SIZE ? 'Finish' : 'Next'}</button></div>}
    </section></div>;
    const retake = `${window.location.origin}${window.location.pathname}#exam=${code}`;
    return <div className="gt-page"><section className="gt-card" id="ar-report">
        <h2>Report card</h2>
        <div className="ar-big">{score}/{EXAM_SIZE} <span className="ar-grade">{gradeFor(score)}</span></div>
        <p className="gt-hint">Exam #{code}, {Math.round(total)} seconds answering. Simulated solver profiles on this exam (not real models): {Object.entries(sims).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}.</p>
        <table className="gt-table"><tbody>{bySkill.map(([s, [o, n]]) => <tr key={s}><td>{s.replace('_', ' ')}</td><td>{o}/{n}</td></tr>)}</tbody></table>
        <div className="gt-row"><label className="gt-field inline">Name on certificate<input value={name} onChange={(e) => { setName(e.target.value); sv('kestrel-name', e.target.value); }} /></label>
            <button type="button" className="gt-btn" id="ar-cert" onClick={async () => downloadBlob(`kestrel-certificate-${code}.png`, await certificate(name.trim(), code, score, total))}>Download certificate (PNG)</button>
            <button type="button" className="gt-btn alt" onClick={() => { const d = () => { setCopied(true); setTimeout(() => setCopied(false), 1600); }; if (navigator.clipboard) navigator.clipboard.writeText(retake).then(d, d); else d(); }}>{copied ? 'Link copied' : 'Copy exam link'}</button>
            <button type="button" className="gt-btn alt" onClick={() => { setPhase('start'); setCode(examCode()); }}>New exam</button></div>
        <h3>Answers</h3>
        <ol className="gt-hint">{tasks.map((t, k) => <li key={k}>{res[k] ? (res[k].ok ? 'Correct' : 'Missed') : 'Unanswered'}: {t.question} <b>{fmtAnswer(t, t.answer)}</b></li>)}</ol>
    </section></div>;
}

// ---------------------------------------------------------------- review
function Review() {
    const [items, setItems] = useState(() => ld<RItem[]>('kestrel-review', []));
    const [tick, setTick] = useState(() => ld('kestrel-rtick', 0));
    const [force, setForce] = useState(false);
    const [answered, setAnswered] = useState(false);
    const cur = useMemo(() => nextDue(items, tick) ?? (force ? [...items].sort((a, b) => a.due - b.due)[0] ?? null : null), [items, tick, force, answered]);
    const task = useMemo(() => (cur ? safeTask(cur.seed, cur.chart, cur.diff as 1 | 2 | 3 | 4) : null), [cur?.seed, cur?.chart, cur?.diff]);
    const onDone = (ok: boolean) => { if (!cur) return; const t2 = tick + 1; const nx = reviewAnswer(items, cur, ok, t2); setItems(nx); setTick(t2); sv('kestrel-review', nx); sv('kestrel-rtick', t2); setAnswered(true); };
    if (!items.length) return <div className="gt-page"><section className="gt-card"><h2>Review</h2><p id="ar-empty">No mistakes saved yet. Anything you miss in Studio, Rated, Calibrate or Exam lands here, and comes back a few tasks later until you get it right four times.</p></section></div>;
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            {task && cur ? <><TaskCard key={rkey(cur) + tick} task={task} onDone={onDone} />
                {answered && <div className="gt-row"><button type="button" className="gt-btn gt-next" id="ar-next" onClick={() => { setAnswered(false); setForce(false); }}>Next</button></div>}</>
                : <><h2>Nothing due right now</h2><p>Do a few more tasks and the saved ones come back. Or practice them now.</p><button type="button" className="gt-btn" id="ar-force" onClick={() => setForce(true)}>Practice anyway</button></>}
        </section>
        <aside className="gt-side"><section className="gt-card"><h3>Saved mistakes</h3><div className="ar-big" id="ar-count">{items.length}</div>
            <p className="gt-hint">Each comes back after a few tasks and leaves after four correct answers in a row. A miss sends it back to the start.</p>
            <button type="button" className="gt-link" onClick={() => { setItems([]); sv('kestrel-review', []); }}>Clear all</button></section></aside>
    </div>;
}

export function Arena() {
    const [mode, setMode] = useState<Mode>(() => (examHash() ? 'exam' : 'rated'));
    return <div>
        <div className="gt-row ar-modes"><div className="gt-seg" role="tablist" aria-label="Arena mode">{MODES.map(([k, l]) => <button key={k} type="button" id={`ar-m-${k}`} aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}</div></div>
        {mode === 'rated' ? <Rated /> : mode === 'calib' ? <Calibrate /> : mode === 'exam' ? <Exam /> : <Review />}
    </div>;
}
