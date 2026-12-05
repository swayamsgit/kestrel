// Kestrel, browser edition. Same design as the Python package in the repo:
// data -> question template -> ground truth from the data -> draw -> read the drawing back -> compare.

export type ChartType = 'bar' | 'hbar' | 'grouped_bar' | 'stacked_bar' | 'line' | 'pie' | 'scatter' | 'lollipop' | 'area' | 'donut';
export const CHARTS: ChartType[] = ['bar', 'hbar', 'grouped_bar', 'stacked_bar', 'line', 'pie', 'scatter'];
// Newer forms reuse the verified read-back of a base form: lollipop reads like bar, area like line, donut like pie.
export const CHARTS_ALL: ChartType[] = [...CHARTS, 'lollipop', 'area', 'donut'];
const BASE: Partial<Record<ChartType, ChartType>> = { lollipop: 'bar', area: 'line', donut: 'pie' };
export const bs = (c: ChartType): ChartType => BASE[c] ?? c;
export const CHART_LABEL: Record<ChartType, string> = {
    lollipop: 'Lollipop', area: 'Area', donut: 'Donut',
    bar: 'Bar', hbar: 'Horizontal bar', grouped_bar: 'Grouped bar', stacked_bar: 'Stacked bar', line: 'Line', pie: 'Pie', scatter: 'Scatter',
};

import { REAL } from './realdata';
export type Data = { categories: string[]; series: Record<string, number[]>; unit: string; points: number[][]; xl: string; yl: string; mode: string };
export type Style = { labels: boolean; grid: boolean; truncate: boolean; palette: number };
export type AnswerType = 'category' | 'number' | 'boolean' | 'count' | 'choice';
export type Task = {
    id: string; seed: number; chart: ChartType; diff: 1 | 2 | 3 | 4 | 4; template: string; skill: string; question: string;
    answer: string | number | boolean; atype: AnswerType; tol: number; params: any; data: Data; style: Style; title: string; options: string[]; src?: string;
};

// ---------------------------------------------------------------- random
export function rng(seed: number) {
    let a = (seed * 2654435761) >>> 0 || 1;
    const next = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const r = {
        next,
        int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
        uni: (lo: number, hi: number) => lo + next() * (hi - lo),
        pick: <T,>(xs: T[]): T => xs[Math.floor(next() * xs.length)],
        shuffle: <T,>(xs: T[]): T[] => { const o = xs.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; },
        gauss: () => { let u = 0; while (u === 0) u = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next()); },
    };
    return r;
}
type R = ReturnType<typeof rng>;

