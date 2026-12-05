import React, { useEffect, useMemo, useRef, useState } from 'react';
import { bs, CHART_LABEL, type Data, PALETTES, PL, PR, PT, PB, VW, VH, type Drawing, type Shape, type Task } from './gen';

export function optionsFor(t: Task): string[] {
    const d = t.data;
    if (t.atype === 'boolean') return ['Yes', 'No'];
    if (t.atype === 'choice') return t.options;
    if (t.atype !== 'category') return [];
    if (t.template === 'best_series' || t.template === 'x_series_total') return Object.keys(d.series);
    if (t.template === 'biggest_jump') return d.categories.slice(1).map((c, i) => `${d.categories[i]}-${c}`);
    return d.categories;
}

function arc(cx: number, cy: number, R: number, f0: number, f1: number) {
    const p = (f: number) => { const a = (Math.PI / 180) * (90 - 360 * f); return [cx + R * Math.cos(a), cy - R * Math.sin(a)]; };
    const [x0, y0] = p(f0), [x1, y1] = p(f1);
    return `M${cx},${cy} L${x0},${y0} A${R},${R} 0 ${f1 - f0 > 0.5 ? 1 : 0} 1 ${x1},${y1} Z`;
}

// ---------------------------------------------------------------- dynamic color
const DYN = ['#0ea5e9', '#f59e0b', '#8b5cf6', '#f43f5e', '#10b981', '#f97316'];
const TEAL = '#14b8a6', AMBER = '#f59e0b', EMBER = '#ea580c';

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const toHex = (c: [number, number, number]) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const mixColor = (a: string, b: string, k: number) => { const ca = rgb(a), cb = rgb(b); return toHex([ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k]); };
const heat = (k: number) => (k < 0.5 ? mixColor(TEAL, AMBER, k * 2) : mixColor(AMBER, EMBER, (k - 0.5) * 2));
const shade = (hex: string, k: number) => (k < 0.5 ? mixColor('#ffffff', hex, 0.25 + k * 1.5) : mixColor(hex, '#33200a', (k - 0.5) * 0.8));

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function mixShape(a: Shape, b: Shape, k: number): Shape {
    if (a.k === 'rect' && b.k === 'rect') return { ...b, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k), fill: mixColor(a.fill, b.fill, k) };
    if (a.k === 'dot' && b.k === 'dot') return { ...b, cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k), r: lerp(a.r, b.r, k), fill: mixColor(a.fill, b.fill, k) };
    if (a.k === 'poly' && b.k === 'poly' && a.pts.length === b.pts.length) return { ...b, pts: b.pts.map((p, i) => [lerp(a.pts[i][0], p[0], k), lerp(a.pts[i][1], p[1], k)]), stroke: mixColor(a.stroke, b.stroke, k) };
    if (a.k === 'wedge' && b.k === 'wedge') return { ...b, a0: lerp(a.a0, b.a0, k), a1: lerp(a.a1, b.a1, k), fill: mixColor(a.fill, b.fill, k) };
    if (a.k === 'hline' && b.k === 'hline') return { ...b, v: lerp(a.v, b.v, k) };
    return b;
}

const sameStructure = (a: Shape[], b: Shape[]) => a.length === b.length && a.every((s, i) => s.k === b[i].k && (s.k !== 'poly' || (b[i].k === 'poly' && s.pts.length === (b[i] as { pts: number[][] }).pts.length)));

