// Kestrel 3D charts. Same contract as the 2D forms: the answer comes from the data, the chart is drawn as
// projected shapes, and a separate reader recomputes the answer from those shapes alone.
//
// How 3D is verified (honest definition): the view is an orthographic projection with a known yaw, pitch and
// scale, printed on the chart like an axis calibration. The reader never sees the data. It measures
//   - bars and surface points: the vertical screen distance between the floor point and the top point, then
//     undoes the known vertical foreshortening (cos of pitch) and the axis scale;
//   - pies: the screen position of each slice boundary on the rim, then undoes the known tilt (the ellipse
//     squash) and the known start angle to get each slice angle.
// The check passes at every angle, so the tab can sweep a full turn and verify each frame.
import { answerFrom, isCorrect, makeTask, rng, type Data, type Task } from './gen';

export type Kind3 = 'bar3d' | 'pie3d' | 'surface';
export const KINDS3: Kind3[] = ['bar3d', 'pie3d', 'surface'];
export const KIND3_LABEL: Record<Kind3, string> = { bar3d: '3D bar', pie3d: '3D pie', surface: '3D surface' };
export type View3 = { yaw: number; pitch: number };
export const W3 = 640, H3 = 400;
export const HW = 4; // world height of the value axis

export type Shape3 =
    | { k: 'box'; s: string; i: number; pts: number[][]; base: number[]; top: number[]; depth: number }
    | { k: 'vert'; s: string; i: number; p: number[]; b: number[]; depth: number }
    | { k: 'wedge3'; i: number; p0: number[]; p1: number[] };
export type Drawing3 = {
    kind: Kind3; view: View3; sc: number; cx: number; cy: number; ymax: number; shapes: Shape3[];
    n: number; k: number; names: string[]; gx: number; gz: number;
    pie?: { cx: number; cy: number; R: number; ky: number; a0: number };
};
export type Task3 = { kind: Kind3; task: Task; surf?: SurfTpl };
export type SurfTpl = { id: string; text: string; atype: 'number' | 'category' | 'boolean'; answer: string | number | boolean; tol: number; options: string[]; params: any };

const rad = (d: number) => (d * Math.PI) / 180;
const niceCeil = (v: number) => { const mag = 10 ** Math.floor(Math.log10(Math.max(v, 1))); for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * mag >= v) return m * mag; return 10 * mag; };

// ---------------------------------------------------------------- tasks
const SURF_TITLES = ['Soil moisture across a field', 'Signal strength over a floor plan', 'Footfall across a market', 'Temperature over a hot plate', 'Wind speed over a ridge'];
export function makeTask3(seed: number, kind: Kind3, diff: 1 | 2 | 3): Task3 {
    if (kind === 'bar3d') return { kind, task: makeTask(seed, 'grouped_bar', diff) };
    if (kind === 'pie3d') return { kind, task: makeTask(seed, 'pie', diff) };
    const r = rng(seed * 7919 + 13);
    const nc = diff === 1 ? 5 : diff === 2 ? 6 : 7, nr = diff === 1 ? 4 : diff === 2 ? 5 : 6;
    for (let attempt = 0; attempt < 500; attempt++) {
        const bumps = Array.from({ length: r.int(2, 3) }, () => ({ x: r.uni(0, nc - 1), y: r.uni(0, nr - 1), h: r.uni(35, 70), w: r.uni(1.1, 1.9) }));
        const cats = Array.from({ length: nc }, (_x, i) => `C${i + 1}`), rows = Array.from({ length: nr }, (_x, j) => `R${j + 1}`);
        const series: Record<string, number[]> = {};
        rows.forEach((rn, j) => { series[rn] = cats.map((_c, i) => Math.round(18 + bumps.reduce((a, b) => a + b.h * Math.exp(-(((i - b.x) ** 2 + (j - b.y) ** 2) / (2 * b.w * b.w))), 0))); });
        const flat = Object.values(series).flat(), hi = Math.max(...flat), lo = Math.min(...flat), span = hi - lo;
        const data: Data = { categories: cats, series, unit: 'units', points: [], xl: '', yl: '', mode: 'surface' };
        const cellList = rows.flatMap((rn, j) => cats.map((c, i) => ({ rn, c, v: series[rn][i], i, j }))).sort((a, b) => b.v - a.v);
        const gapOk = cellList[0].v - cellList[1].v >= Math.max(3, 0.06 * span);
        const pick = r.int(0, 3);
        let tpl: SurfTpl | null = null;
        if (pick === 0) { const c = r.pick(cats), rn = r.pick(rows); tpl = { id: 's_value', text: `What is the height at row ${rn}, column ${c}? (units)`, atype: 'number', answer: series[rn][cats.indexOf(c)], tol: Math.max(3, 0.06 * hi), options: [], params: { c, rn } }; }
        else if (pick === 1 && gapOk) tpl = { id: 's_peak_col', text: 'In which column is the highest point of the surface?', atype: 'category', answer: cellList[0].c, tol: 0, options: cats, params: {} };
        else if (pick === 2 && gapOk) tpl = { id: 's_peak_row', text: 'In which row is the highest point of the surface?', atype: 'category', answer: cellList[0].rn, tol: 0, options: rows, params: {} };
        else if (pick === 3) { const a = r.pick(cellList), b = r.pick(cellList); if (a !== b && Math.abs(a.v - b.v) >= Math.max(4, 0.12 * span)) tpl = { id: 's_cmp', text: `Is the surface higher at row ${a.rn}, column ${a.c} than at row ${b.rn}, column ${b.c}?`, atype: 'boolean', answer: a.v > b.v, tol: 0, options: ['Yes', 'No'], params: { a, b } }; }
        if (!tpl) continue;
        let h = 0; const key = JSON.stringify([data, tpl.id, tpl.params]); for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
        const task = { id: h.toString(16).padStart(8, '0'), seed, chart: 'grouped_bar', diff, template: tpl.id, skill: tpl.id === 's_value' ? 'reading' : tpl.id === 's_cmp' ? 'comparison' : 'extreme', question: tpl.text, answer: tpl.answer, atype: tpl.atype === 'category' ? 'category' : tpl.atype, tol: tpl.tol, params: tpl.params, data, style: { labels: false, grid: true, truncate: false, palette: 0 }, title: r.pick(SURF_TITLES), options: tpl.options } as Task;
        return { kind, task, surf: tpl };
    }
    throw new Error('no 3D task');
}