const THEMES: [string, string[], string, [number, number]][] = [
    ['Monthly sales by region', ['North', 'South', 'East', 'West', 'Central', 'Coastal', 'Hills', 'Metro', 'Valley'], 'units', [20, 180]],
    ['Fruit stall weekly stock', ['Apple', 'Mango', 'Banana', 'Grape', 'Papaya', 'Guava', 'Lychee', 'Pear', 'Plum'], 'kg', [15, 140]],
    ['Library visits by weekday', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Hol', 'Eve'], 'visits', [30, 260]],
    ['Streaming hours per genre', ['Drama', 'Comedy', 'Sci-fi', 'Docs', 'Anime', 'Sports', 'News', 'Kids', 'Music'], 'hours', [10, 95]],
    ['Cafe orders by drink', ['Latte', 'Mocha', 'Tea', 'Cold brew', 'Espresso', 'Chai', 'Matcha', 'Soda', 'Juice'], 'orders', [25, 220]],
    ['App downloads by country', ['India', 'Brazil', 'Japan', 'Kenya', 'Chile', 'Spain', 'Peru', 'Norway', 'Egypt'], 'k', [40, 400]],
];
const TIMES = [['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ['2015', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'], ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12']];
const SNAMES = ['Alpha', 'Bravo', 'Cedar', 'Delta'];
const SCAT: [string, string, string][] = [['Study hours vs exam score', 'Hours studied', 'Score'], ['Ad spend vs revenue', 'Ad spend', 'Revenue'], ['Temperature vs ice-cream sales', 'Temperature', 'Sales'], ['Engine size vs fuel economy', 'Engine size', 'km per litre']];
export const PALETTES = [['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#46f0f0'], ['#1f77b4', '#2ca02c', '#9467bd', '#e377c2', '#17becf', '#8c564b'], ['#d62728', '#ff7f0e', '#8c564b', '#bcbd22', '#7f3fbf', '#2a9d8f']];
const DIFF = {
    1: { ncat: [4, 5], nser: 1, labels: true, grid: false, truncate: false, gap: 0.12 },
    2: { ncat: [6, 7], nser: 2, labels: false, grid: true, truncate: false, gap: 0.08 },
    3: { ncat: [8, 9], nser: 3, labels: false, grid: true, truncate: true, gap: 0.05 },
    4: { ncat: [8, 9], nser: 3, labels: false, grid: true, truncate: true, gap: 0.04 },
} as const;

const niceCeil = (v: number) => { const mag = 10 ** Math.floor(Math.log10(Math.max(v, 1))); for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * mag >= v) return m * mag; return 10 * mag; };

// ---------------------------------------------------------------- data
function genReal(r: R, chart0: ChartType, diff: 1 | 2 | 3 | 4): { data: Data; title: string; src: string } {
    const chart = bs(chart0);
    const d = DIFF[diff];
    const codes = chart === 'pie' ? ['SP.POP.TOTL'] : Object.keys(REAL);
    const code = r.pick(codes), ind = REAL[code];
    const countries = Object.keys(ind.values), ny = ind.years.length;
    const src = `World Bank WDI ${code}`;
    const mk = (cats: string[], series: Record<string, number[]>, title: string) => ({ data: { categories: cats, series, unit: ind.unit, points: [], xl: '', yl: '', mode: 'real' } as Data, title, src });
    if (chart === 'line') {
        const k = Math.min(ny, r.int(d.ncat[0], d.ncat[1]) + 1), y0 = ny - k;
        const nser = d.nser === 1 ? 2 : d.nser;
        const cs = r.shuffle(countries).slice(0, nser);
        const series: Record<string, number[]> = {}; cs.forEach((c) => (series[c] = ind.values[c].slice(y0)));
        return mk(ind.years.slice(y0).map(String), series, `${ind.title}, ${ind.years[y0]} to ${ind.years[ny - 1]}`);
    }
    const n = Math.min(r.int(d.ncat[0], d.ncat[1]), chart === 'pie' ? 6 : 9, countries.length);
    const cats = r.shuffle(countries).slice(0, n);
    if (chart === 'grouped_bar') {
        const nser = d.nser === 1 ? 2 : d.nser;
        const idx = nser === 2 ? [ny - 1 - 6, ny - 1] : [ny - 1 - 10, ny - 1 - 5, ny - 1].filter((i) => i >= 0);
        const series: Record<string, number[]> = {};
        idx.forEach((i) => (series[String(ind.years[i])] = cats.map((c) => ind.values[c][i])));
        return mk(cats, series, `${ind.title} by country`);
    }
    return mk(cats, { [ind.title]: cats.map((c) => ind.values[c][ny - 1]) }, `${ind.title} by country, ${ind.years[ny - 1]}`);
}

function genData(r: R, chart0: ChartType, diff: 1 | 2 | 3 | 4, real = false): { data: Data; title: string; src?: string } {
    const chart = bs(chart0);
    if (real && chart !== 'scatter' && chart !== 'stacked_bar') return genReal(r, chart, diff);
    const d = DIFF[diff];
    if (chart === 'scatter') return genScatter(r, diff);
    const [title, pool, unit, lohi] = r.pick(THEMES);
    let [lo, hi] = lohi;
    let cats: string[];
    if (chart === 'line') cats = r.pick(TIMES).slice(0, Math.min(12, r.int(d.ncat[0], d.ncat[1]) + 1));
    else { let n = r.int(d.ncat[0], d.ncat[1]); if (chart === 'pie') n = Math.min(n, 6); cats = r.shuffle(pool).slice(0, n); }
    let nser: number = d.nser;
    if (chart === 'bar' || chart === 'hbar' || chart === 'pie') nser = 1; else if (nser === 1) nser = 2;
    if (chart === 'stacked_bar') { lo = Math.floor(lo / 2) + 5; hi = Math.floor(hi / 2) + 10; }
    const series: Record<string, number[]> = {};
    SNAMES.slice(0, nser).forEach((s) => {
        let v = r.int(lo, hi);
        series[s] = cats.map(() => {
            if (chart === 'line') { v = Math.min(hi, Math.max(lo, v + r.int(-Math.floor((hi - lo) / 4), Math.floor((hi - lo) / 4)))); return v; }
            if (chart === 'pie') return r.int(8, 60);
            return r.int(lo, hi);
        });
    });
    if (chart === 'line' && nser > 1) {
        const sep = Math.max(3, Math.floor(0.07 * (hi - lo)));
        cats.forEach((_c, i) => { const order = Object.keys(series).sort((a, b) => series[a][i] - series[b][i]); for (let k = 1; k < order.length; k++) if (series[order[k]][i] - series[order[k - 1]][i] < sep) series[order[k]][i] = series[order[k - 1]][i] + sep; });
    }
    return { data: { categories: cats, series, unit, points: [], xl: '', yl: '', mode: '' }, title };
}

function genScatter(r: R, diff: 1 | 2 | 3 | 4) {
    const [title, xl, yl] = r.pick(SCAT);
    const n = { 1: 18, 2: 28, 3: 40 }[diff];
    const mode = r.pick(['pos', 'neg', 'none', 'clusters']);
    const raw: number[][] = [];
    if (mode === 'clusters') {
        const centers: number[][] = [];
        for (let t = 0; t < 500 && centers.length < r.int(2, 4); t++) { const c = [r.uni(15, 85), r.uni(15, 85)]; if (centers.every((o) => Math.hypot(c[0] - o[0], c[1] - o[1]) > 38)) centers.push(c); }
        const per = Math.max(6, Math.floor(n / centers.length));
        centers.forEach((c) => { for (let i = 0; i < per; i++) { const a = r.uni(0, 6.2832), rad = 6.5 * Math.sqrt(r.next()); raw.push([c[0] + rad * Math.cos(a), c[1] + rad * Math.sin(a)]); } });
    } else {
        const sd = { 1: 6, 2: 9, 3: 12 }[diff];
        for (let i = 0; i < n; i++) {
            const x = r.uni(8, 92), nz = r.gauss() * sd;
            raw.push([x, mode === 'pos' ? 0.85 * x + 8 + nz : mode === 'neg' ? 94 - 0.85 * x + nz : r.uni(10, 90)]);
        }
    }
    const out: number[][] = [];
    for (const p0 of raw) {
        const p = [Math.min(96, Math.max(4, p0[0])), Math.min(96, Math.max(4, p0[1]))];
        if (out.every((q) => Math.hypot((p[0] - q[0]) * 5.5, (p[1] - q[1]) * 2.3) > 12)) out.push([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
    }
    return { data: { categories: [], series: {}, unit: '', points: out, xl, yl, mode }, title };
}

// ---------------------------------------------------------------- helpers
const first = (d: Data) => Object.keys(d.series)[0];
const allv = (d: Data) => Object.values(d.series).flat();
const span = (d: Data) => { const a = allv(d); return Math.max(...a) - Math.min(...a); };
const totals = (d: Data) => d.categories.map((_c, i) => Object.values(d.series).reduce((s, v) => s + v[i], 0));
const argmax = (v: number[]) => v.reduce((b, x, i) => (x > v[b] ? i : b), 0);
const argmin = (v: number[]) => v.reduce((b, x, i) => (x < v[b] ? i : b), 0);
const gapTop = (v: number[], g: number, top = true) => { const s = v.slice().sort((a, b) => (top ? b - a : a - b)); return s.length > 1 && Math.abs(s[0] - s[1]) >= g; };
function gapThreshold(v: number[], min: number) {
    const s = v.slice().sort((a, b) => a - b); let best: number | null = null, bd = 1e9;
    for (let i = 0; i + 1 < s.length; i++) if (s[i + 1] - s[i] >= min && Math.abs(i - s.length / 2) < bd) { bd = Math.abs(i - s.length / 2); best = (s[i] + s[i + 1]) / 2; }
    return best;
}
function components(pts: number[][], thr: number) {
    const p = pts.map((_x, i) => i); const f = (i: number): number => (p[i] === i ? i : (p[i] = f(p[i])));
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) <= thr) p[f(i)] = f(j);
    return new Set(pts.map((_x, i) => f(i))).size;
}
function corr(pts: number[][]) {
    const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
    let sxy = 0, sx = 0, sy = 0; pts.forEach((p) => { sxy += (p[0] - mx) * (p[1] - my); sx += (p[0] - mx) ** 2; sy += (p[1] - my) ** 2; });
    return sxy / (Math.sqrt(sx * sy) + 1e-9);
}

// ---------------------------------------------------------------- templates
type Tpl = { id: string; charts: ChartType[]; skill: string; atype: AnswerType; options?: string[];
    build: (r: R, d: Data, gap: number, c: ChartType) => any | null; text: (d: Data, p: any) => string; answer: (d: Data, p: any) => string | number | boolean; tol?: (d: Data, p: any) => number };
const ci = (d: Data, c: string) => d.categories.indexOf(c);
const maxS = (d: Data) => Math.max(...allv(d));
const multi = (d: Data) => Object.keys(d.series).length > 1;

export const TEMPLATES: Tpl[] = [
    { id: 'argmax', charts: ['bar', 'hbar', 'stacked_bar'], skill: 'extreme', atype: 'category',
      build: (_r, d, g, c) => { const v = c === 'stacked_bar' ? totals(d) : d.series[first(d)]; return gapTop(v, Math.max(1, g * (Math.max(...v) - Math.min(...v))), true) ? { st: c === 'stacked_bar' } : null; },
      text: (_d, p) => (p.st ? 'Which category has the highest total?' : 'Which category has the highest value?'),
      answer: (d, p) => d.categories[argmax(p.st ? totals(d) : d.series[first(d)])] },
    { id: 'argmin', charts: ['bar', 'hbar', 'stacked_bar'], skill: 'extreme', atype: 'category',
      build: (_r, d, g, c) => { const v = c === 'stacked_bar' ? totals(d) : d.series[first(d)]; return gapTop(v, Math.max(1, g * (Math.max(...v) - Math.min(...v))), false) ? { st: c === 'stacked_bar' } : null; },
      text: (_d, p) => (p.st ? 'Which category has the lowest total?' : 'Which category has the lowest value?'),
      answer: (d, p) => d.categories[argmin(p.st ? totals(d) : d.series[first(d)])] },
    { id: 'read_value', charts: ['bar', 'hbar', 'grouped_bar', 'line'], skill: 'reading', atype: 'number',
      build: (r, d) => ({ s: r.pick(Object.keys(d.series)), c: r.pick(d.categories) }),
      text: (d, p) => (multi(d) ? `What is the value of ${p.s} for ${p.c}? (${d.unit})` : `What is the value for ${p.c}? (${d.unit})`),
      answer: (d, p) => d.series[p.s][ci(d, p.c)], tol: (d) => 0.05 * maxS(d) },
    { id: 'difference', charts: ['bar', 'hbar'], skill: 'arithmetic', atype: 'number',
      build: (r, d, g) => { const [a, b] = r.shuffle(d.categories); const v = d.series[first(d)]; return Math.abs(v[ci(d, a)] - v[ci(d, b)]) < 1.5 * g * span(d) ? null : { a, b }; },
      text: (d, p) => `By how much do ${p.a} and ${p.b} differ? (${d.unit})`,
      answer: (d, p) => Math.abs(d.series[first(d)][ci(d, p.a)] - d.series[first(d)][ci(d, p.b)]), tol: (d) => 0.08 * maxS(d) },
    { id: 'compare', charts: ['bar', 'hbar', 'pie'], skill: 'comparison', atype: 'boolean',
      build: (r, d, g) => { const [a, b] = r.shuffle(d.categories); const v = d.series[first(d)]; return Math.abs(v[ci(d, a)] - v[ci(d, b)]) < Math.max(1, g * span(d)) ? null : { a, b }; },
      text: (_d, p) => `Is ${p.a} larger than ${p.b}?`, answer: (d, p) => d.series[first(d)][ci(d, p.a)] > d.series[first(d)][ci(d, p.b)] },
    { id: 'count_above', charts: ['bar', 'hbar'], skill: 'counting', atype: 'count',
      build: (_r, d, g) => { const v = d.series[first(d)]; const t = gapThreshold(v, Math.max(1.5, g * span(d))); if (t === null) return null; const n = v.filter((x) => x > t).length; return n === 0 || n === v.length ? null : { t: Math.round(t * 10) / 10 }; },
      text: (_d, p) => `How many categories have a value above ${p.t}?`, answer: (d, p) => d.series[first(d)].filter((x) => x > p.t).length },
    { id: 'best_series', charts: ['grouped_bar', 'stacked_bar', 'line'], skill: 'legend_mapping', atype: 'category',
      build: (r, d, g) => { const c = r.pick(d.categories); const v = Object.values(d.series).map((s) => s[ci(d, c)]); return gapTop(v, Math.max(1, g * span(d))) ? { c } : null; },
      text: (_d, p) => `In ${p.c}, which series has the highest value?`,
      answer: (d, p) => Object.keys(d.series).reduce((b, s) => (d.series[s][ci(d, p.c)] > d.series[b][ci(d, p.c)] ? s : b)) },
    { id: 'series_peak', charts: ['grouped_bar', 'stacked_bar'], skill: 'legend_mapping', atype: 'category',
      build: (r, d, g) => { const s = r.pick(Object.keys(d.series)); return gapTop(d.series[s], Math.max(1, g * span(d))) ? { s } : null; },
      text: (_d, p) => `For series ${p.s}, which category has its highest value?`, answer: (d, p) => d.categories[argmax(d.series[p.s])] },
    { id: 'stack_total', charts: ['stacked_bar'], skill: 'arithmetic', atype: 'number',
      build: (r, d) => ({ c: r.pick(d.categories) }), text: (d, p) => `What is the total for ${p.c}? (${d.unit})`,
      answer: (d, p) => Object.values(d.series).reduce((s, v) => s + v[ci(d, p.c)], 0), tol: (d) => 0.06 * Math.max(...totals(d)) },
    { id: 'line_peak', charts: ['line'], skill: 'extreme', atype: 'category',
      build: (r, d, g) => { const s = r.pick(Object.keys(d.series)); return gapTop(d.series[s], Math.max(1, 0.6 * g * span(d))) ? { s } : null; },
      text: (d, p) => (multi(d) ? `At which point does ${p.s} peak?` : 'At which point does the line peak?'), answer: (d, p) => d.categories[argmax(d.series[p.s])] },
    { id: 'net_trend', charts: ['line'], skill: 'trend', atype: 'choice', options: ['increase', 'decrease'],
      build: (r, d) => { const s = r.pick(Object.keys(d.series)); const v = d.series[s]; return Math.abs(v[v.length - 1] - v[0]) < 0.25 * span(d) ? null : { s }; },
      text: (d, p) => (multi(d) ? `Comparing the first and last point, did ${p.s} increase or decrease?` : 'Comparing the first and last point, did the line increase or decrease?'),
      answer: (d, p) => (d.series[p.s][d.series[p.s].length - 1] > d.series[p.s][0] ? 'increase' : 'decrease') },
    { id: 'biggest_jump', charts: ['line'], skill: 'trend', atype: 'category',
      build: (r, d, g) => { const s = r.pick(Object.keys(d.series)); const v = d.series[s]; const j = v.slice(1).map((x, i) => Math.abs(x - v[i])).sort((a, b) => b - a); return j.length < 3 || j[0] - j[1] < Math.max(2, 0.8 * g * span(d)) ? null : { s }; },
      text: (d, p) => (multi(d) ? `Between which two consecutive points does ${p.s} change the most?` : 'Between which two consecutive points does the line change the most?'),
      answer: (d, p) => { const v = d.series[p.s]; let b = 0; for (let i = 0; i + 1 < v.length; i++) if (Math.abs(v[i + 1] - v[i]) > Math.abs(v[b + 1] - v[b])) b = i; return `${d.categories[b]}-${d.categories[b + 1]}`; } },
    { id: 'lines_cross', charts: ['line'], skill: 'trend', atype: 'boolean',
      build: (_r, d, g) => { const n = Object.keys(d.series); if (n.length < 2) return null; const df = d.series[n[0]].map((x, i) => x - d.series[n[1]][i]); return Math.min(...df.map(Math.abs)) < Math.max(2, 0.5 * g * span(d)) ? null : { a: n[0], b: n[1] }; },
      text: (_d, p) => `Do the lines for ${p.a} and ${p.b} cross at any point?`,
      answer: (d, p) => { const df = d.series[p.a].map((x, i) => x - d.series[p.b][i]); return df.some((x, i) => i > 0 && x * df[i - 1] < 0); } },
    { id: 'pie_largest', charts: ['pie'], skill: 'extreme', atype: 'category',
      build: (_r, d) => { const v = d.series[first(d)]; return gapTop(v, Math.max(3, 0.12 * v.reduce((a, b) => a + b, 0) / v.length)) ? {} : null; },
      text: () => 'Which slice is the largest?', answer: (d) => d.categories[argmax(d.series[first(d)])] },
    { id: 'pie_share', charts: ['pie'], skill: 'arithmetic', atype: 'number',
      build: (r, d) => ({ c: r.pick(d.categories) }), text: (_d, p) => `What percentage of the pie is ${p.c}?`,
      answer: (d, p) => { const v = d.series[first(d)]; return (100 * v[ci(d, p.c)]) / v.reduce((a, b) => a + b, 0); }, tol: () => 3 },
    { id: 'pie_half', charts: ['pie'], skill: 'arithmetic', atype: 'boolean',
      build: (r, d) => { const want = r.int(0, 1) === 1; const v = d.series[first(d)]; const t = v.reduce((x, y) => x + y, 0); for (let k = 0; k < 60; k++) { const [a, b] = r.shuffle(d.categories); const s = (v[ci(d, a)] + v[ci(d, b)]) / t; const ths = r.shuffle([0.25, 1 / 3, 0.5, 0.6]).filter((th) => Math.abs(s - th) >= 0.06 && (s > th) === want); if (ths.length) return { a, b, th: ths[0] }; } return null; },
      text: (_d, p) => `Do ${p.a} and ${p.b} together make up more than ${p.th === 0.25 ? 'a quarter' : p.th === 0.6 ? '60%' : p.th === 0.5 ? 'half' : 'a third'} of the pie?`,
      answer: (d, p) => { const v = d.series[first(d)]; return v[ci(d, p.a)] + v[ci(d, p.b)] > p.th * v.reduce((x, y) => x + y, 0); } },
    { id: 'correlation', charts: ['scatter'], skill: 'trend', atype: 'choice', options: ['positive', 'negative', 'none'],
      build: (_r, d) => { const c = Math.abs(corr(d.points)); return d.mode === 'clusters' || (c > 0.25 && c < 0.55) ? null : {}; },
      text: () => 'Is the relationship between the two variables positive, negative or is there no clear relationship?',
      answer: (d) => { const c = corr(d.points); return c > 0.4 ? 'positive' : c < -0.4 ? 'negative' : 'none'; } },
    { id: 'points_above', charts: ['scatter'], skill: 'counting', atype: 'count',
      build: (_r, d) => { const ys = d.points.map((p) => p[1]); const t = gapThreshold(ys, 2.2); if (t === null) return null; const n = ys.filter((y) => y > t).length; return n === 0 || n === ys.length ? null : { t: Math.round(t * 10) / 10 }; },
      text: () => 'How many points lie above the dashed horizontal line?', answer: (d, p) => d.points.filter((q) => q[1] > p.t).length },
    { id: 'cluster_count', charts: ['scatter'], skill: 'counting', atype: 'count',
      build: (_r, d) => (d.mode === 'clusters' ? {} : null), text: () => 'How many separate clusters of points are there?', answer: (d) => components(d.points, 14) },
];


// Expert tier: multi-step reasoning, ratios, comparisons across series, trends and estimates without labels.
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const sortedDesc = (v: number[]) => v.slice().sort((a, b) => b - a);
const pairOf = (r: R, d: Data) => { const [a, b] = r.shuffle(d.categories); return [a, b]; };
export const EXPERT: Tpl[] = [
    { id: 'x_ratio_twice', charts: ['bar', 'hbar'], skill: 'ratio', atype: 'boolean',
      build: (r, d) => { const want = r.int(0, 1) === 1; const v = d.series[first(d)]; for (let k = 0; k < 40; k++) { const [a, b] = pairOf(r, d); const q = v[ci(d, a)] / v[ci(d, b)]; if (!(Math.abs(q - 2) < 0.35 || q < 0.3 || q > 6) && (q > 2) === want) return { a, b }; } return null; },
      text: (_d, p) => `Is ${p.a} more than twice as large as ${p.b}?`, answer: (d, p) => d.series[first(d)][ci(d, p.a)] > 2 * d.series[first(d)][ci(d, p.b)] },
    { id: 'x_ratio_times', charts: ['bar', 'hbar'], skill: 'ratio', atype: 'number',
      build: (r, d) => { const [a, b] = pairOf(r, d); const v = d.series[first(d)]; const q = v[ci(d, a)] / v[ci(d, b)]; return q < 1.3 || q > 6 ? null : { a, b }; },
      text: (_d, p) => `${p.a} is about how many times ${p.b}? (one decimal)`, answer: (d, p) => d.series[first(d)][ci(d, p.a)] / d.series[first(d)][ci(d, p.b)], tol: () => 0.3 },
    { id: 'x_top2_sum', charts: ['bar', 'hbar'], skill: 'multi_step', atype: 'number',
      build: (_r, d) => { const s = sortedDesc(d.series[first(d)]); return s[1] - s[2] < 0.06 * span(d) ? null : {}; },
      text: (d) => `What is the combined value of the two highest categories? (${d.unit})`, answer: (d) => { const s = sortedDesc(d.series[first(d)]); return s[0] + s[1]; }, tol: (d) => 0.1 * maxS(d) },
    { id: 'x_above_mean', charts: ['bar', 'hbar'], skill: 'multi_step', atype: 'count',
      build: (_r, d) => { const v = d.series[first(d)], m = sum(v) / v.length; return v.some((x) => Math.abs(x - m) < 0.07 * span(d)) ? null : {}; },
      text: () => 'How many categories are above the average of all categories?', answer: (d) => { const v = d.series[first(d)], m = sum(v) / v.length; return v.filter((x) => x > m).length; } },
    { id: 'x_widest_gap', charts: ['grouped_bar'], skill: 'cross_series', atype: 'category',
      build: (_r, d) => { const n = Object.keys(d.series); const gp = d.categories.map((_c, i) => Math.abs(d.series[n[0]][i] - d.series[n[1]][i])); const s = sortedDesc(gp); return s[0] - s[1] < 0.07 * span(d) ? null : { a: n[0], b: n[1] }; },
      text: (_d, p) => `In which category is the gap between ${p.a} and ${p.b} the widest?`, answer: (d, p) => d.categories[argmax(d.categories.map((_c, i) => Math.abs(d.series[p.a][i] - d.series[p.b][i])))] },
    { id: 'x_series_total', charts: ['grouped_bar', 'stacked_bar', 'line'], skill: 'cross_series', atype: 'category',
      build: (_r, d) => { const t = Object.values(d.series).map(sum); const s = sortedDesc(t); return s[0] - s[1] < 0.07 * sum(t) / t.length ? null : {}; },
      text: () => 'Which series has the highest total across all categories?', answer: (d) => { const n = Object.keys(d.series); return n[argmax(n.map((s) => sum(d.series[s])))]; } },
    { id: 'x_stack_share', charts: ['stacked_bar'], skill: 'ratio', atype: 'number',
      build: (r, d) => ({ c: r.pick(d.categories), s: r.pick(Object.keys(d.series)) }),
      text: (_d, p) => `What percentage of ${p.c}'s total comes from series ${p.s}?`, answer: (d, p) => (100 * d.series[p.s][ci(d, p.c)]) / Object.values(d.series).reduce((a, v) => a + v[ci(d, p.c)], 0), tol: () => 5 },
    { id: 'x_growth_pct', charts: ['line'], skill: 'trend', atype: 'number',
      build: (r, d) => { const s = r.pick(Object.keys(d.series)); const v = d.series[s]; return v[0] < 0.2 * maxS(d) || Math.abs(v[v.length - 1] - v[0]) < 0.12 * v[0] ? null : { s }; },
      text: (d, p) => `By roughly what percentage did ${p.s} change from the first point to the last? (negative if it fell)`, answer: (d, p) => { const v = d.series[p.s]; return (100 * (v[v.length - 1] - v[0])) / v[0]; }, tol: () => 8 },
    { id: 'x_line_gap', charts: ['line'], skill: 'cross_series', atype: 'category',
      build: (_r, d) => { const n = Object.keys(d.series); const gp = d.categories.map((_c, i) => Math.abs(d.series[n[0]][i] - d.series[n[1]][i])); const s = sortedDesc(gp); return s[0] - s[1] < 0.07 * span(d) ? null : { a: n[0], b: n[1] }; },
      text: (_d, p) => `At which point are ${p.a} and ${p.b} furthest apart?`, answer: (d, p) => d.categories[argmax(d.categories.map((_c, i) => Math.abs(d.series[p.a][i] - d.series[p.b][i])))] },
    { id: 'x_pie_top2', charts: ['pie'], skill: 'multi_step', atype: 'number',
      build: (_r, d) => { const s = sortedDesc(d.series[first(d)]); return s[1] - s[2] < 0.04 * sum(s) ? null : {}; },
      text: () => 'What share of the pie do the two largest slices make together? (%)', answer: (d) => { const v = d.series[first(d)]; const s = sortedDesc(v); return (100 * (s[0] + s[1])) / sum(v); }, tol: () => 4 },
    { id: 'x_pie_ratio', charts: ['pie'], skill: 'ratio', atype: 'number',
      build: (r, d) => { const [a, b] = pairOf(r, d); const v = d.series[first(d)]; const q = v[ci(d, a)] / v[ci(d, b)]; return q < 1.4 || q > 6 ? null : { a, b }; },
      text: (_d, p) => `${p.a} is about how many times the size of ${p.b}? (one decimal)`, answer: (d, p) => d.series[first(d)][ci(d, p.a)] / d.series[first(d)][ci(d, p.b)], tol: () => 0.35 },
];

export function makeTask(seed: number, chart?: ChartType, diff?: 1 | 2 | 3, real = false): Task {
    const r = rng(seed);
    const c = chart ?? r.pick(CHARTS);
    const bc = bs(c);
    const df = (diff ?? r.pick([1, 2, 3])) as 1 | 2 | 3 | 4;
    const cfg = DIFF[df];
    for (let attempt = 0; attempt < 400; attempt++) {
        const { data, title, src } = genData(r, c, df, real);
        for (const t of r.shuffle((df === 4 ? EXPERT : TEMPLATES).filter((x) => x.charts.includes(bc)))) {
            const p = t.build(r, data, cfg.gap, bc);
            if (p === null) continue;
            const style: Style = { labels: cfg.labels, grid: cfg.grid, truncate: cfg.truncate && bc !== 'pie' && bc !== 'scatter' && bc !== 'stacked_bar', palette: r.int(0, 2) };
            const answer = t.answer(data, p);
            let h = 0; const key = JSON.stringify([c, data, t.id, p]); for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
            return { id: h.toString(16).padStart(8, '0'), seed, chart: c, diff: df, template: t.id, skill: t.skill, question: t.text(data, p), answer, atype: t.atype,
                tol: t.tol ? t.tol(data, p) : 0, params: p, data, style, title, options: t.options ?? [], ...(src ? { src } : {}) };
        }
    }
    throw new Error('no task');
}

export function isCorrect(t: Task, pred: any): boolean {
    if (pred === null || pred === undefined) return false;
    if (t.atype === 'number') return Math.abs(Number(pred) - Number(t.answer)) <= t.tol;
    if (t.atype === 'count') return Math.round(Number(pred)) === Number(t.answer);
    if (t.atype === 'boolean') return (typeof pred === 'string' ? ['yes', 'true'].includes(pred.trim().toLowerCase()) : !!pred) === !!t.answer;
    return String(pred).trim().toLowerCase() === String(t.answer).trim().toLowerCase();
}
export const answerFrom = (t: Task, d: Data) => [...TEMPLATES, ...EXPERT].find((x) => x.id === t.template)!.answer(d, t.params);

// ---------------------------------------------------------------- drawing (a list of shapes) + calibration
export const VW = 640, VH = 400, PL = 64, PR = 614, PT = 80, PB = 320;
export type Shape =
    | { k: 'rect'; x: number; y: number; w: number; h: number; fill: string; s: string; i: number }
    | { k: 'dot'; cx: number; cy: number; r: number; fill: string; s: string; i: number }
    | { k: 'poly'; pts: number[][]; stroke: string; s: string }
    | { k: 'wedge'; a0: number; a1: number; fill: string; i: number }
    | { k: 'hline'; v: number };
export type Drawing = { shapes: Shape[]; ymin: number; ymax: number; colors: Record<string, string>; pie?: { cx: number; cy: number; R: number } };

export function draw(t: Task): Drawing {
    const tc = bs(t.chart);
    const d = t.data, pal = PALETTES[t.style.palette];
    const names = Object.keys(d.series);
    const shapes: Shape[] = [];
    const colors: Record<string, string> = {}; names.forEach((s, j) => (colors[s] = pal[j]));
    if (tc === 'scatter') {
        d.points.forEach((p, i) => shapes.push({ k: 'dot', cx: PL + (p[0] / 100) * (PR - PL), cy: PB - (p[1] / 100) * (PB - PT), r: 3.4, fill: pal[0], s: '', i }));
        if (t.template === 'points_above') shapes.push({ k: 'hline', v: t.params.t });
        return { shapes, ymin: 0, ymax: 100, colors };
    }
    if (tc === 'pie') {
        const v = d.series[names[0]], tot = v.reduce((a, b) => a + b, 0); let a = 0;
        v.forEach((x, i) => { const f = x / tot; shapes.push({ k: 'wedge', a0: a, a1: a + f, fill: pal[i], i }); a += f; });
        return { shapes, ymin: 0, ymax: 0, colors, pie: { cx: 190, cy: 200, R: 150 } };
    }
    const tops = tc === 'stacked_bar' ? totals(d) : allv(d);
    const ymax = niceCeil(Math.max(...tops) * 1.18);
    const ymin = t.style.truncate ? Math.floor((Math.min(...allv(d)) * 0.55) / 10) * 10 : 0;
    const n = d.categories.length, k = names.length;
    const horiz = tc === 'hbar';
    const P0 = horiz ? PL : PB, P1 = horiz ? PR : PT;                        // value axis pixel range
    const vpx = (v: number) => P0 + ((v - ymin) / (ymax - ymin)) * (P1 - P0);
    const slot = ((horiz ? PB - PT : PR - PL) as number) / n;
    if (tc === 'line') {
        names.forEach((s) => shapes.push({ k: 'poly', pts: d.series[s].map((v, i) => [PL + (i + 0.5) * slot, vpx(v)]), stroke: colors[s], s }));
        names.forEach((s) => d.series[s].forEach((v, i) => shapes.push({ k: 'dot', cx: PL + (i + 0.5) * slot, cy: vpx(v), r: 4.5, fill: colors[s], s, i })));
        return { shapes, ymin, ymax, colors };
    }
    const bw = (tc === 'grouped_bar' ? 0.8 / k : t.chart === 'lollipop' ? 0.1 : 0.6) * slot;
    const base: number[] = new Array(n).fill(0);
    names.forEach((s, j) => d.series[s].forEach((v, i) => {
        const centre = (horiz ? PT : PL) + (i + 0.5) * slot + (tc === 'grouped_bar' ? (j - (k - 1) / 2) * bw : 0);
        const lo = vpx(Math.max(ymin, base[i])), hi = vpx(base[i] + v);
        if (horiz) shapes.push({ k: 'rect', x: lo, y: centre - bw / 2, w: hi - lo, h: bw, fill: colors[s], s, i });
        else shapes.push({ k: 'rect', x: centre - bw / 2, y: hi, w: bw, h: lo - hi, fill: colors[s], s, i });
        if (tc === 'stacked_bar') base[i] += v;
    }));
    if (t.chart === 'lollipop') names.forEach((s) => d.series[s].forEach((v, i) => shapes.push({ k: 'dot', cx: PL + (i + 0.5) * slot, cy: vpx(v), r: 7, fill: colors[s], s, i })));
    return { shapes, ymin, ymax, colors };
}

// ---------------------------------------------------------------- reading the drawing back
export function readBack(t: Task, dr: Drawing): Data {
    const tc = bs(t.chart);
    const d = t.data, out: Data = { ...d, series: {}, points: [] };
    const { ymin, ymax } = dr;
    const names = Object.keys(d.series), n = d.categories.length;
    if (tc === 'scatter') {
        out.points = dr.shapes.filter((s) => s.k === 'dot').map((s: any) => [((s.cx - PL) / (PR - PL)) * 100, ((PB - s.cy) / (PB - PT)) * 100]);
        return out;
    }
    if (tc === 'pie') {
        const ws = dr.shapes.filter((s) => s.k === 'wedge') as any[];
        out.series = { [names[0]]: ws.map((w) => (w.a1 - w.a0) * 100) };
        return out;
    }
    const horiz = tc === 'hbar';
    const inv = (px: number) => (horiz ? ymin + ((px - PL) / (PR - PL)) * (ymax - ymin) : ymin + ((PB - px) / (PB - PT)) * (ymax - ymin));
    names.forEach((s) => (out.series[s] = new Array(n).fill(NaN)));
    for (const sh of dr.shapes) {
        if (sh.k === 'rect') {
            const stacked = tc === 'stacked_bar';
            out.series[sh.s][sh.i] = horiz ? (stacked ? inv(sh.x + sh.w) - inv(sh.x) + ymin : inv(sh.x + sh.w)) : stacked ? inv(sh.y) - inv(sh.y + sh.h) + ymin : inv(sh.y);
        } else if (sh.k === 'dot' && tc === 'line') out.series[sh.s][sh.i] = inv(sh.cy);
    }
    return out;
}

export function verify(t: Task, dr: Drawing) {
    const tc = bs(t.chart);
    const rec = readBack(t, dr);
    let err = 0;
    if (tc === 'scatter') err = Math.abs(rec.points.length - t.data.points.length);
    else if (tc === 'pie') {
        // Pie read-back is in share-of-total percent, so compare like with like.
        const nm = Object.keys(t.data.series)[0], v = t.data.series[nm], tot = v.reduce((a, b) => a + b, 0) || 1;
        v.forEach((x, i) => (err = Math.max(err, Math.abs((x / tot) * 100 - rec.series[nm][i]) || 0)));
    } else for (const s of Object.keys(t.data.series)) t.data.series[s].forEach((x, i) => (err = Math.max(err, Math.abs(x - rec.series[s][i]) || 0)));
    const pred = answerFrom(t, rec);
    return { ok: isCorrect(t, pred), recovered: pred, rec, err };
}

// ---------------------------------------------------------------- solvers
export type Profile = { name: string; sigma: number; swap: number };
export const PROFILES: Profile[] = [
    { name: 'sim-strong', sigma: 0.03, swap: 0.008 },
    { name: 'sim-mid', sigma: 0.07, swap: 0.035 },
    { name: 'sim-weak', sigma: 0.14, swap: 0.09 },
];
export function simulate(t: Task, p: Profile, r: R) {
    const d = t.data, st = t.style;
    if (bs(t.chart) === 'scatter') {
        const s = p.sigma * 35;
        const pts = d.points.map((q) => [q[0] + r.gauss() * s, q[1] + r.gauss() * s]);
        if (r.next() < p.swap * 2 && pts.length > 3) pts.splice(Math.floor(r.next() * pts.length), 1);
        return answerFrom(t, { ...d, points: pts });
    }
    const sig = p.sigma * (st.labels ? 0.25 : 1) * (st.truncate ? 1.6 : 1);
    const nser = Object.keys(d.series).length;
    const ps = p.swap * (1 + 0.15 * (d.categories.length - 4)) * (1 + 0.5 * (nser - 1)) * (st.labels ? 0.3 : 1);
    const series: Record<string, number[]> = {};
    for (const [s, v] of Object.entries(d.series)) { const mx = Math.max(...v); series[s] = v.map((x) => x + r.gauss() * sig * mx); }
    for (const s of Object.keys(series)) { const v = series[s]; for (let i = 0; i + 1 < v.length; i++) if (r.next() < ps) [v[i], v[i + 1]] = [v[i + 1], v[i]]; }
    if (nser > 1 && r.next() < ps * 1.5) { const ns = r.shuffle(Object.keys(series)); [series[ns[0]], series[ns[1]]] = [series[ns[1]], series[ns[0]]]; }
    return answerFrom(t, { ...d, series });
}
export function randomPrior(t: Task, r: R) {
    const d = t.data;
    if (t.atype === 'boolean') return r.next() < 0.5;
    if (t.atype === 'choice') return r.pick(t.options);
    if (t.atype === 'count') return r.int(1, 6);
    if (t.atype === 'category') return t.template === 'biggest_jump' ? `${d.categories[0]}-${d.categories[1]}` : (t.template === 'best_series' || t.template === 'x_series_total') ? r.pick(Object.keys(d.series)) : r.pick(d.categories);
    const a = allv(d); return r.uni(Math.min(...a), Math.max(...a));
}

export function fmtAnswer(t: Task, a: any) {
    if (t.atype === 'boolean') return a ? 'Yes' : 'No';
    if (typeof a === 'number') return Number.isInteger(a) ? String(a) : a.toFixed(1);
    return String(a);
}
