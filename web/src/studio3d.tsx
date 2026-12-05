import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chart3D } from './chart3d';
import { optionsFor } from './chart';
import { fmtAnswer } from './gen';
import { draw3, isCorrect3, KIND3_LABEL, KINDS3, makeTask3, verify3, type Kind3 } from './gen3d';

const DIFFS = ['Easy', 'Medium', 'Hard'];

export function Studio3D() {
    const [kind, setKind] = useState<Kind3>('bar3d');
    const [diff, setDiff] = useState<1 | 2 | 3>(2);
    const [seed, setSeed] = useState(11);
    const [yaw, setYaw] = useState(32), [pitch, setPitch] = useState(32);
    const [spin, setSpin] = useState(false);
    const [picked, setPicked] = useState<string | null>(null);
    const [num, setNum] = useState('');
    const [done, setDone] = useState<null | boolean>(null);
    const [showRead, setShowRead] = useState(false);
    const [score, setScore] = useState({ n: 0, ok: 0 });
    const [sweep, setSweep] = useState<null | { n: number; pass: number; err: number }>(null);
    const t3 = useMemo(() => makeTask3(seed, kind, diff), [seed, kind, diff]);
    const task = t3.task;
    const dr = useMemo(() => draw3(t3, { yaw, pitch }), [t3, yaw, pitch]);
    const v = useMemo(() => verify3(t3, dr), [t3, dr]);
    const numeric = task.atype === 'number' || task.atype === 'count';
    const opts = numeric ? [] : t3.surf ? (t3.surf.atype === 'boolean' ? ['Yes', 'No'] : t3.surf.options) : optionsFor(task);
    const reset = () => { setPicked(null); setNum(''); setDone(null); setShowRead(false); setSweep(null); };
    const go = (s: number) => { setSeed(s); reset(); };
    const submit = (g: string) => { if (done !== null || g === '') return; const ok = isCorrect3(t3, g); setDone(ok); setScore((s) => ({ n: s.n + 1, ok: s.ok + +ok })); };
    useEffect(() => {
        if (!spin) return;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setSpin(false); return; }
        let raf = 0, last = performance.now();
        const tick = (now: number) => { setYaw((y) => (y + (now - last) * 0.02) % 360); last = now; raf = requestAnimationFrame(tick); };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [spin]);
    const drag = useRef<{ x: number; y: number } | null>(null);
    useEffect(() => {
        const h = (e: KeyboardEvent) => {
            const tg = e.target as HTMLElement;
            if (tg && ['INPUT', 'SELECT', 'TEXTAREA'].includes(tg.tagName)) return;
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key === 'n' || e.key === 'N') go(seed + 1);
            const k = Number(e.key);
            if (k >= 1 && k <= opts.length && done === null) { setPicked(opts[k - 1]); submit(opts[k - 1]); }
        };
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    });
    const runSweep = () => {
        let pass = 0, n = 0, err = 0;
        for (const p of [20, 35, 50, 65]) for (let y = 0; y < 360; y += 10) { const r = verify3(t3, draw3(t3, { yaw: y, pitch: p })); n++; if (r.ok && r.err < 1e-6) pass++; err = Math.max(err, r.err); }
        setSweep({ n, pass, err });
    };
    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <div className="gt-card-head"><span className="gt-chip">{KIND3_LABEL[kind]}</span><span className="gt-chip neutral">{DIFFS[diff - 1]}</span><span className="gt-chip neutral">{task.skill.replace('_', ' ')}</span><span className="gt-chip neutral">{score.ok}/{score.n} this session</span></div>
            <div key={task.id + kind} className="gt-enter k3-wrap"
                onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }}
                onPointerMove={(e) => { if (!drag.current) return; const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y; drag.current = { x: e.clientX, y: e.clientY }; setYaw((y) => (y + dx * 0.6 + 360) % 360); setPitch((p) => Math.max(12, Math.min(72, p + dy * 0.35))); }}
                onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
                <Chart3D t3={t3} dr={dr} readback={showRead && done !== null ? v.rec : null} />
            </div>
            <p className="gt-hint">Drag the chart to rotate it. The verifier reads it back at any angle.</p>
            <div className="gt-row">
                <label className="k3-sl">Yaw <input type="range" min={0} max={359} value={Math.round(yaw)} onChange={(e) => setYaw(Number(e.target.value))} aria-label="Yaw" /></label>
                <label className="k3-sl">Pitch <input type="range" min={12} max={72} value={Math.round(pitch)} onChange={(e) => setPitch(Number(e.target.value))} aria-label="Pitch" /></label>
                <button type="button" className="gt-btn alt" aria-pressed={spin} id="k3-spin" onClick={() => setSpin(!spin)}>{spin ? 'Stop turning' : 'Auto-rotate'}</button>
            </div>
            {done !== null && <div className="gt-row"><button type="button" className="gt-btn alt" aria-pressed={showRead} onClick={() => setShowRead(!showRead)}>{showRead ? 'Hide verifier read-back' : 'See what the verifier read'}</button>{showRead && <span className="gt-hint">Amber marks: values rebuilt from the projected shapes alone, max error {v.err.toFixed(3)}.</span>}</div>}
            <h2 className="gt-q">{task.question}</h2>
            <div className="gt-opts">
                {opts.map((o, oi) => <button key={o} type="button" className="gt-opt" aria-pressed={picked === o} data-state={done !== null && String(isCorrect3(t3, o)) === 'true' ? 'right' : undefined} disabled={done !== null} onClick={() => { setPicked(o); submit(o); }}><kbd>{oi + 1}</kbd>{o}</button>)}
                {numeric && <form className="gt-numform" onSubmit={(e) => { e.preventDefault(); submit(num); }}>
                    <input inputMode="decimal" placeholder="Number" value={num} disabled={done !== null} onChange={(e) => setNum(e.target.value)} aria-label="Your answer" />
                    <button type="submit" className="gt-btn" disabled={done !== null || num === ''}>Check</button></form>}
            </div>
            {done === null
                ? <div className="gt-row between"><button type="button" className="gt-link" onClick={() => setDone(false)}>Give up and show the answer</button></div>
                : <div className={`gt-result ${done ? 'ok' : 'no'}`} role="status"><b>{done ? 'Correct.' : 'The answer is'}</b> {t3.surf ? (t3.surf.atype === 'boolean' ? (t3.surf.answer ? 'Yes' : 'No') : String(t3.surf.answer)) : fmtAnswer(task, task.answer)}
                    <button type="button" className="gt-btn gt-next" onClick={() => go(seed + 1)}>Next task</button></div>}
        </section>
        <aside className="gt-side">
            <section className="gt-card">
                <h3>3D chart</h3>
                <label className="gt-field">Type
                    <select value={kind} onChange={(e) => { setKind(e.target.value as Kind3); reset(); }}>{KINDS3.map((k) => <option key={k} value={k}>{KIND3_LABEL[k]}</option>)}</select></label>
                <label className="gt-field">Difficulty
                    <div className="gt-seg">{DIFFS.map((l, i) => <button key={l} type="button" aria-pressed={diff === i + 1} onClick={() => { setDiff((i + 1) as 1 | 2 | 3); reset(); }}>{l}</button>)}</div></label>
                <label className="gt-field">Seed
                    <span className="gt-seedrow"><input type="number" value={seed} onChange={(e) => go(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
                        <button type="button" className="gt-btn alt" onClick={() => go(Math.floor(Math.random() * 100000))}>Random</button></span></label>
                <p className="gt-hint">Same seed, same task. Keys: 1 to 9 answer, N next.</p>
            </section>
            <section className="gt-card">
                <h3>Verification <span className={`gt-badge ${v.ok ? 'ok' : 'no'}`}>{v.ok ? 'Verified' : 'Rejected'}</span></h3>
                <p className="gt-hint">The view is an orthographic projection with a printed yaw, pitch and scale. The reader measures only projected shapes: {kind === 'pie3d' ? 'slice boundaries on the rim, undoing the tilt' : 'the vertical distance from floor point to top point, undoing the foreshortening'}. It never sees the data.</p>
                <dl className="gt-dl">
                    <dt>Ground truth</dt><dd>{done !== null ? (t3.surf ? (t3.surf.atype === 'boolean' ? (t3.surf.answer ? 'Yes' : 'No') : String(t3.surf.answer)) : fmtAnswer(task, task.answer)) : 'hidden until you answer'}</dd>
                    <dt>Read from drawing</dt><dd>{done !== null ? (typeof v.recovered === 'boolean' ? (v.recovered ? 'Yes' : 'No') : typeof v.recovered === 'number' ? v.recovered.toFixed(1) : String(v.recovered)) : 'hidden until you answer'}</dd>
                    <dt>Data error</dt><dd>{v.err.toExponential(1)} {kind === 'pie3d' ? 'pp' : 'units'}</dd>
                </dl>
                <div className="gt-row"><button type="button" className="gt-btn alt" id="k3-sweep" onClick={runSweep}>Verify 144 angles</button></div>
                {sweep && <p className="gt-hint" id="k3-sweepres" role="status">{sweep.pass} of {sweep.n} views verified (36 yaws at 4 pitches), max error {sweep.err.toExponential(1)}.</p>}
            </section>
        </aside>
    </div>;
}