// Tweens shape geometry and color when the drawing changes in place (same chart,
// same structure). On a structural change the container fade (.ks-morph) smooths the swap.
function useTweenedShapes(shapes: Shape[]): { shown: Shape[]; morphing: boolean } {
    const [disp, setDisp] = useState(shapes);
    const [morphing, setMorphing] = useState(false);
    const forRef = useRef(shapes);
    const prev = useRef<Shape[] | null>(null);
    useEffect(() => {
        const p = prev.current;
        prev.current = shapes;
        if (!p || reducedMotion() || !sameStructure(p, shapes)) {
            forRef.current = shapes;
            setDisp(shapes);
            if (p && !reducedMotion()) { setMorphing(true); const id = setTimeout(() => setMorphing(false), 400); return () => clearTimeout(id); }
            return;
        }
        forRef.current = shapes;
        const from = p, t0 = performance.now(), D = 420;
        let raf = 0;
        const step = (now: number) => {
            const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
            setDisp(from.map((s, i) => mixShape(s, shapes[i], e)));
            if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [shapes]);
    return { shown: forRef.current === shapes ? disp : shapes, morphing };
}

type HoverItem = { x: number; y: number; idx: number; lines: string[] };

export function ChartView({ t, dr, canonical, readback }: { t: Task; dr: Drawing; canonical?: boolean; readback?: Data | null }) {
    const d = t.data, names = Object.keys(d.series), pal = PALETTES[t.style.palette];
    const tc = bs(t.chart), donut = t.chart === 'donut', lolli = t.chart === 'lollipop', area = t.chart === 'area';
    const horiz = t.chart === 'hbar';
    const ticks = t.chart === 'scatter' ? [0, 20, 40, 60, 80, 100] : Array.from({ length: 6 }, (_x, i) => dr.ymin + ((dr.ymax - dr.ymin) * i) / 5);
    const n = d.categories.length;
    const vp = (v: number) => (t.chart === 'scatter' ? PB - (v / 100) * (PB - PT) : horiz ? PL + ((v - dr.ymin) / (dr.ymax - dr.ymin)) * (PR - PL) : PB - ((v - dr.ymin) / (dr.ymax - dr.ymin)) * (PB - PT));
    const slot = (horiz ? PB - PT : PR - PL) / Math.max(n, 1);

    // Dynamic display colors: value-heat for single-series/scatter, per-series hue
    // shaded by value for multi-series, distinct hues for pie. Canonical mode (exports,
    // Lab experiment) keeps the generator palette untouched.
    const extent = useMemo(() => {
        if (t.chart === 'scatter') return [0, 100];
        if (tc === 'pie') { const vs = d.series[names[0]]; return [0, Math.max(...vs)]; }
        const all = names.flatMap((s) => d.series[s]);
        return [Math.min(...all), Math.max(...all)];
    }, [t, d, names]);
    const norm = (v: number) => (extent[1] - extent[0] < 1e-9 ? 0.6 : (v - extent[0]) / (extent[1] - extent[0]));
    const dynShapes = useMemo<Shape[]>(() => {
        if (canonical) return dr.shapes;
        const multi = names.length > 1;
        return dr.shapes.map((s) => {
            if (s.k === 'rect') return { ...s, fill: multi ? shade(DYN[names.indexOf(s.s) % 6], norm(d.series[s.s][s.i])) : heat(norm(d.series[s.s][s.i])) };
            if (s.k === 'dot') return { ...s, fill: tc === 'scatter' ? heat(norm(d.points[s.i][1])) : multi ? shade(DYN[names.indexOf(s.s) % 6], norm(d.series[s.s][s.i])) : heat(norm(d.series[s.s][s.i])) };
            if (s.k === 'poly') return { ...s, stroke: DYN[names.indexOf(s.s) % 6] };
            if (s.k === 'wedge') return { ...s, fill: DYN[s.i % 6] };
            return s;
        });
    }, [dr, canonical, names, t, d]);
    const legendColor = (s: string) => (canonical ? dr.colors[s] : DYN[names.indexOf(s) % 6]);

    const { shown, morphing } = useTweenedShapes(dynShapes);
    const svgRef = useRef<SVGSVGElement>(null);
    const [sel, setSel] = useState<{ item: HoverItem; cx: number; cy: number } | null>(null);

    useEffect(() => { setSel(null); }, [t, dr]);

    const hoverables = useMemo<HoverItem[]>(() => {
        const items: HoverItem[] = [];
        dr.shapes.forEach((s, idx) => {
            if (s.k === 'rect') items.push({ x: s.x + s.w / 2, y: horiz ? s.y + s.h / 2 : s.y, idx, lines: [String(d.categories[s.i]), `${s.s}: ${d.series[s.s][s.i]}`] });
            else if (s.k === 'dot' && !lolli) items.push({ x: s.cx, y: s.cy, idx, lines: t.chart === 'scatter' ? [`${d.xl}: ${d.points[s.i][0]}`, `${d.yl}: ${d.points[s.i][1]}`] : [String(d.categories[s.i]), `${s.s}: ${d.series[s.s][s.i]}`] });
            else if (s.k === 'wedge' && dr.pie) { const m = (s.a0 + s.a1) / 2, a = (Math.PI / 180) * (90 - 360 * m); items.push({ x: dr.pie.cx + 0.62 * dr.pie.R * Math.cos(a), y: dr.pie.cy - 0.62 * dr.pie.R * Math.sin(a), idx, lines: [String(d.categories[s.i]), `${Math.round((s.a1 - s.a0) * 100)}%`] }); }
        });
        return items;
    }, [dr, t, horiz, d, lolli]);

    const pick = (x: number, y: number) => {
        let best: HoverItem | null = null, bd = 48 * 48;
        for (const it of hoverables) { const dd = (it.x - x) * (it.x - x) + (it.y - y) * (it.y - y); if (dd < bd) { bd = dd; best = it; } }
        setSel(best ? { item: best, cx: x, cy: y } : null);
    };
    const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
        const r = svgRef.current?.getBoundingClientRect();
        if (!r || r.width === 0) return;
        pick(((e.clientX - r.left) * VW) / r.width, ((e.clientY - r.top) * VH) / r.height);
    };
    const onKey = (e: React.KeyboardEvent<SVGSVGElement>) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Escape') return;
        e.preventDefault();
        if (e.key === 'Escape') { setSel(null); return; }
        const sorted = [...hoverables].sort((a, b) => a.x - b.x || a.y - b.y);
        if (!sorted.length) return;
        const cur = sel ? sorted.indexOf(sel.item) : -1;
        const nx = sorted[(cur + (e.key === 'ArrowRight' ? 1 : sorted.length - 1) + sorted.length) % sorted.length];
        setSel({ item: nx, cx: nx.x, cy: nx.y });
    };

    const tipW = sel ? Math.max(...sel.item.lines.map((l) => l.length)) * 6.4 + 16 : 0;
    const tipH = sel ? sel.item.lines.length * 15 + 12 : 0;
    const tipX = sel ? Math.min(Math.max(sel.item.x + 14, 6), VW - tipW - 6) : 0;
    const tipY = sel ? Math.min(Math.max(sel.item.y - tipH - 12, 6), VH - tipH - 6) : 0;
    const hl = sel ? shown[sel.item.idx] : null;

    return <svg ref={svgRef} className={`vtf-chart${morphing ? ' ks-morph' : ''}`} viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={`${CHART_LABEL[t.chart]} chart: ${t.title}`} tabIndex={0} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setSel(null)} onKeyDown={onKey} onFocus={() => { if (!sel && hoverables.length) { const it = hoverables[0]; setSel({ item: it, cx: it.x, cy: it.y }); } }} onBlur={() => setSel(null)}>
        <rect width={VW} height={VH} fill="#fff" />
        <text className="ks-fade" x={VW / 2} y={24} textAnchor="middle" fontSize={15} fontWeight={700} fill="#251f21">{t.title}</text>
        {tc === 'pie' ? <>
            {shown.map((s, i) => s.k === 'wedge' && <path key={i} className="ks-wedge" style={{ transformOrigin: `${dr.pie!.cx}px ${dr.pie!.cy}px`, animationDelay: `${i * 90}ms` }} d={arc(dr.pie!.cx, dr.pie!.cy, dr.pie!.R, s.a0, s.a1)} fill={s.fill} stroke="#fff" strokeWidth={1.5} />)}
            {donut && <g className="ks-fade"><circle cx={dr.pie!.cx} cy={dr.pie!.cy} r={dr.pie!.R * 0.5} fill="#fff" /><text x={dr.pie!.cx} y={dr.pie!.cy - 2} textAnchor="middle" fontSize={13} fontWeight={700} fill="#251f21">{d.unit || 'total'}</text><text x={dr.pie!.cx} y={dr.pie!.cy + 16} textAnchor="middle" fontSize={11} fill="#585254">share of whole</text></g>}
            {t.style.labels && shown.map((s, i) => { if (s.k !== 'wedge') return null; const m = (s.a0 + s.a1) / 2, a = (Math.PI / 180) * (90 - 360 * m); return <text key={'l' + i} className="ks-fade ks-late" x={dr.pie!.cx + (donut ? 0.75 : 0.6) * dr.pie!.R * Math.cos(a)} y={dr.pie!.cy - (donut ? 0.75 : 0.6) * dr.pie!.R * Math.sin(a) + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">{Math.round((s.a1 - s.a0) * 100)}%</text>; })}
            {d.categories.map((c, i) => <g key={c} className="ks-fade" style={{ animationDelay: `${200 + i * 60}ms` }} transform={`translate(430 ${150 + i * 24})`}><rect width={14} height={14} fill={canonical ? pal[i] : DYN[i % 6]} /><text x={22} y={12} fontSize={13} fill="#251f21">{c}</text></g>)}
        </> : <>
            {ticks.map((v) => horiz
                ? <g key={v} className="ks-fade">{t.style.grid && <line x1={vp(v)} x2={vp(v)} y1={PT} y2={PB} stroke="#e1e0e0" />}<text x={vp(v)} y={PB + 16} textAnchor="middle" fontSize={11} fill="#585254">{Math.round(v * 10) / 10}</text></g>
                : <g key={v} className="ks-fade">{(t.style.grid || t.chart === 'scatter' && false) && <line x1={PL} x2={PR} y1={vp(v)} y2={vp(v)} stroke="#e1e0e0" />}<text x={PL - 8} y={vp(v) + 4} textAnchor="end" fontSize={11} fill="#585254">{Math.round(v * 10) / 10}</text></g>)}
            <line x1={PL} x2={PL} y1={PT} y2={PB} stroke="#251f21" /><line x1={PL} x2={PR} y1={PB} y2={PB} stroke="#251f21" />
            {t.chart === 'scatter' && [0, 20, 40, 60, 80, 100].map((v) => <text key={'x' + v} x={PL + (v / 100) * (PR - PL)} y={PB + 16} textAnchor="middle" fontSize={11} fill="#585254">{v}</text>)}
            {t.chart !== 'scatter' && d.categories.map((c, i) => horiz
                ? <text key={c} x={PL - 8} y={PT + (i + 0.5) * slot + 4} textAnchor="end" fontSize={11} fill="#251f21">{c}</text>
                : <text key={c} x={PL + (i + 0.5) * slot} y={PB + 18} textAnchor={n > 6 ? 'end' : 'middle'} fontSize={11} fill="#251f21" transform={n > 6 ? `rotate(-30 ${PL + (i + 0.5) * slot} ${PB + 18})` : undefined}>{c}</text>)}
            {shown.map((s, i) => {
                if (s.k === 'rect') return <rect key={i} className={horiz ? 'ks-barh' : 'ks-bar'} style={{ animationDelay: `${120 + i * 45}ms` }} x={s.x} y={s.y} width={s.w} height={s.h} fill={s.fill} />;
                if (s.k === 'poly') return <g key={i}>{area && <path className="ks-fade" d={'M' + s.pts[0][0] + ',' + PB + 'L' + s.pts.map((p) => p.join(',')).join('L') + 'L' + s.pts[s.pts.length - 1][0] + ',' + PB + 'Z'} fill={s.stroke} opacity={0.2} />}<path className="ks-line" d={'M' + s.pts.map((p) => p.join(',')).join('L')} pathLength={1} fill="none" stroke={s.stroke} strokeWidth={2.4} /></g>;
                if (s.k === 'dot') return <circle key={i} className="ks-dot" style={{ animationDelay: `${250 + i * 25}ms` }} cx={s.cx} cy={s.cy} r={s.r} fill={s.fill} />;
                if (s.k === 'hline') return <line key={i} className="ks-hline" x1={PL} x2={PR} y1={vp(s.v)} y2={vp(s.v)} stroke="#585254" strokeDasharray="6 4" strokeWidth={1.4} />;
                return null;
            })}
            {t.style.labels && t.chart !== 'scatter' && shown.map((s, i) => {
                if (s.k === 'rect' && t.chart !== 'stacked_bar' && !lolli) { const v = d.series[s.s][s.i]; return horiz ? <text key={'v' + i} className="ks-fade ks-late" x={s.x + s.w + 4} y={s.y + s.h / 2 + 4} fontSize={10} fill="#251f21">{v}</text> : <text key={'v' + i} className="ks-fade ks-late" x={s.x + s.w / 2} y={s.y - 4} textAnchor="middle" fontSize={10} fill="#251f21">{v}</text>; }
                if (s.k === 'dot') return <text key={'v' + i} className="ks-fade ks-late" x={s.cx} y={s.cy - 9} textAnchor="middle" fontSize={9} fill="#251f21">{d.series[s.s][s.i]}</text>;
                return null;
            })}
            {t.style.labels && t.chart === 'stacked_bar' && (() => { const tot = d.categories.map((_c, i) => names.reduce((a, s) => a + d.series[s][i], 0)); return tot.map((v, i) => { const top = Math.min(...shown.filter((s) => s.k === 'rect' && s.i === i).map((s) => (s as { y: number }).y)); return <text key={'t' + i} className="ks-fade ks-late" x={PL + (i + 0.5) * slot} y={top - 4} textAnchor="middle" fontSize={10} fill="#251f21">{v}</text>; }); })()}
            <text className="ks-fade" x={14} y={(PT + PB) / 2} fontSize={11} fill="#585254" transform={`rotate(-90 14 ${(PT + PB) / 2})`} textAnchor="middle">{t.chart === 'scatter' ? d.yl : horiz ? '' : d.unit}</text>
            <text className="ks-fade" x={(PL + PR) / 2} y={VH - 10} fontSize={11} fill="#585254" textAnchor="middle">{t.chart === 'scatter' ? d.xl : horiz ? d.unit : ''}</text>
            {names.length > 1 && names.map((s, j) => <g key={s} className="ks-fade" style={{ animationDelay: `${250 + j * 70}ms` }} transform={`translate(${VW / 2 - names.length * 40 + j * 80} 42)`}><rect width={13} height={13} fill={legendColor(s)} /><text x={19} y={11} fontSize={12} fill="#251f21">{s}</text></g>)}
        </>}
        {readback && !canonical && <g pointerEvents="none" aria-hidden="true">
            {tc === 'pie' && dr.pie && dr.shapes.map((s, i) => { if (s.k !== 'wedge') return null; const m = (s.a0 + s.a1) / 2, a = (Math.PI / 180) * (90 - 360 * m), R = dr.pie!.R * 1.12; const x = dr.pie!.cx + R * Math.cos(a), y = dr.pie!.cy - R * Math.sin(a); return <g key={'rb' + i} className="ks-fade" style={{ animationDelay: `${i * 80}ms` }}><circle cx={x} cy={y} r={3.2} fill="#ffb000" /><text x={x + (Math.cos(a) >= 0 ? 6 : -6)} y={y + 4} textAnchor={Math.cos(a) >= 0 ? 'start' : 'end'} fontSize={10.5} fontWeight={700} fill="#ffb000">{readback.series[names[0]][s.i].toFixed(1)}%</text></g>; })}
            {tc === 'scatter' && readback.points.map((p, i) => <circle key={'rb' + i} className="ks-fade" style={{ animationDelay: `${i * 12}ms` }} cx={PL + (p[0] / 100) * (PR - PL)} cy={PB - (p[1] / 100) * (PB - PT)} r={6.2} fill="none" stroke="#ffb000" strokeWidth={1.4} />)}
            {tc !== 'pie' && tc !== 'scatter' && tc !== 'stacked_bar' && dr.shapes.map((s, i) => {
                if (s.k === 'rect') { const v = readback.series[s.s]?.[s.i]; if (v === undefined || Number.isNaN(v)) return null; const p = vp(v); return horiz
                    ? <g key={'rb' + i} className="ks-fade" style={{ animationDelay: `${i * 60}ms` }}><line x1={p} x2={p} y1={s.y - 3} y2={s.y + s.h + 3} stroke="#ffb000" strokeWidth={2} /><text x={p + 5} y={s.y + s.h / 2 + 4} fontSize={10.5} fontWeight={700} fill="#ffb000">{v.toFixed(1)}</text></g>
                    : <g key={'rb' + i} className="ks-fade" style={{ animationDelay: `${i * 60}ms` }}><line x1={s.x - 3} x2={s.x + s.w + 3} y1={p} y2={p} stroke="#ffb000" strokeWidth={2} /><text x={s.x + s.w / 2} y={p - 6} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#ffb000">{v.toFixed(1)}</text></g>; }
                if (s.k === 'dot' && (tc === 'line') ) { const v = readback.series[s.s]?.[s.i]; if (v === undefined || Number.isNaN(v)) return null; return <g key={'rb' + i} className="ks-fade" style={{ animationDelay: `${i * 40}ms` }}><circle cx={s.cx} cy={vp(v)} r={8} fill="none" stroke="#ffb000" strokeWidth={1.6} /></g>; }
                return null;
            })}
        </g>}
        {sel && <g pointerEvents="none">
            {t.chart === 'scatter' ? <>
                <line x1={sel.cx} x2={sel.cx} y1={PT} y2={PB} stroke="#b58900" strokeWidth={1} strokeDasharray="3 3" />
                <line x1={PL} x2={PR} y1={sel.cy} y2={sel.cy} stroke="#b58900" strokeWidth={1} strokeDasharray="3 3" />
            </> : tc !== 'pie' && <line x1={horiz ? PL : sel.item.x} x2={horiz ? PR : sel.item.x} y1={horiz ? sel.item.y : PT} y2={horiz ? sel.item.y : PB} stroke="#b58900" strokeWidth={1} strokeDasharray="3 3" />}
            {hl && hl.k === 'rect' && <rect x={hl.x} y={hl.y} width={hl.w} height={hl.h} fill="none" stroke="#b58900" strokeWidth={2.2} rx={1.5} />}
            {hl && hl.k === 'dot' && <circle cx={hl.cx} cy={hl.cy} r={hl.r + 3.2} fill="none" stroke="#b58900" strokeWidth={2.2} />}
            {hl && hl.k === 'wedge' && dr.pie && <path d={arc(dr.pie.cx, dr.pie.cy, dr.pie.R, hl.a0, hl.a1)} fill="none" stroke="#b58900" strokeWidth={2.2} />}
            <g transform={`translate(${tipX} ${tipY})`}>
                <rect width={tipW} height={tipH} rx={4} fill="#17140c" opacity=".94" />
                {sel.item.lines.map((l, li) => <text key={li} x={8} y={17 + li * 15} fontSize={11} fontWeight={li === 0 ? 700 : 400} fill={li === 0 ? '#ffb000' : '#f5efe4'}>{l}</text>)}
            </g>
        </g>}
    </svg>;
}