// Recompute the answer from a (recovered) Data object.
export function answer3(t: Task3, d: Data): string | number | boolean {
    const s = t.surf;
    if (!s) return answerFrom(t.task, d);
    const names = Object.keys(d.series);
    const cells = names.flatMap((rn) => d.categories.map((c, i) => ({ rn, c, v: d.series[rn][i] })));
    if (s.id === 's_value') return d.series[s.params.rn][d.categories.indexOf(s.params.c)];
    if (s.id === 's_cmp') return d.series[s.params.a.rn][d.categories.indexOf(s.params.a.c)] > d.series[s.params.b.rn][d.categories.indexOf(s.params.b.c)];
    const top = cells.reduce((b, x) => (x.v > b.v ? x : b), cells[0]);
    return s.id === 's_peak_col' ? top.c : top.rn;
}

// ---------------------------------------------------------------- projection
export function project(view: View3, sc: number, cx: number, cy: number) {
    const th = rad(view.yaw), ph = rad(view.pitch), ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph);
    return (X: number, Y: number, Z: number) => {
        const u = X * ct + Z * st, w = -X * st + Z * ct;
        return { x: cx + sc * u, y: cy - sc * (Y * cp + w * sp), w };
    };
}

export function draw3(t3: Task3, view: View3): Drawing3 {
    const t = t3.task, d = t.data, names = Object.keys(d.series), n = d.categories.length, k = names.length;
    if (t3.kind === 'pie3d') {
        const v = d.series[names[0]], tot = v.reduce((a, b) => a + b, 0);
        const R = 135, ky = Math.sin(rad(view.pitch)), cx = 250, cy = 205, a0 = rad(view.yaw) - Math.PI / 2;
        const at = (a: number) => [cx + R * Math.cos(a), cy + R * ky * Math.sin(a)];
        const shapes: Shape3[] = []; let a = a0;
        v.forEach((x, i) => { const a1 = a + (x / tot) * 2 * Math.PI; shapes.push({ k: 'wedge3', i, p0: at(a), p1: at(a1) }); a = a1; });
        return { kind: 'pie3d', view, sc: 1, cx, cy, ymax: 0, shapes, n, k, names, gx: 1, gz: 1, pie: { cx, cy, R, ky, a0 } };
    }
    const gx = 1.25, gz = t3.kind === 'surface' ? 1.25 : 1.5;
    const ymax = niceCeil(Math.max(...Object.values(d.series).flat()) * 1.12);
    const Xof = (i: number) => (i - (n - 1) / 2) * gx, Zof = (j: number) => (j - (k - 1) / 2) * gz;
    // fit the scene: project at scale 1, then scale and centre it in the frame
    const probe = project(view, 1, 0, 0);
    const xs: number[] = [], ys: number[] = [];
    for (const X of [Xof(0) - 0.8, Xof(n - 1) + 0.8]) for (const Z of [Zof(0) - 0.8, Zof(k - 1) + 0.8]) for (const Y of [0, HW]) { const p = probe(X, Y, Z); xs.push(p.x); ys.push(p.y); }
    const bx = Math.max(...xs) - Math.min(...xs), by = Math.max(...ys) - Math.min(...ys);
    const sc = Math.min(540 / bx, 285 / by);
    const cx = 330 - sc * (Math.max(...xs) + Math.min(...xs)) / 2, cy = 222 - sc * (Math.max(...ys) + Math.min(...ys)) / 2;
    const P = project(view, sc, cx, cy);
    const shapes: Shape3[] = [];
    names.forEach((s, j) => d.series[s].forEach((val, i) => {
        const X = Xof(i), Z = Zof(j), Y = (val / ymax) * HW;
        if (t3.kind === 'surface') {
            const p = P(X, Y, Z), b = P(X, 0, Z);
            shapes.push({ k: 'vert', s, i, p: [p.x, p.y], b: [b.x, b.y], depth: p.w });
        } else {
            const hw = 0.4, pts: number[][] = [];
            for (const xi of [0, 1]) for (const yi of [0, 1]) for (const zi of [0, 1]) { const p = P(X + (xi ? hw : -hw), yi ? Y : 0, Z + (zi ? hw : -hw)); pts.push([p.x, p.y]); }
            const top = P(X, Y, Z), base = P(X, 0, Z);
            shapes.push({ k: 'box', s, i, pts, base: [base.x, base.y], top: [top.x, top.y], depth: top.w });
        }
    }));
    return { kind: t3.kind, view, sc, cx, cy, ymax, shapes, n, k, names, gx, gz };
}

