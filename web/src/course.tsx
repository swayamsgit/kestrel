import React, { useMemo, useRef, useState } from 'react';
import { TaskCard } from './arena';
import { buildCert, checkCourseCert, emptyCourse, key, LESSON_N, LESSONS, LEVELS, PASS, passedAt, passedCount, recordAttempt, SKILL_LABEL, totals, UNLOCK, unlocked, lessonTasks, type CourseCert, type CourseState, type Lesson } from './coursecore';
import type { Check } from './proofcore';
import { downloadText } from './xport';
import type { Task } from './gen';

const LD = 'kestrel-course';
const load = (): CourseState => { try { const s = JSON.parse(localStorage.getItem(LD) || 'null'); return s && s.recs ? s : emptyCourse(); } catch { return emptyCourse(); } };
const save = (st: CourseState) => { try { localStorage.setItem(LD, JSON.stringify(st)); } catch { /* private mode */ } };

type Run = { lesson: Lesson; tasks: Task[]; idx: number; results: { ok: boolean; task: Task }[]; done: boolean };

export function Course() {
    const [st, setSt] = useState<CourseState>(load);
    const [run, setRun] = useState<Run | null>(null);
    const [cert, setCert] = useState<CourseCert | null>(null);
    const [paste, setPaste] = useState('');
    const [res, setRes] = useState<null | { ok: boolean; checks: Check[] }>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const t = totals(st), done = passedCount(st), complete = done === LESSONS.length;

    const start = (l: Lesson) => {
        const base = 1 + Math.floor(Math.random() * 90000);
        setRun({ lesson: l, tasks: lessonTasks(l, base), idx: 0, results: [], done: false });
        setCert(null);
    };
    const onDone = (ok: boolean) => {
        if (!run || run.done) return;
        const results = [...run.results, { ok, task: run.tasks[run.idx] }];
        if (results.length >= run.tasks.length) {
            timer.current = setTimeout(() => {
                const ns = recordAttempt(st, run.lesson, results);
                setSt(ns); save(ns);
                setRun({ ...run, results, done: true });
            }, 1300);
        } else {
            timer.current = setTimeout(() => setRun({ ...run, results, idx: run.idx + 1 }), 1300);
        }
    };
    const issue = async () => setCert(await buildCert(st));
    const check = async () => {
        try { setRes(await checkCourseCert(JSON.parse(paste))); } catch { setRes({ ok: false, checks: [{ name: 'Format', ok: false, note: 'That is not valid JSON' }] }); }
    };
    const levels = [1, 2, 3, 4];

    return <div className="gt-studio">
        <section className="gt-card gt-main">
            <h2>Course</h2>
            <p>A guided path through every chart-reading skill: seven skills over three levels, then four expert lessons. Pass a lesson with {PASS} of {LESSON_N} right. Finish all {LESSONS.length} and the course issues a hashed certificate that re-verifies every task you answered. Every answer also feeds Insights.</p>
            <div className="gt-progress" role="progressbar" aria-valuenow={done} aria-valuemax={LESSONS.length} aria-label="Lessons passed"><i style={{ width: `${(100 * done) / LESSONS.length}%` }} /></div>
            <p className="gt-note" id="cr-progress">{done} of {LESSONS.length} lessons passed{t.n ? `, ${t.ok} of ${t.n} answers right (${Math.round((100 * t.ok) / t.n)}%)` : ''}.</p>

            {run && !run.done && <div className="cr-run">
                <div className="gt-card-head"><span className="gt-chip">{SKILL_LABEL[run.lesson.skill]}</span><span className="gt-chip neutral">{LEVELS[run.lesson.diff - 1]}</span><span className="gt-chip neutral">task {run.idx + 1} of {run.tasks.length}</span></div>
                <TaskCard key={run.tasks[run.idx].id + run.idx} task={run.tasks[run.idx]} onDone={onDone} />
                <div className="gt-row"><button type="button" className="gt-btn" onClick={() => { if (timer.current) clearTimeout(timer.current); setRun(null); }}>Leave lesson</button></div>
            </div>}

            {run?.done && <div id="cr-summary" className={`gt-result ${run.results.filter((r) => r.ok).length >= PASS ? 'ok' : 'no'}`} role="status">
                <b>{run.results.filter((r) => r.ok).length >= PASS ? 'Lesson passed.' : 'Not yet.'}</b> {run.results.filter((r) => r.ok).length} of {run.results.length} right ({PASS} needed).
                <div className="gt-row">
                    <button type="button" id="cr-retry" className="gt-btn" onClick={() => start(run.lesson)}>Retry lesson</button>
                    <button type="button" className="gt-btn" onClick={() => setRun(null)}>Back to the map</button>
                </div>
            </div>}

            {!run && levels.map((d) => {
                const ls = LESSONS.filter((l) => l.diff === d);
                const open = d === 1 || passedAt(st, d - 1) >= UNLOCK;
                return <div key={d} className="cr-level">
                    <h3>{LEVELS[d - 1]}{!open && <span className="gt-chip neutral cr-lock">pass {UNLOCK} {LEVELS[d - 2]} lessons to open</span>}</h3>
                    <div className="cr-grid">{ls.map((l) => {
                        const rec = st.recs[key(l)];
                        const state = rec?.passed ? 'passed' : open ? (rec ? 'tried' : 'open') : 'locked';
                        return <button type="button" key={key(l)} className={`cr-lesson ${state}`} data-skill={l.skill} disabled={!open} aria-label={`${SKILL_LABEL[l.skill]} ${LEVELS[d - 1]}${rec ? `, best ${rec.ok} of ${rec.n}` : ''}${rec?.passed ? ', passed' : ''}`} onClick={() => start(l)}>
                            <b>{SKILL_LABEL[l.skill]}</b>
                            <span>{rec ? (rec.passed ? `${rec.ok}/${rec.n} passed` : `${rec.ok}/${rec.n} best`) : open ? 'start' : 'locked'}</span>
                        </button>;
                    })}</div>
                </div>;
            })}
        </section>

        <aside className="gt-side"><section className="gt-card">
            <h3>Mastery certificate</h3>
            {complete ? <>
                <p className="gt-note">Course complete. The certificate hashes your lesson record and every task seed; the checker rebuilds each chart from its seed and re-verifies the read-back.</p>
                {!cert && <button type="button" id="cr-issue" className="gt-btn" onClick={issue}>Issue certificate</button>}
                {cert && <><pre id="cr-cert" className="pf-cert">{JSON.stringify(cert, null, 2)}</pre>
                    <div className="gt-row"><button type="button" id="cr-copy" className="gt-btn" onClick={() => { const j = JSON.stringify(cert, null, 2); navigator.clipboard?.writeText(j).catch(() => undefined); setPaste(j); }}>Copy and load into checker</button>
                        <button type="button" id="cr-dl" className="gt-btn" onClick={() => downloadText('kestrel-course-cert.json', JSON.stringify(cert, null, 2), 'application/json')}>Download .json</button></div></>}
            </> : <p className="gt-note">Pass all {LESSONS.length} lessons ({done} so far) to issue the certificate.</p>}
            <h3>Check a certificate</h3>
            <textarea id="cr-paste" rows={6} value={paste} onChange={(e) => { setPaste(e.target.value); setRes(null); }} placeholder="Paste a course certificate" aria-label="Course certificate JSON" />
            <button type="button" id="cr-check" className="gt-btn" onClick={check} disabled={!paste.trim()}>Check</button>
            {res && <div id="cr-res" className={`gt-result ${res.ok ? 'ok' : 'no'}`} role="status"><b>{res.ok ? 'Valid certificate.' : 'Not valid.'}</b>
                {res.checks.map((c) => <p key={c.name} className="pf-line">{c.ok ? 'PASS' : 'FAIL'} {c.name}: {c.note}</p>)}</div>}
        </section></aside>
    </div>;
}
