import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CHART_LABEL, draw, fmtAnswer, isCorrect, makeTask, rng, type ChartType, type Task } from './gen';
import { ChartView, optionsFor } from './chart';

const THEMES: { id: string; label: string; charts: ChartType[]; real?: boolean }[] = [
    { id: 'all', label: 'All charts', charts: ['bar', 'hbar', 'grouped_bar', 'stacked_bar', 'line', 'pie', 'scatter'] },
    { id: 'bars', label: 'Bars and stacks', charts: ['bar', 'hbar', 'grouped_bar', 'stacked_bar'] },
    { id: 'forms', label: 'New chart forms', charts: ['lollipop', 'area', 'donut'] },
    { id: 'trends', label: 'Lines and trends', charts: ['line'] },
    { id: 'pies', label: 'Pie night', charts: ['pie'] },
    { id: 'scatter', label: 'Scatter hunt', charts: ['scatter'] },
    { id: 'world', label: 'Real world (World Bank)', charts: ['bar', 'hbar', 'grouped_bar', 'line', 'pie'], real: true },
];
const LENS = [5, 10, 15];
const DIFFS = ['Ramp (easy to expert)', 'Easy', 'Medium', 'Hard', 'Expert'];
const LIMIT = 30;

type Cfg = { theme: string; n: number; diff: number; base: number };
const levelFor = (c: Cfg, i: number): 1 | 2 | 3 | 4 => {
    if (c.diff > 0) return c.diff as 1 | 2 | 3 | 4;
    const f = i / Math.max(1, c.n - 1);
    return f < 0.25 ? 1 : f < 0.55 ? 2 : f < 0.8 ? 3 : 4;
};
export function buildQuiz(c: Cfg): Task[] {
    const th = THEMES.find((t) => t.id === c.theme) ?? THEMES[0];
    return Array.from({ length: c.n }, (_x, i) => {
        const seed = c.base + i * 7919;
        const r = rng(seed + 17);
        let ch = r.pick(th.charts);
        const lvl = levelFor(c, i);
        // Expert has no scatter templates; swap in a line chart so every theme still fills its quota.
        if (lvl === 4 && ch === 'scatter' && th.charts.length > 1) ch = 'line';
        if (lvl === 4 && ch === 'scatter') return makeTask(seed, ch, 3, false);
        return makeTask(seed, ch, lvl, !!th.real);
    });
}
export const quizHash = (c: Cfg) => `#quiz/${c.theme}/${c.n}/${c.diff}/${c.base}`;
export function parseQuizHash(): Cfg | null {
    const m = /^#quiz\/([a-z]+)\/(\d+)\/(\d)\/(\d+)$/.exec(window.location.hash);
    if (!m || !THEMES.some((t) => t.id === m[1]) || !LENS.includes(Number(m[2]))) return null;
    return { theme: m[1], n: Number(m[2]), diff: Number(m[3]), base: Number(m[4]) };
}
const fmtT = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const grade = (p: number) => (p >= 0.95 ? 'S' : p >= 0.85 ? 'A' : p >= 0.7 ? 'B' : p >= 0.5 ? 'C' : 'D');

type Rec = { t: Task; given: string; ok: boolean; secs: number; pts: number };

