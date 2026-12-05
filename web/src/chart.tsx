import React from 'react';
import { CHART_LABEL, PALETTES, PL, PR, PT, PB, VW, VH, type Drawing, type Task } from './gen';

export function optionsFor(t: Task): string[] {
    const d = t.data;
    if (t.atype === 'boolean') return ['Yes', 'No'];
    if (t.atype === 'choice') return t.options;
    if (t.atype !== 'category') return [];
    if (t.template === 'best_series') return Object.keys(d.series);
    if (t.template === 'biggest_jump') return d.categories.slice(1).map((c, i) => `${d.categories[i]}-${c}`);
    return d.categories;
}

function arc(cx: number, cy: number, R: number, f0: number, f1: number) {
    const p = (f: number) => { const a = (Math.PI / 180) * (90 - 360 * f); return [cx + R * Math.cos(a), cy - R * Math.sin(a)]; };
    const [x0, y0] = p(f0), [x1, y1] = p(f1);
    return `M${cx},${cy} L${x0},${y0} A${R},${R} 0 ${f1 - f0 > 0.5 ? 1 : 0} 1 ${x1},${y1} Z`;
}

export function ChartView({ t, dr }: { t: Task; dr: Drawing }) {
    const d = t.data, names = Object.keys(d.series), pal = PALETTES[t.style.palette];
    const horiz = t.chart === 'hbar';
    const ticks = t.chart === 'scatter' ? [0, 20, 40, 60, 80, 100] : Array.from({ length: 6 }, (_x, i) => dr.ymin + ((dr.ymax - dr.ymin) * i) / 5);
    const n = d.categories.length;
    const vp = (v: number) => (t.chart === 'scatter' ? PB - (v / 100) * (PB - PT) : horiz ? PL + ((v - dr.ymin) / (dr.ymax - dr.ymin)) * (PR - PL) : PB - ((v - dr.ymin) / (dr.ymax - dr.ymin)) * (PB - PT));
    const slot = (horiz ? PB - PT : PR - PL) / Math.max(n, 1);
    return <svg className="vtf-chart" viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={`${CHART_LABEL[t.chart]} chart: ${t.title}`}>
        <rect width={VW} height={VH} fill="#fff" />
        <text className="ks-fade" x={VW / 2} y={24} textAnchor="middle" fontSize={15} fontWeight={700} fill="#251f21">{t.title}</text>
        {t.chart === 'pie' ? <>
            {dr.shapes.map((s, i) => s.k === 'wedge' && <path key={`${t.id}:${i}`} className="ks-wedge" style={{ transformOrigin: `${dr.pie!.cx}px ${dr.pie!.cy}px`, animationDelay: `${i * 90}ms` }} d={arc(dr.pie!.cx, dr.pie!.cy, dr.pie!.R, s.a0, s.a1)} fill={s.fill} stroke="#fff" strokeWidth={1.5} />)}
            {t.style.labels && dr.shapes.map((s, i) => { if (s.k !== 'wedge') return null; const m = (s.a0 + s.a1) / 2, a = (Math.PI / 180) * (90 - 360 * m); return <text key={'l' + i} className="ks-fade ks-late" x={dr.pie!.cx + 0.6 * dr.pie!.R * Math.cos(a)} y={dr.pie!.cy - 0.6 * dr.pie!.R * Math.sin(a) + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">{Math.round((s.a1 - s.a0) * 100)}%</text>; })}
            {d.categories.map((c, i) => <g key={c} className="ks-fade" style={{ animationDelay: `${200 + i * 60}ms` }} transform={`translate(430 ${150 + i * 24})`}><rect width={14} height={14} fill={pal[i]} /><text x={22} y={12} fontSize={13} fill="#251f21">{c}</text></g>)}
        </> : <>
            {ticks.map((v) => horiz
                ? <g key={v} className="ks-fade">{t.style.grid && <line x1={vp(v)} x2={vp(v)} y1={PT} y2={PB} stroke="#e1e0e0" />}<text x={vp(v)} y={PB + 16} textAnchor="middle" fontSize={11} fill="#585254">{Math.round(v * 10) / 10}</text></g>
                : <g key={v} className="ks-fade">{(t.style.grid || t.chart === 'scatter' && false) && <line x1={PL} x2={PR} y1={vp(v)} y2={vp(v)} stroke="#e1e0e0" />}<text x={PL - 8} y={vp(v) + 4} textAnchor="end" fontSize={11} fill="#585254">{Math.round(v * 10) / 10}</text></g>)}
            <line x1={PL} x2={PL} y1={PT} y2={PB} stroke="#251f21" /><line x1={PL} x2={PR} y1={PB} y2={PB} stroke="#251f21" />
            {t.chart === 'scatter' && [0, 20, 40, 60, 80, 100].map((v) => <text key={'x' + v} x={PL + (v / 100) * (PR - PL)} y={PB + 16} textAnchor="middle" fontSize={11} fill="#585254">{v}</text>)}
            {t.chart !== 'scatter' && d.categories.map((c, i) => horiz
                ? <text key={c} x={PL - 8} y={PT + (i + 0.5) * slot + 4} textAnchor="end" fontSize={11} fill="#251f21">{c}</text>
                : <text key={c} x={PL + (i + 0.5) * slot} y={PB + 18} textAnchor={n > 6 ? 'end' : 'middle'} fontSize={11} fill="#251f21" transform={n > 6 ? `rotate(-30 ${PL + (i + 0.5) * slot} ${PB + 18})` : undefined}>{c}</text>)}
            {dr.shapes.map((s, i) => {
                if (s.k === 'rect') return <rect key={`${t.id}:${i}`} className={horiz ? 'ks-barh' : 'ks-bar'} style={{ animationDelay: `${120 + i * 45}ms` }} x={s.x} y={s.y} width={s.w} height={s.h} fill={s.fill} />;
                if (s.k === 'poly') return <path key={`${t.id}:${i}`} className="ks-line" d={'M' + s.pts.map((p) => p.join(',')).join('L')} pathLength={1} fill="none" stroke={s.stroke} strokeWidth={2.4} />;
                if (s.k === 'dot') return <circle key={`${t.id}:${i}`} className="ks-dot" style={{ animationDelay: `${250 + i * 25}ms` }} cx={s.cx} cy={s.cy} r={s.r} fill={s.fill} />;
                if (s.k === 'hline') return <line key={`${t.id}:${i}`} className="ks-hline" x1={PL} x2={PR} y1={vp(s.v)} y2={vp(s.v)} stroke="#585254" strokeDasharray="6 4" strokeWidth={1.4} />;
                return null;
            })}
            {t.style.labels && t.chart !== 'scatter' && dr.shapes.map((s, i) => {
                if (s.k === 'rect' && t.chart !== 'stacked_bar') { const v = d.series[s.s][s.i]; return horiz ? <text key={'v' + i} className="ks-fade ks-late" x={s.x + s.w + 4} y={s.y + s.h / 2 + 4} fontSize={10} fill="#251f21">{v}</text> : <text key={'v' + i} className="ks-fade ks-late" x={s.x + s.w / 2} y={s.y - 4} textAnchor="middle" fontSize={10} fill="#251f21">{v}</text>; }
                if (s.k === 'dot') return <text key={'v' + i} className="ks-fade ks-late" x={s.cx} y={s.cy - 9} textAnchor="middle" fontSize={9} fill="#251f21">{d.series[s.s][s.i]}</text>;
                return null;
            })}
            {t.style.labels && t.chart === 'stacked_bar' && (() => { const tot = d.categories.map((_c, i) => names.reduce((a, s) => a + d.series[s][i], 0)); return tot.map((v, i) => { const top = Math.min(...dr.shapes.filter((s) => s.k === 'rect' && s.i === i).map((s: any) => s.y)); return <text key={'t' + i} className="ks-fade ks-late" x={PL + (i + 0.5) * slot} y={top - 4} textAnchor="middle" fontSize={10} fill="#251f21">{v}</text>; }); })()}
            <text className="ks-fade" x={14} y={(PT + PB) / 2} fontSize={11} fill="#585254" transform={`rotate(-90 14 ${(PT + PB) / 2})`} textAnchor="middle">{t.chart === 'scatter' ? d.yl : horiz ? '' : d.unit}</text>
            <text className="ks-fade" x={(PL + PR) / 2} y={VH - 10} fontSize={11} fill="#585254" textAnchor="middle">{t.chart === 'scatter' ? d.xl : horiz ? d.unit : ''}</text>
            {names.length > 1 && names.map((s, j) => <g key={s} className="ks-fade" style={{ animationDelay: `${250 + j * 70}ms` }} transform={`translate(${VW / 2 - names.length * 40 + j * 80} 42)`}><rect width={13} height={13} fill={dr.colors[s]} /><text x={19} y={11} fontSize={12} fill="#251f21">{s}</text></g>)}
        </>}
    </svg>;
}

