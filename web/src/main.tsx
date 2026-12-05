import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { REAL_SOURCE } from './realdata';
import { CHARTS, CHARTS_ALL, CHART_LABEL, PROFILES, TEMPLATES, draw, fmtAnswer, isCorrect, makeTask, randomPrior, rng, simulate, verify, type ChartType, type Data as DataT, type Profile, type Task } from './gen';
import { ChartView, optionsFor } from './chart';
import { PY } from './results';
import { CodeLab } from './code';
import { Quiz, parseQuizHash } from './quiz';
import { Studio3D } from './studio3d';
import { Builder, builderHash } from './builder';
import { Arena, examHash, logMistake } from './arena';
import { Proof } from './proof';
import { Insights } from './insights';
import { Audit } from './audit';
import { Runs } from './runs';
import { Atlas } from './atlas';
import { Course } from './course';
import { PwaChip } from './pwa';
import { Explain, Help, Palette, Tour, type Cmd } from './extras';
import { csvFor, downloadBlob, downloadText, evalPackJsonl, jsonlFor, pngFor, runnerPy, taskRecord, zipStore } from './xport';
import './app.css';

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
type Tab = 'course' | 'atlas' | 'runs' | 'audit' | 'insights' | 'arena' | 'd3' | 'builder' | 'proof' | 'studio' | 'factory' | 'bench' | 'lab' | 'code' | 'quiz' | 'data' | 'stats' | 'about';

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Animated number: tweens toward v whenever v changes (jumps instantly under reduced motion).
function TN({ v, fmt }: { v: number; fmt: (x: number) => string }) {
    const [d, setD] = useState(v);
    const prev = useRef(v);
    useEffect(() => {
        const from = prev.current;
        prev.current = v;
        if (from === v || reducedMotion()) { setD(v); return; }
        const t0 = performance.now();
        let raf = 0;
        const step = (now: number) => { const k = Math.min(1, (now - t0) / 380); const e = 1 - Math.pow(1 - k, 3); setD(from + (v - from) * e); if (k < 1) raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [v]);
    return <>{fmt(d)}</>;
}

// Accuracy heat: red (50%) -> amber (75%) -> green (100%), soft fill for table cells.
const heatBg = (a: number) => {
    const t = Math.max(0, Math.min(1, (a - 0.5) * 2));
    const mix = (c1: number[], c2: number[], k: number) => c1.map((x, i) => Math.round(x + (c2[i] - x) * k));
    const c = t < 0.5 ? mix([239, 68, 68], [245, 158, 11], t * 2) : mix([245, 158, 11], [16, 185, 129], (t - 0.5) * 2);
    return `rgba(${c[0]},${c[1]},${c[2]},0.16)`;
};

function Logo() {
    return <svg className="gt-logo" width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <rect width="34" height="34" rx="5" fill="#0b0b0b" stroke="rgba(255,176,0,.55)" strokeWidth="1.3" />
        <path d="M6.5 10.5 L22 8 L28.5 12.5 L25 15 L27 18.5 L20 15.5 L17.5 26 L11.5 20 L8 21.5 Z" fill="#ffb000" />
        <path d="M9.5 13.5 L14.5 15.5 L9 17.5 Z" fill="#0b0b0b" />
        <circle cx="21" cy="12.3" r="1.6" fill="#0b0b0b" />
    </svg>;
}

function hashTask(): { seed: number; chart: ChartType; diff: 1 | 2 | 3 | 4; real: boolean } | null {
    const m = /^#(\d+)\/([a-z_]+)\/([1234])(\/r)?$/.exec(window.location.hash);
    if (!m) return null;
    const chart = m[2] as ChartType;
    if (!CHARTS_ALL.includes(chart)) return null;
    return { seed: Number(m[1]), chart, diff: Number(m[3]) as 1 | 2 | 3 | 4, real: !!m[4] };
}

type DuelState = { opp: Profile; you: number; them: number; target: number; over: boolean; oppAns: any; oppOk: boolean | null; resolved: boolean; oppAt: number | null; youAt: number | null };
const loadDuelRec = () => { try { return JSON.parse(localStorage.getItem('kestrel-duels') || 'null') || { w: 0, l: 0 }; } catch { return { w: 0, l: 0 }; } };

function Studio() {
    const shared = useMemo(hashTask, []);
    const [chart, setChart] = useState<ChartType | 'any'>(shared ? shared.chart : 'bar');
    const [diff, setDiff] = useState<1 | 2 | 3 | 4>(shared ? shared.diff : 2);
    const [seed, setSeed] = useState(shared ? shared.seed : 7);
    const [real, setReal] = useState(shared ? shared.real : false);
    const [picked, setPicked] = useState<string | null>(null);
    const [num, setNum] = useState('');
    const [done, setDone] = useState<null | boolean>(null);
    const [stats, setStats] = useState({ n: 0, ok: 0, streak: 0, best: 0, time: 0 });
    const [byChart, setByChart] = useState<Record<string, [number, number]>>({});
    const [log, setLog] = useState<{ id: string; chart: ChartType; ok: boolean }[]>([]);
    const [showData, setShowData] = useState(false);
    const [showRead, setShowRead] = useState(false);
    const [copied, setCopied] = useState(false);
    const [sprint, setSprint] = useState<null | { left: number; n: number; ok: number; best: number; streak: number; over: boolean }>(null);
    const [allTime, setAllTime] = useState(() => { try { return JSON.parse(localStorage.getItem('kestrel-alltime') || 'null') || { n: 0, ok: 0, best: 0 }; } catch { return { n: 0, ok: 0, best: 0 }; } });
    const [custom, setCustom] = useState<Task | null>(() => { try { const s = localStorage.getItem('kestrel-custom'); if (s) { localStorage.removeItem('kestrel-custom'); return JSON.parse(s); } } catch { /* private mode */ } return null; });
    const [duel, setDuel] = useState<DuelState | null>(null);
    const [duelRec, setDuelRec] = useState(loadDuelRec);
    const [train, setTrain] = useState<string | null>(null);
    const t0 = useRef(Date.now());
    const task = useMemo(() => {
        if (custom) return custom;
        if (train) {
            for (let s = seed; s < seed + 400; s++) {
                const t = makeTask(s, chart === 'any' ? undefined : chart, diff, real);
                if (t.skill === train) return t;
            }
        }
        return makeTask(seed, chart === 'any' ? undefined : chart, diff, real);
    }, [custom, train, seed, chart, diff, real]);
    const weakest = useMemo(() => {
        try {
            const h = JSON.parse(localStorage.getItem('kestrel-history') || '[]');
            const m: Record<string, [number, number]> = {};
            h.forEach((x: any) => { const c = m[x.skill] || [0, 0]; m[x.skill] = [c[0] + (x.ok ? 1 : 0), c[1] + 1]; });
            const elig = Object.entries(m).filter(([, v]) => v[1] >= 3);
            if (!elig.length) return null;
            elig.sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);
            return { skill: elig[0][0], acc: elig[0][1][0] / elig[0][1][1], n: elig[0][1][1] };
        } catch { return null; }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stats.n]);
    const dr = useMemo(() => draw(task), [task]);
    const v = useMemo(() => verify(task, dr), [task, dr]);
    useEffect(() => { setShowRead(false); }, [task.id]);
    const numeric = task.atype === 'number' || task.atype === 'count';
    const reset = () => { setPicked(null); setNum(''); setDone(null); setCustom(null); t0.current = Date.now(); };
    const duelOn = !!duel && !duel.over;
    const startDuel = (name: string) => {
        const opp = PROFILES.find((p) => p.name === name);
        if (!opp) return;
        setSprint(null);
        setDuel({ opp, you: 0, them: 0, target: 5, over: false, oppAns: null, oppOk: null, resolved: false, oppAt: null, youAt: null });
        go(seed + 1);
    };
    const endDuel = (forfeit: boolean) => {
        if (forfeit && duel && !duel.over) setDuelRec((rec) => { const nx = { ...rec, l: rec.l + 1 }; try { localStorage.setItem('kestrel-duels', JSON.stringify(nx)); } catch { /* private mode */ } return nx; });
        setDuel(null);
    };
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
        if (!ok && !custom) logMistake(task);
        if (duel && !duel.over) setDuel((d) => (d ? { ...d, youAt: Date.now() } : d));
        if (sprint && !sprint.over) {
            setSprint((sp) => (sp ? { ...sp, n: sp.n + 1, ok: sp.ok + +ok, streak: ok ? sp.streak + 1 : 0, best: ok ? Math.max(sp.best, sp.streak + 1) : sp.best } : sp));
            setTimeout(() => { setSeed((s) => s + 1); reset(); }, 700);
        }
    };
    const opts = optionsFor(task);
    const [toast, setToast] = useState<string | null>(null);
    useEffect(() => {
        const S: Record<number, string> = { 3: 'Hat trick: 3 in a row', 5: 'On a roll: 5 in a row', 10: 'Sharp eyes: 10 in a row', 20: 'Unreal: 20 in a row' };
        if (S[stats.streak]) { setToast(S[stats.streak]); const id = setTimeout(() => setToast(null), 2600); return () => clearTimeout(id); }
    }, [stats.streak, stats.n]);
    useEffect(() => {
        if (!duelOn || !duel) return;
        setDuel((d) => (d ? { ...d, oppAns: null, oppOk: null, resolved: false, oppAt: null, youAt: null } : d));
        const name = duel.opp.name;
        const delay = (name === 'sim-strong' ? 1400 : name === 'sim-mid' ? 2800 : 4600) + Math.random() * 2600;
        const id = setTimeout(() => {
            const r = rng((Math.random() * 2 ** 31) >>> 0);
            const a = simulate(task, duel.opp, r);
            setDuel((d) => (d && !d.over ? { ...d, oppAns: a, oppOk: isCorrect(task, a), oppAt: Date.now() } : d));
        }, delay);
        return () => clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [task.id, duelOn, duel?.opp.name]);
    useEffect(() => {
        if (!duel || duel.over || duel.resolved || done === null || duel.oppOk === null) return;
        let { you, them } = duel;
        if (done && duel.oppOk) { if ((duel.youAt ?? 0) <= (duel.oppAt ?? 0)) you++; else them++; }
        else if (done) you++;
        else if (duel.oppOk) them++;
        const over = you >= duel.target || them >= duel.target;
        setDuel({ ...duel, you, them, resolved: true, over });
        if (over) {
            const won = you > them;
            setDuelRec((rec) => { const nx = { w: rec.w + (won ? 1 : 0), l: rec.l + (won ? 0 : 1) }; try { localStorage.setItem('kestrel-duels', JSON.stringify(nx)); } catch { /* private mode */ } return nx; });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [duel, done]);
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
        if (sprint.left <= 0) { try { const pb = Number(localStorage.getItem('kestrel-sprintbest') || 0); if (sprint.ok > pb) localStorage.setItem('kestrel-sprintbest', String(sprint.ok)); } catch { /* private mode */ } setSprint({ ...sprint, over: true }); return; }
        const id = setTimeout(() => setSprint((s) => (s ? { ...s, left: s.left - 1 } : s)), 1000);
        return () => clearTimeout(id);
    }, [sprint]);
    const share = () => {
        const hs = `#${task.seed}/${task.chart}/${task.diff}${task.src ? '/r' : ''}`;
        const link = `${window.location.origin}${window.location.pathname}${hs}`;
        window.history.replaceState(null, '', hs);
        const done2 = () => { setCopied(true); setTimeout(() => setCopied(false), 1600); };
        if (navigator.clipboard) navigator.clipboard.writeText(link).then(done2, done2); else done2();
    };
    const rows = task.chart === 'scatter' ? [] : task.data.categories.map((c, i) => [c, ...Object.keys(task.data.series).map((s) => task.data.series[s][i])]);
    return <div className="gt-studio">
        {toast && <div className="ks-toast" role="status" id="ks-toast">{toast}</div>}
        <section className="gt-card gt-main">
            <div className="gt-card-head"><span className="gt-chip">{CHART_LABEL[task.chart]}</span><span className="gt-chip neutral">{['Easy', 'Medium', 'Hard', 'Expert'][task.diff - 1]}</span><span className="gt-chip neutral">{task.skill.replace('_', ' ')}</span>{sprint && !sprint.over && <span className="gt-chip on">sprint {sprint.left}s · {sprint.ok}/{sprint.n}</span>}{duelOn && duel && <span className="gt-chip on">duel {duel.you}-{duel.them} vs {duel.opp.name}</span>}{train && <span className="gt-chip on">training: {train.replace('_', ' ')}</span>}{custom && <span className="gt-chip on">custom task</span>}{task.src && <span className="gt-chip on">real data</span>}<span className="gt-id">task {task.id}</span></div>
            <div key={task.id} className="gt-enter"><ChartView t={task} dr={dr} readback={showRead && done !== null ? v.rec : null} /></div>
            {done !== null && task.chart !== 'stacked_bar' && <div className="gt-row"><button type="button" className="gt-btn alt" aria-pressed={showRead} onClick={() => setShowRead(!showRead)}>{showRead ? 'Hide verifier read-back' : 'See what the verifier read'}</button>{showRead && <span className="gt-hint">Amber marks: values rebuilt from the drawn pixels alone, error {task.chart === 'scatter' ? `${v.err} points off` : v.err.toFixed(2)}.</span>}</div>}
            {task.src && <p className="gt-hint gt-src">Source: {REAL_SOURCE.name} ({task.src.replace('World Bank WDI ', '')}), <a href={REAL_SOURCE.url} target="_blank" rel="noreferrer">data.worldbank.org</a>, {REAL_SOURCE.license}. Published figures, only rescaled and rounded.</p>}
            <ol className="gt-pipe" key={'p' + task.id} aria-label="Pipeline">{['Sample data', 'Pick question', 'Compute answer', 'Draw chart', 'Read back'].map((l, i) => <li key={l} style={{ animationDelay: `${i * 140}ms` }}>{l}</li>)}<li className={v.ok ? 'last ok' : 'last no'} style={{ animationDelay: '700ms' }}>{v.ok ? 'Verified' : 'Rejected'}</li></ol>
            <h2 className="gt-q">{task.question}</h2>
            <div className="gt-opts">
                {opts.map((o, oi) => <button key={o} type="button" className="gt-opt" aria-pressed={picked === o} data-state={done !== null && String(task.answer).toLowerCase() === (o === 'Yes' ? 'true' : o === 'No' ? 'false' : o.toLowerCase()) ? 'right' : undefined} disabled={done !== null} onClick={() => { setPicked(o); submit(o); }}><kbd>{oi + 1}</kbd>{o}</button>)}
                {numeric && <form className="gt-numform" onSubmit={(e) => { e.preventDefault(); submit(num); }}>
                    <input inputMode="decimal" placeholder={task.atype === 'count' ? 'Whole number' : 'Number'} value={num} disabled={done !== null} onChange={(e) => setNum(e.target.value)} aria-label="Your answer" />
                    <button type="submit" className="gt-btn" disabled={done !== null || num === ''}>Check</button></form>}
            </div>
            {done === null
                ? <div className="gt-row between"><button type="button" className="gt-link" onClick={() => { setDone(false); if (duel && !duel.over) setDuel((d) => (d ? { ...d, youAt: Date.now() } : d)); }}>Give up and show the answer</button>
                    <span className="gt-row">{!custom && <button type="button" className="gt-link" onClick={share}>{copied ? 'Link copied' : 'Copy link to this task'}</button>}<button type="button" className="gt-link" id="ks-dlpng" onClick={async () => downloadBlob(`kestrel-${task.id}.png`, await pngFor(task))}>Download chart PNG</button></span></div>
                : <div className={`gt-result ${done ? 'ok' : 'no'}`} role="status">
                    <b>{done ? 'Correct.' : 'The answer is'}</b> {fmtAnswer(task, task.answer)}{task.atype === 'number' ? ` (within ±${task.tol.toFixed(1)} counts)` : ''}
                    <button type="button" className="gt-link" id="ks-sharer" onClick={() => { const hs = `#${task.seed}/${task.chart}/${task.diff}${task.src ? '/r' : ''}`; const t = `Kestrel ${CHART_LABEL[task.chart]} task: I ${done ? 'got it right' : 'missed it'}. Try it: ${window.location.origin}${window.location.pathname}${hs}`; try { navigator.clipboard.writeText(t); } catch { /* clipboard blocked */ } setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? 'Copied' : 'Copy result'}</button>
                    <button type="button" className="gt-btn gt-next" onClick={() => go(seed + 1)}>Next task</button></div>}
        </section>
        <aside className="gt-side">
            <section className="gt-card">
                <h3>Generate</h3>
                {custom && <div className="gt-banner ok">Custom task loaded. <button type="button" className="gt-link" onClick={reset}>Back to generated tasks</button></div>}
                <label className="gt-field">Chart type
                    <select value={chart} onChange={(e) => { setChart(e.target.value as any); reset(); }}>{CHARTS_ALL.map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}<option value="any">Any, by seed</option></select></label>
                <div className="gt-field">Difficulty
                    <div className="gt-seg">{([1, 2, 3, 4] as const).map((k) => <button key={k} type="button" aria-pressed={diff === k} onClick={() => { setDiff(k); reset(); }}>{['Easy', 'Medium', 'Hard', 'Expert'][k - 1]}</button>)}</div></div>
                <div className="gt-field">Data
                    <div className="gt-seg">{[['Synthetic', false], ['Real world', true]].map(([l, v]) => <button key={String(l)} type="button" aria-pressed={real === v} onClick={() => { setReal(v as boolean); reset(); }}>{l as string}</button>)}</div></div>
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
                    <dt>Data error</dt><dd>{task.chart === 'scatter' ? `${v.err} points off` : (task.chart === 'pie' || task.chart === 'donut') ? `${v.err.toFixed(3)} pp of share` : `${v.err.toFixed(3)} ${task.data.unit}`}</dd>
                    <dt>Template</dt><dd>{task.template}</dd><dt>Skill</dt><dd>{task.skill.replace('_', ' ')}</dd>
                </dl>
                {rows.length > 0 && <><button type="button" className="gt-link" onClick={() => setShowData(!showData)}>{showData ? 'Hide' : 'Show'} underlying data</button>
                    {showData && <button type="button" className="gt-link" id="ks-datacsv" onClick={() => downloadText(`kestrel-data-${task.id}.csv`, [['category', ...Object.keys(task.data.series)].join(','), ...rows.map((r) => r.join(','))].join('\n'), 'text/csv')}>Download data (CSV)</button>}
                    {showData && <table className="gt-table"><tbody>{rows.map((r) => <tr key={String(r[0])}>{r.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody></table>}</>}
            </section>
            <section className="gt-card">
                <h3>Duel <span className="gt-badge neutral">simulated opponent</span></h3>
                {!duel ? <>
                    <p className="gt-hint">Race a solver profile to 5 points on fresh tasks. You both answer every task; when you are both right, the faster answer takes the point.</p>
                    <div className="gt-seg">{PROFILES.map((p) => <button key={p.name} type="button" onClick={() => startDuel(p.name)}>{p.name.replace('sim-', '')}</button>)}</div>
                    {duelRec.w + duelRec.l > 0 && <p className="gt-hint">Your record: {duelRec.w} won, {duelRec.l} lost.</p>}
                </> : <>
                    <div className="gt-duelscore"><b key={'y' + duel.you} className="ks-score">{duel.you}</b><span>you</span><em>&middot;</em><b key={'t' + duel.them} className="ks-score">{duel.them}</b><span>{duel.opp.name}</span></div>
                    {!duel.over && duel.oppOk === null && done === null && <p className="gt-hint">{duel.opp.name} is thinking...</p>}
                    {!duel.over && duel.oppOk !== null && done === null && <p className="gt-hint">{duel.opp.name} has locked in. Your move.</p>}
                    {!duel.over && done !== null && duel.oppOk === null && <p className="gt-hint">Waiting for {duel.opp.name}...</p>}
                    {duel.resolved && !duel.over && <p className="gt-hint">{duel.opp.name} answered <b>{fmtAnswer(task, duel.oppAns)}</b> ({duel.oppOk ? 'correct' : 'wrong'}).</p>}
                    {duel.over && <div className={`gt-banner ${duel.you > duel.them ? 'ok' : 'no'}`} role="status">{duel.you > duel.them ? `You win ${duel.you}-${duel.them}.` : `${duel.opp.name} wins ${duel.them}-${duel.you}.`}</div>}
                    <div className="gt-row btns">
                        {duel.over && <button type="button" className="gt-btn" onClick={() => startDuel(duel.opp.name)}>Rematch</button>}
                        {!duel.over && <button type="button" className="gt-link" onClick={() => endDuel(true)}>Concede</button>}
                        <button type="button" className="gt-link" onClick={() => endDuel(false)}>End duel</button>
                    </div>
                </>}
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
                {(!sprint || sprint.over) && <button type="button" className="gt-btn alt" onClick={() => { setDuel(null); setSprint({ left: 60, n: 0, ok: 0, best: 0, streak: 0, over: false }); }}>Start 60s sprint</button>}
                {!train && weakest && <button type="button" className="gt-btn alt" onClick={() => { setTrain(weakest.skill); go(seed + 1); }}>Train weakest skill: {weakest.skill.replace('_', ' ')} ({pct(weakest.acc)} over {weakest.n})</button>}
                {train && <p className="gt-hint">Training mode: every task targets {train.replace('_', ' ')}. <button type="button" className="gt-link" onClick={() => { setTrain(null); go(seed + 1); }}>Stop training</button></p>}
                {sprint && sprint.over && <div className="gt-banner ok" role="status">Sprint over: {sprint.ok} of {sprint.n} correct, best streak {sprint.best}. Personal best: {(() => { try { return localStorage.getItem('kestrel-sprintbest') || sprint.ok; } catch { return sprint.ok; } })()}. <button type="button" className="gt-link" id="ks-sprintshare" onClick={() => { try { navigator.clipboard.writeText(`Kestrel 60s sprint: ${sprint.ok} of ${sprint.n} correct, best streak ${sprint.best}. ${window.location.origin}${window.location.pathname}`); } catch { /* clipboard blocked */ } setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? 'Copied' : 'Copy score'}</button></div>}
                {sprint && !sprint.over && <p className="gt-hint">Sprint running: answers auto-advance. {sprint.left}s left.</p>}
            </section>
        </aside>
    </div>;
}

const CUSTOM_CHARTS: ChartType[] = ['bar', 'hbar', 'line', 'pie'];
const MULTI_ONLY = ['best_series', 'series_peak', 'stack_total', 'lines_cross'];

function Custom({ onPractice }: { onPractice: (t: Task) => void }) {
    const [cchart, setCchart] = useState<ChartType>('bar');
    const [title, setTitle] = useState('Weekly signups');
    const [unit, setUnit] = useState('signups');
    const [catsS, setCatsS] = useState('Mon, Tue, Wed, Thu, Fri');
    const [sname, setSname] = useState('Signups');
    const [valsS, setValsS] = useState('12, 19, 7, 24, 15');
    const [tplId, setTplId] = useState('');
    const [copied, setCopied] = useState(false);
    const built = useMemo(() => {
        const cats = catsS.split(',').map((s) => s.trim()).filter(Boolean);
        const vals = valsS.split(',').map((s) => Number(s.trim())).filter((x) => Number.isFinite(x));
        if (cats.length < 3) return { err: 'Enter at least 3 categories.', options: [] as any[], data: null as any };
        if (vals.length !== cats.length) return { err: `Got ${cats.length} categories but ${vals.length} values - they must match.`, options: [] as any[], data: null as any };
        if (vals.some((x) => x < 0)) return { err: 'Values must be zero or more.', options: [] as any[], data: null as any };
        const data: DataT = { title: title.trim() || 'Custom chart', categories: cats, series: { [sname.trim() || 'Series A']: vals }, unit: unit.trim() || 'units', points: [], xl: '', yl: '', mode: '' };
        const options = TEMPLATES.filter((tp) => tp.charts.includes(cchart) && !MULTI_ONLY.includes(tp.id)).map((tp) => {
            const p = tp.build(rng(7), data, 0.3, cchart);
            return p === null ? null : { id: tp.id, q: tp.text(data, p), p, t: tp };
        }).filter(Boolean) as any[];
        return { err: options.length ? '' : 'No question fits this data yet - try values that differ more clearly.', options, data };
    }, [catsS, valsS, cchart, title, sname, unit]);
    const sel = built.options.find((o) => o.id === tplId) ?? built.options[0];
    const task: Task | null = useMemo(() => {
        if (!sel || !built.data) return null;
        const tp = sel.t, data = built.data as DataT;
        const key = JSON.stringify([cchart, data, tp.id, sel.p]);
        let h = 0; for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
        return { id: 'c' + h.toString(16).padStart(8, '0'), seed: -1, chart: cchart, diff: 1, template: tp.id, skill: tp.skill, question: sel.q, answer: tp.answer(data, sel.p), atype: tp.atype, tol: tp.tol ? tp.tol(data, sel.p) : 0, params: sel.p, data, style: { labels: true, grid: true, truncate: false, palette: 0 }, title: data.title, options: tp.options ?? [] };
    }, [sel, built, cchart]);
    const cv = useMemo(() => (task ? verify(task, draw(task)) : null), [task]);
    const copyJsonl = () => {
        if (!task) return;
        const line = JSON.stringify(taskRecord(task));
        const done2 = () => { setCopied(true); setTimeout(() => setCopied(false), 1600); };
        if (navigator.clipboard) navigator.clipboard.writeText(line).then(done2, done2); else done2();
    };
    const dlPng = async () => { if (task) downloadBlob(`kestrel-custom-${task.id}.png`, await pngFor(task)); };
    return <section className="gt-card">
        <h2>Build a custom task</h2>
        <p>Your numbers, Kestrel's verification. Enter a dataset, pick a question that fits it, and the app draws the chart, reads it back and confirms the answer before you use it.</p>
        <div className="gt-row">
            <label className="gt-field inline">Chart<select value={cchart} onChange={(e) => { setCchart(e.target.value as ChartType); setTplId(''); }}>{CUSTOM_CHARTS.map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}</select></label>
            <label className="gt-field inline">Title<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="gt-field inline">Unit<input value={unit} onChange={(e) => setUnit(e.target.value)} /></label>
            <label className="gt-field inline">Series name<input value={sname} onChange={(e) => setSname(e.target.value)} /></label>
        </div>
        <div className="gt-row">
            <label className="gt-field inline">Categories, comma separated<input value={catsS} onChange={(e) => setCatsS(e.target.value)} /></label>
            <label className="gt-field inline">Values, comma separated<input value={valsS} onChange={(e) => setValsS(e.target.value)} /></label>
            {built.options.length > 0 && <label className="gt-field inline">Question<select value={sel?.id ?? ''} onChange={(e) => setTplId(e.target.value)}>{built.options.map((o) => <option key={o.id} value={o.id}>{o.q}</option>)}</select></label>}
        </div>
        {built.err ? <div className="gt-banner no">{built.err}</div> : task && cv && <>
            <div className="gt-row between"><div className={`gt-banner ${cv.ok ? 'ok' : 'no'}`}>{cv.ok ? <>Verified: the answer <b>{fmtAnswer(task, task.answer)}</b> is reproduced from the drawing.</> : 'Rejected by the read-back check - adjust the values.'}</div></div>
            <div className="gt-custom-grid">
                <div><ChartView t={task} dr={draw(task)} /></div>
                <div>
                    <p className="gt-q small">{task.question}</p>
                    <dl className="gt-dl">
                        <dt>Answer</dt><dd>{fmtAnswer(task, task.answer)}{task.atype === 'number' ? ` (±${task.tol.toFixed(1)})` : ''}</dd>
                        <dt>Skill</dt><dd>{task.skill.replace('_', ' ')}</dd>
                        <dt>Template</dt><dd>{task.template}</dd>
                    </dl>
                    <div className="gt-row btns">
                        <button type="button" className="gt-btn" disabled={!cv.ok} onClick={() => onPractice(task)}>Practice in Studio</button>
                        <button type="button" className="gt-btn alt" onClick={dlPng}>Download PNG</button>
                        <button type="button" className="gt-btn alt" onClick={copyJsonl}>{copied ? 'JSONL copied' : 'Copy JSONL row'}</button>
                    </div>
                </div>
            </div>
        </>}
    </section>;
}

function VerifyAny() {
    const [txt, setTxt] = useState('');
    const [res, setRes] = useState<any>(null);
    const check = () => {
        try {
            const rec = JSON.parse(txt.trim().split('\n')[0]);
            if (!rec || !rec.data || !rec.template) throw new Error('bad');
            if (rec.params === undefined || rec.params === null) { setRes({ err: 'This row has no params field (exported before v3.3), so its answer cannot be recomputed. Re-export with the current app or Python package.' }); return; }
            const t: Task = { id: rec.id ?? 'pasted', seed: -1, chart: rec.chart, diff: rec.difficulty ?? 1, template: rec.template, skill: rec.skill ?? '', question: rec.question ?? '', answer: rec.answer, atype: rec.answer_type, tol: rec.tolerance ?? 0, params: rec.params, data: rec.data, style: { labels: true, grid: true, truncate: false, palette: 0 }, title: rec.title ?? '', options: rec.options ?? [] };
            const dr = draw(t);
            const v = verify(t, dr);
            setRes({ t, dr, v });
        } catch { setRes({ err: 'Could not parse that as a Kestrel JSONL row. Paste one full line from a tasks.jsonl export.' }); }
    };
    return <section className="gt-card">
        <h2>Verify any exported task</h2>
        <p>Do not take the dataset on faith. Paste one row from a tasks.jsonl export and the app redraws the chart from the data, reads the drawing back and checks whether the stated answer reproduces - the same check the generator runs.</p>
        <div className="gt-row">
            <textarea className="gt-code" rows={3} placeholder='Paste one JSONL row, e.g. {"id":"09d7e26f", ...}' value={txt} onChange={(e) => setTxt(e.target.value)} />
        </div>
        <div className="gt-row btns"><button type="button" className="gt-btn" disabled={!txt.trim()} onClick={check}>Re-verify this task</button></div>
        {res && (res.err ? <div className="gt-banner no">{res.err}</div> : <>
            <div className={`gt-banner ${res.v.ok ? 'ok' : 'no'}`}>{res.v.ok ? <>Verified: the drawing reproduces the stated answer <b>{fmtAnswer(res.t, res.t.answer)}</b>.</> : <>Rejected: the drawing gives <b>{fmtAnswer(res.t, res.v.recovered)}</b>, not the stated answer <b>{fmtAnswer(res.t, res.t.answer)}</b>.</>}</div>
            <div className="gt-custom-grid">
                <div><ChartView t={res.t} dr={res.dr} /></div>
                <div>
                    <p className="gt-q small">{res.t.question}</p>
                    <dl className="gt-dl">
                        <dt>Task</dt><dd>{res.t.id}</dd>
                        <dt>Stated answer</dt><dd>{fmtAnswer(res.t, res.t.answer)}</dd>
                        <dt>Read from drawing</dt><dd>{fmtAnswer(res.t, res.v.recovered)}</dd>
                        <dt>Data error</dt><dd>{res.t.chart === 'scatter' ? `${res.v.err} points off` : (res.t.chart === 'pie' || res.t.chart === 'donut') ? `${res.v.err.toFixed(3)} pp of share` : res.v.err.toFixed(3)}</dd>
                    </dl>
                </div>
            </div>
        </>)}
    </section>;
}

function Factory({ onPractice }: { onPractice: (t: Task) => void }) {
    const [count, setCount] = useState(60);
    const [chart, setChart] = useState<ChartType | 'any'>('any');
    const [diff, setDiff] = useState<0 | 1 | 2 | 3>(0);
    const [start, setStart] = useState(1000);
    const [src, setSrc] = useState<'syn' | 'real' | 'mix'>('syn');
    const [busy, setBusy] = useState('');
    const gen = useMemo(() => {
        const out: Task[] = [];
        let rejected = 0;
        for (let i = 0; i < count; i++) {
            const c = chart === 'any' ? CHARTS[i % CHARTS.length] : chart;
            const d = (diff === 0 ? ((i + start) % 3) + 1 : diff) as 1 | 2 | 3;
            const t = makeTask(start + i, c, d, src === 'real' || (src === 'mix' && i % 2 === 1));
            if (verify(t, draw(t)).ok) out.push(t); else rejected++;
        }
        return { tasks: out, rejected };
    }, [count, chart, diff, start, src]);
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
        <Custom onPractice={onPractice} />
        <VerifyAny />
        <section className="gt-card">
            <h2>Dataset factory</h2>
            <p>Generate a verified task set in one click. Every task is drawn, read back from the drawing, and kept only if both answers agree.</p>
            <div className="gt-row">
                <label className="gt-field inline">Tasks<select value={count} onChange={(e) => setCount(Number(e.target.value))}>{[24, 60, 120, 240].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
                <label className="gt-field inline">Chart<select value={chart} onChange={(e) => setChart(e.target.value as any)}><option value="any">All original types</option>{CHARTS_ALL.map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}</select></label>
                <label className="gt-field inline">Difficulty<select value={diff} onChange={(e) => setDiff(Number(e.target.value) as any)}><option value={0}>Mixed</option><option value={1}>Easy</option><option value={2}>Medium</option><option value={3}>Hard</option><option value={4}>Expert</option></select></label>
                <label className="gt-field inline">Data<select value={src} onChange={(e) => setSrc(e.target.value as any)}><option value="syn">Synthetic</option><option value="real">Real world (World Bank)</option><option value="mix">Mixed</option></select></label>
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
            <div className="gt-card-head mini"><span className="gt-chip">{CHART_LABEL[t.chart]}</span><span className="gt-chip neutral">{['Easy', 'Medium', 'Hard', 'Expert'][t.diff - 1]}</span></div>
            <p className="gt-q small">{t.question}</p>
            <p className="gt-ans">Answer: <b>{fmtAnswer(t, t.answer)}</b></p>
        </article>)}</div>
        {src !== 'syn' && <p className="gt-hint centre">Real-world tasks use {REAL_SOURCE.name} ({REAL_SOURCE.license}, <a href={REAL_SOURCE.url} target="_blank" rel="noreferrer">data.worldbank.org</a>): published figures, rescaled and rounded. Charts without a real equivalent (scatter, stacked) stay synthetic.</p>}
        {count > 8 && <p className="gt-hint centre">Showing 8 of {gen.tasks.length} verified tasks. Exports include the full set.</p>}
    </div>;
}

function Bench() {
    const [n, setN] = useState(300);
    const [res, setRes] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [imp, setImp] = useState<any>(() => { try { return JSON.parse(localStorage.getItem('kestrel-import') || 'null'); } catch { return null; } });
    const [impB, setImpB] = useState<any>(() => { try { return JSON.parse(localStorage.getItem('kestrel-import-b') || 'null'); } catch { return null; } });
    const [impErr, setImpErr] = useState('');
    const fileRef = useRef<HTMLInputElement>(null);
    const fileRefB = useRef<HTMLInputElement>(null);
    const onImport = (f: File, which: 'a' | 'b') => {
        const rd = new FileReader();
        rd.onload = () => {
            try {
                const j = JSON.parse(String(rd.result));
                const s = j.summary ?? j;
                if (!s || typeof s.overall_pct !== 'number' || !s.model) throw new Error('bad');
                const rec = { model: String(s.model), tasks: Number(s.tasks) || 0, overall: s.overall_pct / 100, byChart: s.by_chart ?? {}, byDiff: s.by_difficulty ?? {}, seconds: typeof s.seconds === 'number' ? s.seconds : null };
                if (which === 'a') { setImp(rec); try { localStorage.setItem('kestrel-import', JSON.stringify(rec)); } catch { /* private mode */ } }
                else { setImpB(rec); try { localStorage.setItem('kestrel-import-b', JSON.stringify(rec)); } catch { /* private mode */ } }
                setImpErr('');
            } catch { setImpErr('That file is not a Kestrel results.json (need the file the runner writes into the pack folder).'); }
        };
        rd.readAsText(f);
    };
    const clearImp = () => { setImp(null); try { localStorage.removeItem('kestrel-import'); } catch { /* private mode */ } };
    const clearImpB = () => { setImpB(null); try { localStorage.removeItem('kestrel-import-b'); } catch { /* private mode */ } };
    const impRow = imp ? { name: `${imp.model} (imported)`, all: imp.overall, d: [1, 2, 3].map((k) => { const x = imp.byDiff[String(k)]; return typeof x === 'number' ? x / 100 : 0; }) } : null;
    const [live, setLive] = useState<{ phase: string; done: number; total: number; rows: any[] } | null>(null);
    const run = () => {
        setBusy(true);
        setRes(null);
        setTimeout(async () => {
            // Phase 1: generate and verify, streaming progress.
            const tasks: Task[] = [];
            let okTasks = 0;
            for (let i = 0; i < n; i++) {
                const t = makeTask(1000 + i, CHARTS[i % 7], ((Math.floor(i / 7) % 3) + 1) as 1 | 2 | 3);
                tasks.push(t);
                if (verify(t, draw(t)).ok) okTasks++;
                if (i % 40 === 39 || i === n - 1) { setLive({ phase: `Checking drawings - ${okTasks} of ${i + 1} verified`, done: (i + 1) / n * 0.65, total: 1, rows: [] }); await new Promise((r2) => setTimeout(r2, 0)); }
            }
            // Phase 2: score solvers one at a time; rows land as each finishes.
            const r = rng(99);
            const solvers = [...PROFILES.map((p) => ({ name: p.name, f: (t: Task) => simulate(t, p, r) })), { name: 'random-prior', f: (t: Task) => randomPrior(t, r) }];
            const rows: any[] = [];
            for (let si = 0; si < solvers.length; si++) {
                const s = solvers[si];
                const hit = [0, 0, 0], tot = [0, 0, 0];
                const ch: Record<string, [number, number]> = {};
                tasks.forEach((t) => {
                    tot[t.diff - 1]++; hit[t.diff - 1] += +isCorrect(t, s.f(t));
                    const c = ch[t.chart] || [0, 0]; ch[t.chart] = [c[0] + +isCorrect(t, s.f(t)), c[1] + 1];
                });
                rows.push({ name: s.name, byDiff: hit.map((h, i) => h / tot[i]), all: hit.reduce((a, b) => a + b, 0) / n, byChart: ch });
                setLive({ phase: `Scoring ${s.name}`, done: 0.65 + ((si + 1) / solvers.length) * 0.35, total: 1, rows: [...rows] });
                await new Promise((r2) => setTimeout(r2, 60));
            }
            setRes({ n, ok: okTasks, rows });
            setLive(null);
            setBusy(false);
        }, 30);
    };
    const resMd = () => {
        if (!res) return;
        const lines = ['# Kestrel benchmark report', '', `In-browser run: ${res.ok} of ${res.n} generated tasks passed the drawing check. Solvers marked sim- are noise models of imperfect reading, not real AI models.`, '', '| Solver | Overall | Easy | Medium | Hard |', '| --- | --- | --- | --- | --- |', ...res.rows.map((r: any) => `| ${r.name} | ${pct(r.all)} | ${r.byDiff.map(pct).join(' | ')} |`), '', 'Generated by Kestrel v3.4 (Innodata AI Hackathon 2026).'];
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
            {busy && live && <div className="gt-livebox">
                <div className="gt-row between"><span className="gt-hint">{live.phase}</span><b className="gt-count">{Math.round(live.done * 100)}%</b></div>
                <div className="gt-progress"><i style={{ width: `${live.done * 100}%` }} /></div>
            </div>}
            {busy && live && live.rows.length > 0 && <Table rows={live.rows.map((r: any) => ({ name: r.name, all: r.all, d: r.byDiff }))} />}
            {res && <>
                <div className="gt-banner ok">{res.ok} of {res.n} tasks passed the drawing check</div>
                <Table rows={[...(impRow ? [impRow] : []), ...res.rows.map((r: any) => ({ name: r.name, all: r.all, d: r.byDiff }))]} />
                <h3 className="gt-sub">Accuracy by chart type</h3>
                <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>Solver</th>{CHARTS.map((c) => <th key={c}>{CHART_LABEL[c]}</th>)}</tr></thead>
                    <tbody>
                        {imp && <tr><td>{imp.model} (imported)</td>{CHARTS.map((c) => <td key={c}>{typeof imp.byChart[c] === 'number' ? pct(imp.byChart[c] / 100) : '-'}</td>)}</tr>}
                        {res.rows.map((r: any, ri: number) => <tr key={r.name} className="ks-row" style={{ animationDelay: `${ri * 70}ms` }}><td>{r.name}</td>{CHARTS.map((c) => { const x = r.byChart[c]; return <td key={c}>{x ? pct(x[0] / x[1]) : '-'}</td>; })}</tr>)}
                    </tbody></table></div>
            </>}
        </section>
        <section className="gt-card">
            <h2>Score your own model</h2>
            <p>Download an eval pack and the runner script from the Factory tab, point the runner at any OpenAI-compatible vision endpoint, then drop the <code>results.json</code> it writes here. Your model joins the benchmark tables above next to the simulated profiles.</p>
            <div className="gt-row btns">
                <button type="button" className="gt-btn alt" onClick={() => fileRef.current?.click()}>{imp ? 'Import a different results.json' : 'Import results.json'}</button>
                {imp && !impB && <button type="button" className="gt-btn alt" onClick={() => fileRefB.current?.click()}>Import a second results.json to compare</button>}
                {imp && <button type="button" className="gt-link" onClick={clearImp}>Clear import</button>}
                <input ref={fileRef} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f, 'a'); e.target.value = ''; }} />
                <input ref={fileRefB} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f, 'b'); e.target.value = ''; }} />
            </div>
            {impErr && <div className="gt-banner no">{impErr}</div>}
            {imp && <>
                <div className="gt-banner ok">{imp.model}: {pct(imp.overall)} overall on {imp.tasks} tasks{imp.seconds !== null ? `, scored in ${imp.seconds}s` : ''}</div>
                <div className="gt-bars">{Object.entries(imp.byChart).map(([c, x]) => <div key={c}><span>{(CHART_LABEL as any)[c] ?? c}</span><i><u style={{ width: `${x as number}%` }} /></i><b>{x as number}%</b></div>)}</div>
            </>}
            {imp && impB && (() => {
                const rows: { label: string; a: number | null; b: number | null }[] = [{ label: 'Overall', a: imp.overall * 100, b: impB.overall * 100 }];
                CHARTS.forEach((c) => rows.push({ label: CHART_LABEL[c], a: typeof imp.byChart[c] === 'number' ? imp.byChart[c] : null, b: typeof impB.byChart[c] === 'number' ? impB.byChart[c] : null }));
                [1, 2, 3].forEach((k) => rows.push({ label: ['Easy', 'Medium', 'Hard', 'Expert'][k - 1], a: typeof imp.byDiff[String(k)] === 'number' ? imp.byDiff[String(k)] : null, b: typeof impB.byDiff[String(k)] === 'number' ? impB.byDiff[String(k)] : null }));
                return <>
                    <h3 className="gt-sub">Model comparison <button type="button" className="gt-link" onClick={clearImpB}>clear second model</button></h3>
                    <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th></th><th>{imp.model}</th><th>{impB.model}</th><th>Difference</th></tr></thead>
                        <tbody>{rows.map((r, ri) => { const d = r.a !== null && r.b !== null ? r.a - r.b : null; return <tr key={r.label} className="ks-row" style={{ animationDelay: `${ri * 55}ms` }}><td>{r.label}</td><td>{r.a === null ? '-' : `${r.a.toFixed(1)}%`}</td><td>{r.b === null ? '-' : `${r.b.toFixed(1)}%`}</td><td>{d === null ? '-' : `${d > 0 ? '+' : ''}${d.toFixed(1)} pp`}</td></tr>; })}</tbody></table></div>
                </>;
            })()}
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

const LAB_CONDS: { id: string; label: string; short: string; apply: (t: Task) => Task }[] = [
    { id: 'base', label: 'Baseline, full presentation', short: 'Baseline', apply: (t) => ({ ...t, style: { ...t.style, labels: true, grid: true, truncate: false } }) },
    { id: 'nolabels', label: 'Data labels removed', short: 'No labels', apply: (t) => ({ ...t, style: { ...t.style, labels: false, grid: true, truncate: false } }) },
    { id: 'truncate', label: 'Value axis truncated', short: 'Truncated axis', apply: (t) => (t.chart === 'pie' || t.chart === 'donut' || t.chart === 'scatter' || t.chart === 'stacked_bar' ? { ...t, style: { ...t.style, labels: true, grid: true, truncate: false } } : { ...t, style: { ...t.style, labels: true, grid: true, truncate: true } }) },
    { id: 'nogrid', label: 'Gridlines removed', short: 'No grid', apply: (t) => ({ ...t, style: { ...t.style, labels: true, grid: false, truncate: false } }) },
];

function Lab() {
    const [n, setN] = useState(300);
    const [res, setRes] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const sample = useMemo(() => { const t = makeTask(9001, 'bar', 2); return LAB_CONDS.map((c) => { const t2 = c.apply(t); return { label: c.short, t: t2, dr: draw(t2) }; }); }, []);
    const [live, setLive] = useState<{ done: number; rows: any[] } | null>(null);
    const run = () => {
        setBusy(true);
        setRes(null);
        setTimeout(async () => {
            const r = rng(4242);
            const rows = PROFILES.map((p) => ({ name: p.name, cells: LAB_CONDS.map(() => ({ ok: 0, n: 0 })) }));
            let rejected = 0;
            for (let i = 0; i < n; i++) {
                const t0 = makeTask(9000 + i, CHARTS[i % 7], 2);
                LAB_CONDS.forEach((c, ci) => {
                    const t = c.apply(t0);
                    if (!verify(t, draw(t)).ok) { rejected++; return; }
                    rows.forEach((row, ri) => { row.cells[ci].n++; row.cells[ci].ok += +isCorrect(t, simulate(t, PROFILES[ri], r)); });
                });
                if (i % 25 === 24 || i === n - 1) { setLive({ done: (i + 1) / n, rows: rows.map((row) => ({ name: row.name, cells: row.cells.map((c) => ({ ...c })) })) }); await new Promise((r2) => setTimeout(r2, 0)); }
            }
            setRes({ rows, n, rejected });
            setLive(null);
            setBusy(false);
        }, 30);
    };
    const headline = () => {
        if (!res) return null;
        let best: { ci: number; drop: number } | null = null;
        for (let ci = 1; ci < LAB_CONDS.length; ci++) {
            let dsum = 0;
            res.rows.forEach((row: any) => { dsum += row.cells[0].ok / row.cells[0].n - row.cells[ci].ok / row.cells[ci].n; });
            const drop = (dsum / res.rows.length) * 100;
            if (!best || drop > best.drop) best = { ci, drop };
        }
        if (!best) return null;
        const b = best as { ci: number; drop: number };
        const gridRow = res.rows.map((row: any) => Math.abs(row.cells[0].ok / row.cells[0].n - row.cells[3].ok / row.cells[3].n) * 100);
        const gridMax = Math.max(...gridRow);
        return b.drop > 0.5
            ? `Biggest breaker: ${LAB_CONDS[b.ci].label.toLowerCase()} - the three readers lose ${b.drop.toFixed(1)}pp on average. Gridlines barely matter (worst case ${gridMax.toFixed(1)}pp).`
            : `No condition moved the readers by more than half a point on this run.`;
    };
    const exportCsv = () => {
        if (!res) return;
        const lines = ['solver,condition,accuracy_pct,delta_vs_baseline_pp', ...res.rows.flatMap((row: any) => row.cells.map((c: any, ci: number) => [row.name, LAB_CONDS[ci].short, ((c.ok / c.n) * 100).toFixed(1), ci === 0 ? '0.0' : ((c.ok / c.n - row.cells[0].ok / row.cells[0].n) * 100).toFixed(1)].join(',')))];
        downloadText('kestrel-lab.csv', lines.join('\n'), 'text/csv');
    };
    return <div className="gt-page">
        <section className="gt-card">
            <h2>The lab: what breaks a chart reader?</h2>
            <p>A live ablation study. Fresh tasks are generated once, then re-drawn under controlled conditions - labels removed, axis truncated, gridlines removed - and every variant is re-verified by the read-back check before the simulated readers score it. Same data, same answers, different presentation: the table shows what presentation alone does to accuracy. The <code>sim-</code> readers are noise models of imperfect reading, not real AI models.</p>
            <div className="gt-row"><label className="gt-field inline">Tasks per condition<select value={n} onChange={(e) => setN(Number(e.target.value))}>{[150, 300, 700].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
                <button type="button" className="gt-btn" disabled={busy} onClick={run}>{busy ? 'Running...' : 'Run the experiment'}</button>
                {res && <button type="button" className="gt-btn alt" onClick={exportCsv}>Export CSV</button>}</div>
            <div className="gt-grid four">{sample.map((s) => <article key={s.label} className="gt-card gt-mini">
                <ChartView t={s.t} dr={s.dr} canonical />
                <div className="gt-card-head mini"><span className="gt-chip neutral">{s.label}</span></div>
            </article>)}</div>
            <p className="gt-hint centre">One task, four presentations. Truncation applies to bar and line charts only.</p>
            {busy && live && <div className="gt-livebox">
                <div className="gt-row between"><span className="gt-hint">Re-drawing and scoring {n} tasks under four conditions</span><b className="gt-count">{Math.round(live.done * 100)}%</b></div>
                <div className="gt-progress"><i style={{ width: `${live.done * 100}%` }} /></div>
                <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>Reader</th>{LAB_CONDS.map((c) => <th key={c.id}>{c.short}</th>)}</tr></thead><tbody>{live.rows.map((row: any) => <tr key={row.name}><td>{row.name}</td>{row.cells.map((c: any, ci: number) => { const a = c.n ? c.ok / c.n : 0; return <td key={ci} style={{ background: c.n ? heatBg(a) : undefined }}><b><TN v={a * 100} fmt={(x) => x.toFixed(1) + '%'} /></b></td>; })}</tr>)}</tbody></table></div>
            </div>}
            {res && <>
                <div className="gt-banner ok">{headline()}</div>
                <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>Reader</th>{LAB_CONDS.map((c) => <th key={c.id}>{c.short}</th>)}</tr></thead>
                    <tbody>{res.rows.map((row: any, ri: number) => <tr key={row.name} className="ks-row" style={{ animationDelay: `${ri * 90}ms` }}><td>{row.name}</td>{row.cells.map((c: any, ci: number) => { const a = (c.ok / c.n) * 100; const d = ci === 0 ? 0 : (c.ok / c.n - row.cells[0].ok / row.cells[0].n) * 100; return <td key={ci} style={{ background: heatBg(c.ok / c.n) }}><b>{a.toFixed(1)}%</b>{ci > 0 && <span className="gt-delta">{d > 0 ? '+' : ''}{d.toFixed(1)}</span>}</td>; })}</tr>)}</tbody></table></div>
                <p className="gt-hint">{res.rejected} variants rejected by the read-back check and excluded. Numbers in brackets are percentage points vs baseline. Seeds and the noise stream are fixed, so re-running reproduces this table exactly.</p>
            </>}
        </section>
    </div>;
}

function Table({ rows }: { rows: { name: string; all: number; d: number[] }[] }) {
    return <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>Solver</th><th>Overall</th><th>Easy</th><th>Medium</th><th>Hard</th></tr></thead>
        <tbody>{rows.map((r, ri) => <tr key={r.name} className="ks-row" style={{ animationDelay: `${ri * 80}ms` }}><td>{r.name}</td><td style={{ background: heatBg(r.all) }}><b>{pct(r.all)}</b></td>{r.d.map((x, i) => <td key={i} style={{ background: heatBg(x) }}>{pct(x)}</td>)}</tr>)}</tbody></table></div>;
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
                <label className="gt-field inline">Chart<select value={chart} onChange={(e) => setChart(e.target.value as any)}><option value="any">All original types</option>{CHARTS_ALL.map((c) => <option key={c} value={c}>{CHART_LABEL[c]}</option>)}</select></label>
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
    const duels = loadDuelRec();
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
    const exportMd = () => {
        const pct = (o: number, t: number) => (t ? `${Math.round((100 * o) / t)}%` : '-');
        const sec = (title: string, rows: { label: string; o: number; t: number }[]) => [`## ${title}`, '', '| Group | Correct | Total | Accuracy |', '|---|---|---|---|', ...rows.map((r) => `| ${r.label} | ${r.o} | ${r.t} | ${pct(r.o, r.t)} |`), ''];
        const md = ['# Kestrel stats report', '', `Answers: ${n}. Correct: ${ok} (${pct(ok, n)}).`, '', ...sec('By chart', by('chart', (v) => CHART_LABEL[v as ChartType] || v)), ...sec('By skill', by('skill', (v) => v.replace('_', ' '))), ...sec('By difficulty', by('diff', (v) => ['Easy', 'Medium', 'Hard', 'Expert'][Number(v) - 1] || v))].join('\n');
        downloadText('kestrel-stats.md', md, 'text/markdown');
    };
    const clear = () => { try { localStorage.removeItem('kestrel-history'); localStorage.removeItem('kestrel-alltime'); localStorage.removeItem('kestrel-duels'); } catch { /* private mode */ } setHist([]); };
    const ticks = hist.slice(-48);
    return <div className="gt-page">
        <section className="gt-card">
            <h2>Your stats</h2>
            <p>Every answer you give in Studio is stored in this browser only. Nothing leaves the device.</p>
            {n === 0 ? <p className="gt-hint">No answers yet. Solve a few tasks in Studio and come back.</p> : <>
                <div className="gt-stats">
                    <div><b><TN v={ok} fmt={(x) => String(Math.round(x))} />/{n}</b><span>correct</span></div>
                    <div><b><TN v={ok / n} fmt={pct} /></b><span>accuracy</span></div>
                    <div><b>{(hist.reduce((a, h) => a + h.secs, 0) / n).toFixed(0)}s</b><span>avg time</span></div>
                    <div><b>{hist.filter((h) => h.ok).length > 0 ? Math.max(...hist.map((h) => h.secs)) + 's' : '-'}</b><span>slowest</span></div>
                    {duels.w + duels.l > 0 && <div><b>{duels.w}-{duels.l}</b><span>duels won-lost</span></div>}
                </div>
                <h3 className="gt-sub">Last {ticks.length} answers</h3>
                <div className="gt-ticks">{ticks.map((h, i) => <i key={i} className={h.ok ? 'ok' : ''} title={`${h.id} · ${h.ok ? 'correct' : 'missed'}`} />)}</div>
                <h3 className="gt-sub">By chart type</h3>
                <div className="gt-bars">{by('chart', (v) => CHART_LABEL[v as ChartType]).map((r) => <div key={r.label}><span>{r.label}</span><i><u style={{ width: `${(r.o / r.t) * 100}%` }} /></i><b>{r.o}/{r.t}</b></div>)}</div>
                <h3 className="gt-sub">By difficulty</h3>
                <div className="gt-bars">{by('diff', (v) => ['Easy', 'Medium', 'Hard', 'Expert'][Number(v) - 1]).map((r) => <div key={r.label}><span>{r.label}</span><i><u style={{ width: `${(r.o / r.t) * 100}%` }} /></i><b>{r.o}/{r.t}</b></div>)}</div>
                <h3 className="gt-sub">By skill</h3>
                <div className="gt-bars">{by('skill', (v) => v.replace('_', ' ')).map((r) => <div key={r.label}><span>{r.label}</span><i><u style={{ width: `${(r.o / r.t) * 100}%` }} /></i><b>{r.o}/{r.t}</b></div>)}</div>
                <h3 className="gt-sub">Recent</h3>
                <div className="gt-scroll"><table className="gt-table wide"><thead><tr><th>Task</th><th>Chart</th><th>Difficulty</th><th>Skill</th><th>Result</th><th>Time</th></tr></thead>
                    <tbody>{hist.slice(-12).reverse().map((h, i) => <tr key={h.id + i}><td>{h.id}</td><td>{CHART_LABEL[h.chart]}</td><td>{['Easy', 'Medium', 'Hard', 'Expert'][h.diff - 1]}</td><td>{h.skill.replace('_', ' ')}</td><td>{h.ok ? 'correct' : 'missed'}</td><td>{h.secs}s</td></tr>)}</tbody></table></div>
                <div className="gt-row btns"><button type="button" className="gt-btn alt" onClick={exportCsv}>Export history (CSV)</button><button type="button" className="gt-btn alt" onClick={exportMd}>Export report (Markdown)</button>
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
        <ul><li><b>Studio</b> - solve generated tasks live, with per-chart accuracy, streaks, timing, shareable task links, all-time stats, a 60-second sprint mode, duels against simulated solver profiles and a training mode that targets your weakest skill.</li><li><b>Factory</b> - batch-generate verified datasets and export JSONL, CSV, a zip of chart PNGs, or an eval pack (images plus a prompts JSONL) ready for benchmarking a vision model. Build a custom task from your own numbers, or re-verify any exported JSONL row independently.</li><li><b>Benchmark</b> - score solver profiles by difficulty, chart type and skill, in the browser or via the Python package, export the run as CSV or a Markdown report, and import one or two real models' results.json files to rank or compare them next to the profiles.</li><li><b>Lab</b> - a live ablation study: the same verified tasks re-drawn with labels removed, axis truncated or gridlines removed, showing exactly what presentation alone does to reader accuracy.</li><li><b>Real-world data</b> - switch Studio or Factory to real data: population, life expectancy, renewable energy share, internet use and GDP per capita for nine countries from the World Bank (CC BY 4.0), bundled so it works offline. Tasks built on it go through the same read-back check.</li><li><b>Eval runner</b> - a one-file Python script from the Factory tab scores any OpenAI-compatible vision endpoint against an eval pack and writes results.json.</li><li><b>Stats</b> - your answer history stays in the browser: accuracy by chart, difficulty and skill, recent tasks, CSV export.</li><li><b>Reproducible</b> - same seed, same question, answer and PNG bytes, every time.</li></ul>
        <h3>Evidence</h3>
        <ul><li>{PY.n} of {PY.n} tasks pass the pixel round trip; {PY.mut.caught_by_verifier} of {PY.mut.answer_changing_mutations} deliberately altered pictures were rejected.</li><li>Same seed, same question, answer and PNG bytes ({PY.rep.identical_png_bytes} of {PY.rep.n}).</li><li>{PY.div.unique_datasets} unique datasets, near-duplicate rate {pct(PY.dup)}.</li></ul>
        <h3>Data sources</h3>
        <p>Synthetic tasks are generated from a seed. Real-world tasks use <a href="https://data.worldbank.org" target="_blank" rel="noreferrer">World Bank World Development Indicators</a> (SP.POP.TOTL, SP.DYN.LE00.IN, EG.FEC.RNEW.ZS, IT.NET.USER.ZS, NY.GDP.PCAP.CD) under CC BY 4.0, fetched from the World Bank API on 2026-12-05. Figures are the published values, rescaled (millions, US$ thousands) and rounded.</p>
        <h3>Built to extend</h3>
        <p>The Python package ships an adapter for any OpenAI-compatible endpoint, so a live vision model can be benchmarked against the same verified task set with one command.</p>
    </section></div>;
}

function App() {
    const [tab, setTab] = useState<Tab>(() => { if (parseQuizHash()) return 'quiz'; if (builderHash()) return 'builder'; if (examHash()) return 'arena'; const q = new URLSearchParams(window.location.search).get('tab'); return (['studio', 'factory', 'bench', 'lab', 'code', 'arena', 'quiz', 'd3', 'builder', 'proof', 'insights', 'audit', 'runs', 'atlas', 'course', 'data', 'stats', 'about'] as Tab[]).includes(q as Tab) ? (q as Tab) : 'studio'; });
    const tabs: [Tab, string][] = [['studio', 'Studio'], ['factory', 'Factory'], ['bench', 'Benchmark'], ['lab', 'Lab'], ['code', 'Code'], ['arena', 'Arena'], ['quiz', 'Quiz'], ['d3', '3D'], ['builder', 'Builder'], ['proof', 'Proof'], ['insights', 'Insights'], ['audit', 'Audit'], ['runs', 'Leaderboard'], ['atlas', 'Atlas'], ['course', 'Course'], ['data', 'Samples'], ['stats', 'Stats'], ['about', 'About']];
    useEffect(() => {
        if (reducedMotion()) return;
        let raf = 0;
        const mv = (e: PointerEvent) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { document.documentElement.style.setProperty('--mx', `${e.clientX}px`); document.documentElement.style.setProperty('--my', `${e.clientY}px`); }); };
        window.addEventListener('pointermove', mv);
        return () => { window.removeEventListener('pointermove', mv); cancelAnimationFrame(raf); };
    }, []);
    useEffect(() => { document.documentElement.dataset.tab = tab; }, [tab]);
    useEffect(() => { const l = tabs.find(([k]) => k === tab); document.title = l ? `${l[1]} - Kestrel` : 'Kestrel: chart tests with verified answers'; }, [tab]);
    const [tour, setTour] = useState(() => { try { return !localStorage.getItem('kestrel-toured') && !window.location.hash; } catch { return false; } });
    const [pal, setPal] = useState(false);
    const [help, setHelp] = useState(false);
    const [explain, setExplain] = useState(false);
    useEffect(() => { try { if (localStorage.getItem('kestrel-calm')) document.documentElement.classList.add('ks-calm'); } catch { /* private mode */ } }, []);
    const closeTour = () => { setTour(false); try { localStorage.setItem('kestrel-toured', '1'); } catch { /* private mode */ } };
    useEffect(() => {
        const h = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null, typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal((p) => !p); return; }
            if (e.key === '?' && !typing) { e.preventDefault(); setHelp((p) => !p); }
            if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
                const now = Date.now();
                if (e.key === 'g') { (window as any).__ksG = now; return; }
                const MAP: Record<string, Tab> = { s: 'studio', f: 'factory', b: 'bench', l: 'lab', c: 'code', q: 'quiz', '3': 'd3', e: 'builder', r: 'arena', p: 'proof', i: 'insights', u: 'audit', o: 'runs', m: 'atlas', k: 'course', d: 'data', t: 'stats', a: 'about' };
                if (now - ((window as any).__ksG || 0) < 1200 && MAP[e.key]) { (window as any).__ksG = 0; setTab(MAP[e.key]); }
            }
        };
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    }, []);
    const cmds: Cmd[] = useMemo(() => [
        ...tabs.map(([k, l]) => ({ id: 'go-' + k, label: `Go to ${l}`, hint: 'section', run: () => setTab(k) })),
        { id: 'tour', label: 'Replay the welcome tour', run: () => setTour(true) },
        { id: 'keys', label: 'Show keyboard shortcuts', hint: '?', run: () => setHelp(true) },
        ...CHARTS_ALL.map((c) => ({ id: 'chart-' + c, label: `Studio: ${CHART_LABEL[c]} task`, hint: 'quick start', run: () => { setTab('studio'); window.location.hash = `#${Math.floor(Math.random() * 90000) + 1}/${c}/2`; } })),
        { id: 'realtask', label: 'Studio: real World Bank data task', hint: 'quick start', run: () => { setTab('studio'); window.location.hash = `#${Math.floor(Math.random() * 90000) + 1}/bar/2/r`; } },
        { id: 'explain', label: 'How answers are verified', run: () => setExplain(true) },
        { id: 'calm', label: 'Toggle reduced motion', run: () => { const on = document.documentElement.classList.toggle('ks-calm'); try { if (on) localStorage.setItem('kestrel-calm', '1'); else localStorage.removeItem('kestrel-calm'); } catch { /* private mode */ } } },
        { id: 'copy', label: 'Copy link to Kestrel', run: () => { try { navigator.clipboard.writeText('https://kestrel-vtf.pages.dev/'); } catch { /* clipboard blocked */ } } },
        { id: 'daily', label: 'Daily challenge (same task for everyone today)', run: () => { const d = new Date(), seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(), ch = ['bar', 'hbar', 'grouped_bar', 'line', 'pie', 'scatter', 'lollipop', 'area', 'donut'][seed % 9]; setTab('studio'); window.location.hash = `#${seed}/${ch}/2`; } },
        { id: 'random', label: 'Random Studio task', run: () => { setTab('studio'); window.location.hash = `#${Math.floor(Math.random() * 90000) + 1}/bar/2`; } },
    ], []);
    return <div className="gt-app">
        {tour && <Tour onClose={closeTour} />}
        {pal && <Palette cmds={cmds} onClose={() => setPal(false)} />}
        {help && <Help onClose={() => setHelp(false)} />}
        {explain && <Explain onClose={() => setExplain(false)} />}
        <a className="ks-skip" href="#ks-main" onClick={(e) => { e.preventDefault(); document.getElementById('ks-main')?.focus(); }}>Skip to content</a>
        <header className="gt-bar">
            <div className="gt-brand"><Logo /><div><b>Kestrel</b></div><span className="gt-live"><i />live</span><button type="button" className="ks-kbtn" aria-label="Open command palette" onClick={() => setPal(true)}>Ctrl K</button><PwaChip /></div>
            <nav aria-label="Sections" ref={(el) => { el?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }}>{tabs.map(([k, l]) => <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{l}</button>)}</nav>
        </header>
        <main key={tab} id="ks-main" tabIndex={-1} className="gt-fade">{tab === 'studio' ? <Studio /> : tab === 'factory' ? <Factory onPractice={(t) => { try { localStorage.setItem('kestrel-custom', JSON.stringify(t)); } catch { /* private mode */ } setTab('studio'); }} /> : tab === 'bench' ? <Bench /> : tab === 'lab' ? <Lab /> : tab === 'code' ? <CodeLab /> : tab === 'quiz' ? <Quiz /> : tab === 'arena' ? <Arena /> : tab === 'd3' ? <Studio3D /> : tab === 'builder' ? <Builder onPractice={(t) => { try { localStorage.setItem('kestrel-custom', JSON.stringify(t)); } catch { /* private mode */ } window.history.replaceState(null, '', window.location.pathname); setTab('studio'); }} /> : tab === 'course' ? <Course /> : tab === 'atlas' ? <Atlas /> : tab === 'runs' ? <Runs /> : tab === 'audit' ? <Audit /> : tab === 'insights' ? <Insights /> : tab === 'proof' ? <Proof /> : tab === 'data' ? <Data /> : tab === 'stats' ? <Stats /> : <About />}</main>
    </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