export function Quiz() {
    const shared = useMemo(parseQuizHash, []);
    const [cfg, setCfg] = useState<Cfg>(shared ?? { theme: 'all', n: 10, diff: 0, base: 1000 + Math.floor(Math.random() * 90000) });
    const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup');
    const [tasks, setTasks] = useState<Task[]>([]);
    const [i, setI] = useState(0);
    const [recs, setRecs] = useState<Rec[]>([]);
    const [left, setLeft] = useState(LIMIT);
    const [fb, setFb] = useState<Rec | null>(null);
    const [num, setNum] = useState('');
    const [streak, setStreak] = useState(0);
    const [copied, setCopied] = useState(false);
    const t0 = useRef(0);
    const best = useMemo(() => { try { return Number(localStorage.getItem('kestrel-quiz-best') || 0); } catch { return 0; } }, [phase]);

    const start = () => { const ts = buildQuiz(cfg); setTasks(ts); setI(0); setRecs([]); setFb(null); setNum(''); setStreak(0); setLeft(LIMIT); t0.current = performance.now(); setPhase('play'); history.replaceState(null, '', quizHash(cfg)); };
    const task = tasks[i];
    const dr = useMemo(() => (task ? draw(task) : null), [task]);

    const answer = (given: string) => {
        if (!task || fb) return;
        const secs = Math.min(LIMIT, (performance.now() - t0.current) / 1000);
        const ok = given !== '' && isCorrect(task, task.atype === 'number' || task.atype === 'count' ? Number(given) : task.atype === 'boolean' ? given === 'Yes' : given);
        const pts = ok ? 100 + Math.round(50 * Math.max(0, 1 - secs / LIMIT)) + Math.min(5, streak) * 10 : 0;
        const r: Rec = { t: task, given: given === '' ? '(no answer)' : given, ok, secs, pts };
        setStreak(ok ? streak + 1 : 0); setRecs((x) => [...x, r]); setFb(r);
    };
    const next = () => {
        if (i + 1 >= tasks.length) {
            const total = recs.reduce((a, r) => a + r.pts, 0);
            try { if (total > Number(localStorage.getItem('kestrel-quiz-best') || 0)) localStorage.setItem('kestrel-quiz-best', String(total)); } catch { /* private mode */ }
            setPhase('done'); return;
        }
        setI(i + 1); setFb(null); setNum(''); setLeft(LIMIT); t0.current = performance.now();
    };
    useEffect(() => {
        if (phase !== 'play' || fb) return;
        const id = setInterval(() => {
            const l = LIMIT - (performance.now() - t0.current) / 1000;
            if (l <= 0) { clearInterval(id); setLeft(0); answer(''); } else setLeft(l);
        }, 100);
        return () => clearInterval(id);
    });
    useEffect(() => {
        if (phase !== 'play') return;
        const h = (e: KeyboardEvent) => {
            if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
            if (fb && (e.key === 'Enter' || e.key.toLowerCase() === 'n')) { e.preventDefault(); next(); return; }
            if (!fb && task && /^[1-9]$/.test(e.key)) { const o = optionsFor(task)[Number(e.key) - 1]; if (o !== undefined) answer(o); }
        };
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    });

    const total = recs.reduce((a, r) => a + r.pts, 0), right = recs.filter((r) => r.ok).length;
    const secsAll = recs.reduce((a, r) => a + r.secs, 0);
    const link = `${window.location.origin === 'null' || window.location.protocol === 'file:' ? 'https://kestrel-vtf.pages.dev/' : window.location.origin + window.location.pathname}${quizHash(cfg)}`;
    const th = THEMES.find((x) => x.id === cfg.theme)!;
    const shareText = `Kestrel quiz (${th.label}, ${cfg.n} questions): ${total} points, ${right}/${cfg.n} correct in ${fmtT(secsAll)}, grade ${grade(right / cfg.n)}. Same questions, beat it: ${link}`;
    const share = async () => {
        try { if (navigator.share) { await navigator.share({ title: 'Kestrel quiz', text: shareText }); return; } } catch { /* cancelled */ }
        try { await navigator.clipboard.writeText(shareText); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt('Copy your score', shareText); }
    };
    const bySkill = useMemo(() => { const m: Record<string, [number, number]> = {}; recs.forEach((r) => { const k = r.t.skill.replace('_', ' '); m[k] = m[k] || [0, 0]; m[k][1]++; if (r.ok) m[k][0]++; }); return Object.entries(m); }, [recs]);

    if (phase === 'setup') return <div className="gt-page"><section className="gt-card">
        <h2>Quiz</h2><p>A themed run of questions on fresh charts. Every answer is checked against the verified ground truth. {LIMIT} seconds per question, faster correct answers score more, streaks add a bonus.</p>
        {shared && <div className="gt-banner ok">Challenge loaded: same questions as the link you opened. Your score can be compared with theirs.</div>}
        <div className="gt-row">
            <label className="gt-field inline">Theme<select value={cfg.theme} onChange={(e) => setCfg({ ...cfg, theme: e.target.value })}>{THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
            <label className="gt-field inline">Length<select value={cfg.n} onChange={(e) => setCfg({ ...cfg, n: Number(e.target.value) })}>{LENS.map((n) => <option key={n} value={n}>{n} questions</option>)}</select></label>
            <label className="gt-field inline">Difficulty<select value={cfg.diff} onChange={(e) => setCfg({ ...cfg, diff: Number(e.target.value) })}>{DIFFS.map((d, k) => <option key={d} value={k}>{d}</option>)}</select></label>
        </div>
        <div className="gt-row btns"><button type="button" className="gt-btn" onClick={start}>Start quiz</button>
            <button type="button" className="gt-btn alt" onClick={() => setCfg({ ...cfg, base: 1000 + Math.floor(Math.random() * 90000) })}>New question set</button></div>
        {best > 0 && <p className="gt-hint">Your best score on this device: {best}</p>}
    </section></div>;

    if (phase === 'done') return <div className="gt-page"><section className="gt-card gt-qresult">
        <div className="gt-row between"><div><h2>Result</h2><p>{th.label}, {cfg.n} questions, {DIFFS[cfg.diff].toLowerCase()}.</p></div><div className="gt-qgrade" aria-label={`Grade ${grade(right / cfg.n)}`}>{grade(right / cfg.n)}</div></div>
        <div className="gt-qstats"><div><b className="ks-score">{total}</b><span>points</span></div><div><b>{right}/{cfg.n}</b><span>correct</span></div><div><b>{fmtT(secsAll)}</b><span>total time</span></div><div><b>{(secsAll / cfg.n).toFixed(1)}s</b><span>per question</span></div></div>
        {total >= best && total > 0 && <div className="gt-banner ok">New personal best.</div>}
        <div className="gt-row btns"><button type="button" className="gt-btn" onClick={share}>{copied ? 'Copied to clipboard' : 'Share score'}</button>
            <button type="button" className="gt-btn alt" onClick={start}>Play again, same questions</button>
            <button type="button" className="gt-btn alt" onClick={() => { setCfg({ ...cfg, base: 1000 + Math.floor(Math.random() * 90000) }); setPhase('setup'); history.replaceState(null, '', window.location.pathname); }}>New quiz</button></div>
        <p className="gt-hint gt-share">{shareText}</p>
        <h3 className="gt-sub">By skill</h3>
        <div className="gt-bars">{bySkill.map(([k, [o, n]]) => <div key={k}><span>{k}</span><i><u style={{ width: `${(o / n) * 100}%` }} /></i><b>{o}/{n}</b></div>)}</div>
        <h3 className="gt-sub">Review</h3>
        <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>#</th><th>Question</th><th>You</th><th>Answer</th><th>Time</th><th>Pts</th></tr></thead>
            <tbody>{recs.map((r, k) => <tr key={k}><td>{k + 1}</td><td>{r.t.question}</td><td style={{ color: r.ok ? 'var(--acc)' : '#e0655f' }}>{r.given}</td><td>{fmtAnswer(r.t, r.t.answer)}</td><td>{r.secs.toFixed(1)}s</td><td>{r.pts}</td></tr>)}</tbody></table></div>
    </section></div>;

    const opts = optionsFor(task);
    const numeric = task.atype === 'number' || task.atype === 'count';
    return <div className="gt-page"><section className="gt-card">
        <div className="gt-card-head"><span className="gt-chip">Question {i + 1} of {tasks.length}</span><span className="gt-chip neutral">{CHART_LABEL[task.chart]}</span><span className="gt-chip neutral">{['Easy', 'Medium', 'Hard', 'Expert'][task.diff - 1]}</span>
            <span className="gt-chip">{recs.reduce((a, r) => a + r.pts, 0)} pts</span>{streak > 1 && <span className="gt-chip neutral">streak {streak}</span>}</div>
        <div className="gt-qtimer" role="timer" aria-label={`${Math.ceil(left)} seconds left`}><u style={{ width: `${(left / LIMIT) * 100}%`, background: left < 8 ? '#e0655f' : undefined }} /><span>{Math.ceil(left)}s</span></div>
        <h3 className="gt-q">{task.question}</h3>
        <div className="gt-qchart"><ChartView t={task} dr={dr!} /></div>
        {task.src && <p className="gt-src">Source: World Bank, World Development Indicators, CC BY 4.0.</p>}
        {!fb && (numeric
            ? <form className="gt-row" onSubmit={(e) => { e.preventDefault(); if (num.trim() !== '') answer(num); }}><input autoFocus type="number" step="any" inputMode="decimal" value={num} onChange={(e) => setNum(e.target.value)} aria-label="Your answer" /><button type="submit" className="gt-btn" disabled={num.trim() === ''}>Answer</button></form>
            : <div className="gt-opts">{opts.map((o, k) => <button key={o} type="button" className="gt-opt" onClick={() => answer(o)}><kbd>{k + 1}</kbd> {o}</button>)}</div>)}
        {fb && <div className={`gt-banner ${fb.ok ? 'ok' : 'no'}`} role="status">{fb.ok ? `Correct, +${fb.pts} points.` : `${fb.given === '(no answer)' ? 'Time is up.' : 'Not quite.'} The answer is ${fmtAnswer(fb.t, fb.t.answer)}.`}
            <button type="button" className="gt-btn" autoFocus onClick={next} style={{ marginLeft: 12 }}>{i + 1 >= tasks.length ? 'See result' : 'Next question'}</button></div>}
        <p className="gt-hint">Keys: 1 to 9 pick an option, Enter or N for next.</p>
    </section></div>;
}
