import React, { useEffect, useMemo, useRef, useState } from 'react';

export type Cmd = { id: string; label: string; hint?: string; run: () => void };

// First-visit tour: three short steps that explain what Kestrel does.
const STEPS = [
    { h: 'Charts with answers that are provable', p: 'Kestrel generates a chart together with a question. The answer is computed from the data, not guessed.' },
    { h: 'Then it reads its own picture', p: 'The drawn shapes are read back the way a reader would, and the answer is recomputed from pixels alone. If the two disagree, the task is rejected. 350 of 350 pass, and 213 of 213 deliberately altered pictures are caught.' },
    { h: 'Use it your way', p: 'Solve tasks in Studio, race a simulated solver, write JavaScript in Code, play a Quiz, or generate verified datasets in Factory. Press Ctrl or Cmd + K any time to jump anywhere.' },
];
export function Tour({ onClose }: { onClose: () => void }) {
    const [i, setI] = useState(0);
    const btn = useRef<HTMLButtonElement>(null);
    useEffect(() => { btn.current?.focus(); }, [i]);
    useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
    const s = STEPS[i], last = i === STEPS.length - 1;
    return <div className="ks-overlay" role="dialog" aria-modal="true" aria-label="Welcome to Kestrel" onClick={onClose}>
        <div className="ks-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ks-steps" aria-hidden="true">{STEPS.map((_x, k) => <i key={k} className={k <= i ? 'on' : ''} />)}</div>
            <span className="ks-kicker">Step {i + 1} of {STEPS.length}</span>
            <h2>{s.h}</h2><p>{s.p}</p>
            <div className="gt-row btns">
                <button ref={btn} type="button" className="gt-btn" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? 'Start exploring' : 'Next'}</button>
                <button type="button" className="gt-btn alt" onClick={onClose}>Skip</button>
            </div>
        </div>
    </div>;
}

export function Palette({ cmds, onClose }: { cmds: Cmd[]; onClose: () => void }) {
    const [q, setQ] = useState('');
    const [k, setK] = useState(0);
    const list = useMemo(() => { const s = q.trim().toLowerCase(); return s ? cmds.filter((c) => (c.label + ' ' + (c.hint ?? '')).toLowerCase().includes(s)) : cmds; }, [q, cmds]);
    useEffect(() => { setK(0); }, [q]);
    const run = (c?: Cmd) => { if (!c) return; onClose(); c.run(); };
    return <div className="ks-overlay top" role="dialog" aria-modal="true" aria-label="Command palette" onClick={onClose}>
        <div className="ks-pal" onClick={(e) => e.stopPropagation()}>
            <input autoFocus placeholder="Type a command or section..." value={q} aria-label="Search commands" onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') onClose();
                    else if (e.key === 'ArrowDown') { e.preventDefault(); setK(Math.min(list.length - 1, k + 1)); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); setK(Math.max(0, k - 1)); }
                    else if (e.key === 'Enter') { e.preventDefault(); run(list[k]); }
                }} />
            <ul role="listbox">{list.length === 0 && <li className="none">Nothing matches</li>}
                {list.map((c, i) => <li key={c.id} role="option" aria-selected={i === k} className={i === k ? 'on' : ''} onMouseEnter={() => setK(i)} onClick={() => run(c)}><span>{c.label}</span>{c.hint && <em>{c.hint}</em>}</li>)}</ul>
            <div className="ks-palfoot">Up and down to move, Enter to run, Esc to close</div>
        </div>
    </div>;
}

const KEYS: [string, string][] = [['Ctrl or Cmd + K', 'Command palette'], ['?', 'This help'], ['G then S, F, B, L, C, Q, R, 3, E, P, I, U, O, M, K, D, T, A', 'Go to Studio, Factory, Benchmark, Lab, Code, Quiz, Arena, 3D, Builder, Proof, Insights, Audit, Leaderboard, Atlas, Course, Samples, Stats, About'], ['1 to 9', 'Pick an answer option (Studio, Quiz)'], ['N or Enter', 'Next task or question'], ['Left and Right', 'Move between marks on a focused chart'], ['Ctrl or Cmd + Enter', 'Run code (Code tab)'], ['Esc', 'Close dialogs']];
export function Help({ onClose }: { onClose: () => void }) {
    useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
    return <div className="ks-overlay" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={onClose}>
        <div className="ks-modal" onClick={(e) => e.stopPropagation()}>
            <span className="ks-kicker">Shortcuts</span><h2>Keyboard</h2>
            <dl className="gt-dl">{KEYS.map(([a, b]) => <React.Fragment key={a}><dt><kbd className="ks-kbd">{a}</kbd></dt><dd>{b}</dd></React.Fragment>)}</dl>
            <button type="button" className="gt-btn" autoFocus onClick={onClose}>Close</button>
        </div>
    </div>;
}

export function Explain({ onClose }: { onClose: () => void }) {
    useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
    return <div className="ks-overlay" role="dialog" aria-modal="true" aria-label="How Kestrel verifies answers" onClick={onClose}>
        <div className="ks-modal" onClick={(e) => e.stopPropagation()}>
            <span className="ks-kicker">Verification</span><h2>How an answer is proven</h2>
            <ol className="ks-steps">
                <li><b>Generate.</b> A seeded generator makes the data, the chart and the question. The answer is computed from the data.</li>
                <li><b>Draw.</b> The chart is drawn as shapes: bars, points, slices, lines.</li>
                <li><b>Read back.</b> A separate reader measures only the drawn shapes and the axis, then recomputes the answer from those measurements.</li>
                <li><b>Compare.</b> If the two answers differ, the task is thrown away. Altered renders are rejected too.</li>
                <li><b>Replay.</b> The same seed gives the same question, answer and PNG bytes every time.</li>
            </ol>
            <p className="gt-hint">Record: 350 of 350 round trips, 213 of 213 altered renders rejected.</p>
            <button type="button" className="gt-btn" autoFocus onClick={onClose}>Close</button>
        </div>
    </div>;
}