// ---------------------------------------------------------------- reader (sees shapes and the printed view only)
export function readBack3(t3: Task3, dr: Drawing3): Data {
    const d = t3.task.data, out: Data = { ...d, series: {}, points: [] };
    const names = Object.keys(d.series);
    if (dr.kind === 'pie3d' && dr.pie) {
        const { cx, cy, R, ky } = dr.pie;
        const ang = (p: number[]) => Math.atan2((p[1] - cy) / (R * ky), (p[0] - cx) / R);
        const ws = dr.shapes.filter((s) => s.k === 'wedge3') as Extract<Shape3, { k: 'wedge3' }>[];
        const mod = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        out.series = { [names[0]]: ws.map((w) => (mod(ang(w.p1) - ang(w.p0)) / (2 * Math.PI)) * 100) };
        return out;
    }
    names.forEach((s) => (out.series[s] = new Array(d.categories.length).fill(NaN)));
    const cp = Math.cos(rad(dr.view.pitch));
    for (const s of dr.shapes) {
        if (s.k === 'box') out.series[s.s][s.i] = ((s.base[1] - s.top[1]) / (dr.sc * cp) / HW) * dr.ymax;
        else if (s.k === 'vert') out.series[s.s][s.i] = ((s.b[1] - s.p[1]) / (dr.sc * cp) / HW) * dr.ymax;
    }
    return out;
}

export function verify3(t3: Task3, dr: Drawing3) {
    const rec = readBack3(t3, dr), d = t3.task.data;
    let err = 0;
    if (dr.kind === 'pie3d') {
        const nm = Object.keys(d.series)[0], v = d.series[nm], tot = v.reduce((a, b) => a + b, 0) || 1;
        v.forEach((x, i) => (err = Math.max(err, Math.abs((x / tot) * 100 - rec.series[nm][i]) || 0)));
    } else for (const s of Object.keys(d.series)) d.series[s].forEach((x, i) => (err = Math.max(err, Math.abs(x - rec.series[s][i]) || 0)));
    const pred = answer3(t3, rec);
    const ok = t3.surf ? (t3.surf.atype === 'number' ? Math.abs(Number(pred) - Number(t3.surf.answer)) <= t3.surf.tol : String(pred) === String(t3.surf.answer)) : isCorrect(t3.task, pred);
    return { ok, recovered: pred, rec, err };
}

export function isCorrect3(t3: Task3, given: any): boolean {
    if (t3.surf) {
        if (t3.surf.atype === 'number') return Math.abs(Number(given) - Number(t3.surf.answer)) <= t3.surf.tol;
        if (t3.surf.atype === 'boolean') return (typeof given === 'string' ? ['yes', 'true'].includes(given.trim().toLowerCase()) : !!given) === !!t3.surf.answer;
        return String(given).trim().toLowerCase() === String(t3.surf.answer).trim().toLowerCase();
    }
    return isCorrect(t3.task, given);
}
