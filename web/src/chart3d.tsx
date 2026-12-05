import React, { useMemo } from 'react';
import { H3, HW, project, W3, type Drawing3, type Task3 } from './gen3d';

const DYN = ['#0ea5e9', '#f59e0b', '#8b5cf6', '#f43f5e', '#10b981', '#f97316'];
const TEAL = '#14b8a6', AMBER = '#f59e0b', EMBER = '#ea580c';
const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (c: number[]) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return hex([x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]); };
const heat = (k: number) => (k < 0.5 ? mix(TEAL, AMBER, k * 2) : mix(AMBER, EMBER, (k - 0.5) * 2));
const dark = (h: string, k: number) => mix(h, '#000000', k);
const rad = (d: number) => (d * Math.PI) / 180;
const f1 = (x: number) => Math.round(x * 10) / 10;

export function Chart3D({ t3, dr, readback, canonical }: { t3: Task3; dr: Drawing3; readback?: { series: Record<string, number[]> } | null; canonical?: boolean }) {
    const t = t3.task, d = t.data, names = Object.keys(d.series), n = d.categories.length, k = names.length;
    const el = useMemo(() => {
        const out: React.ReactNode[] = [];
        const { view, sc, cx, cy } = dr;
        if (dr.kind === 'pie3d' && dr.pie) {
            const { R, ky, a0 } = dr.pie;
            const v = d.series[names[0]], tot = v.reduce((a, b) => a + b, 0);
            const H = 22 * Math.cos(rad(view.pitch)) + 4;
            const at = (a: number, dy = 0) => `${cx + R * Math.cos(a)},${cy + R * ky * Math.sin(a) + dy}`;
            let a = a0; const spans: [number, number][] = [];
            v.forEach((x) => { spans.push([a, a + (x / tot) * 2 * Math.PI]); a += (x / tot) * 2 * Math.PI; });
            const col = (i: number) => (canonical ? ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#46f0f0'][i % 6] : DYN[i % 6]);
            out.push(<ellipse key="sh" cx={cx} cy={cy + H + 6} rx={R * 1.04} ry={R * ky * 1.04} fill="#000" opacity={0.08} />);
            spans.forEach(([s0, s1], i) => {
                const pts: string[] = [], back: string[] = [];
                const steps = Math.max(2, Math.ceil(((s1 - s0) / (2 * Math.PI)) * 48));
                let any = false;
                for (let q = 0; q <= steps; q++) { const aa = s0 + ((s1 - s0) * q) / steps; if (Math.sin(aa) > -0.02) { any = true; pts.push(at(aa)); back.unshift(at(aa, H)); } }
                if (any) out.push(<polygon key={'w' + i} points={[...pts, ...back].join(' ')} fill={dark(col(i), 0.35)} stroke={dark(col(i), 0.5)} strokeWidth={0.6} />);
            });
            spans.forEach(([s0, s1], i) => {
                const steps = Math.max(2, Math.ceil(((s1 - s0) / (2 * Math.PI)) * 48)), rim: string[] = [];
                for (let q = 0; q <= steps; q++) rim.push(at(s0 + ((s1 - s0) * q) / steps));
                out.push(<polygon key={'t' + i} points={`${cx},${cy} ${rim.join(' ')}`} fill={col(i)} stroke="#fff" strokeWidth={1.4} />);
                if (t.style.labels) { const m = (s0 + s1) / 2; out.push(<text key={'l' + i} x={cx + 0.62 * R * Math.cos(m)} y={cy + 0.62 * R * ky * Math.sin(m) + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">{Math.round((v[i] / tot) * 100)}%</text>); }
            });
            d.categories.forEach((c, i) => out.push(<g key={'g' + i} transform={`translate(470 ${120 + i * 24})`}><rect width={14} height={14} fill={col(i)} /><text x={22} y={12} fontSize={13} fill="#251f21">{c}</text></g>));
            if (readback) {
                const rec = readback.series[names[0]]; let b = a0;
                rec.forEach((pc, i) => { out.push(<g key={'rb' + i}><line x1={cx + R * Math.cos(b) * 0.96} y1={cy + R * ky * Math.sin(b) * 0.96} x2={cx + R * Math.cos(b) * 1.1} y2={cy + R * ky * Math.sin(b) * 1.1} stroke="#ffb000" strokeWidth={2} /><text x={cx + R * 1.2 * Math.cos(b + (pc / 100) * Math.PI)} y={cy + R * ky * 1.22 * Math.sin(b + (pc / 100) * Math.PI) + 4} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#ffb000">{pc.toFixed(1)}%</text></g>); b += (pc / 100) * 2 * Math.PI; });
            }
            return out;
        }
        // bars and surface
        const P = project(view, sc, cx, cy);
        const Xof = (i: number) => (i - (n - 1) / 2) * dr.gx, Zof = (j: number) => (j - (k - 1) / 2) * dr.gz;
        const xl = Xof(0) - 0.8, xr = Xof(n - 1) + 0.8, zl = Zof(0) - 0.8, zr = Zof(k - 1) + 0.8;
        const pt = (X: number, Y: number, Z: number) => { const p = P(X, Y, Z); return `${p.x},${p.y}`; };
        out.push(<polygon key="floor" points={[pt(xl, 0, zl), pt(xr, 0, zl), pt(xr, 0, zr), pt(xl, 0, zr)].join(' ')} fill="#f3f1ee" stroke="#c9c5bf" />);
        for (let i = 0; i < n; i++) out.push(<line key={'gx' + i} x1={P(Xof(i), 0, zl).x} y1={P(Xof(i), 0, zl).y} x2={P(Xof(i), 0, zr).x} y2={P(Xof(i), 0, zr).y} stroke="#e1ddd7" />);
        for (let j = 0; j < k; j++) out.push(<line key={'gz' + j} x1={P(xl, 0, Zof(j)).x} y1={P(xl, 0, Zof(j)).y} x2={P(xr, 0, Zof(j)).x} y2={P(xr, 0, Zof(j)).y} stroke="#e1ddd7" />);
        // axis ruler at the farthest corner
        const corners = [[xl, zl], [xr, zl], [xr, zr], [xl, zr]].map(([X, Z]) => ({ X, Z, w: P(X, 0, Z).w }));
        const far = corners.reduce((b, c) => (c.w > b.w ? c : b), corners[0]);
        const lo = P(far.X, 0, far.Z), hi = P(far.X, HW, far.Z);
        out.push(<line key="ruler" x1={lo.x} y1={lo.y} x2={hi.x} y2={hi.y} stroke="#251f21" />);
        for (let q = 0; q <= 5; q++) { const Y = (HW * q) / 5, p = P(far.X, Y, far.Z); out.push(<g key={'tk' + q}><line x1={p.x - 4} x2={p.x} y1={p.y} y2={p.y} stroke="#251f21" /><text x={p.x - 7} y={p.y + 3.5} textAnchor="end" fontSize={10} fill="#585254">{f1((dr.ymax * q) / 5)}</text></g>); }
        // labels on the near edges
        const ct = Math.cos(rad(view.yaw)), st = Math.sin(rad(view.yaw));
        const zNear = ct >= 0 ? zl - 0.7 : zr + 0.7, xNear = st >= 0 ? xr + 0.7 : xl - 0.7;
        d.categories.forEach((c, i) => { const p = P(Xof(i), 0, zNear); out.push(<text key={'cl' + i} x={p.x} y={p.y + 4} textAnchor="middle" fontSize={10.5} fill="#251f21">{c}</text>); });
        names.forEach((s, j) => { const p = P(xNear, 0, Zof(j)); out.push(<text key={'sl' + j} x={p.x} y={p.y + 4} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#251f21">{s}</text>); });
        const ymaxAll = Math.max(...Object.values(d.series).flat()), yminAll = Math.min(...Object.values(d.series).flat());
        const norm = (v: number) => (ymaxAll - yminAll < 1e-9 ? 0.6 : (v - yminAll) / (ymaxAll - yminAll));
        const thC = Math.cos(rad(view.yaw)), thS = Math.sin(rad(view.yaw)), phC = Math.cos(rad(view.pitch)), phS = Math.sin(rad(view.pitch));
        const C = [thS * phC, phS, -thC * phC]; // toward the camera (X, Y, Z)
        if (dr.kind === 'bar3d') {
            const boxes = dr.shapes.filter((s) => s.k === 'box') as Extract<Drawing3['shapes'][number], { k: 'box' }>[];
            const order = [...boxes].sort((a, b) => b.depth - a.depth);
            order.forEach((b, oi) => {
                const base = canonical ? ['#e6194b', '#3cb44b', '#4363d8'][names.indexOf(b.s) % 3] : DYN[names.indexOf(b.s) % 6];
                const idx = (xi: number, yi: number, zi: number) => b.pts[xi * 4 + yi * 2 + zi];
                const faces: [number[], number[][], number][] = [
                    [[0, 1, 0], [idx(0, 1, 0), idx(1, 1, 0), idx(1, 1, 1), idx(0, 1, 1)], 0],
                    [[1, 0, 0], [idx(1, 0, 0), idx(1, 1, 0), idx(1, 1, 1), idx(1, 0, 1)], 0.28],
                    [[-1, 0, 0], [idx(0, 0, 0), idx(0, 1, 0), idx(0, 1, 1), idx(0, 0, 1)], 0.28],
                    [[0, 0, 1], [idx(0, 0, 1), idx(1, 0, 1), idx(1, 1, 1), idx(0, 1, 1)], 0.4],
                    [[0, 0, -1], [idx(0, 0, 0), idx(1, 0, 0), idx(1, 1, 0), idx(0, 1, 0)], 0.4],
                ];
                faces.forEach(([nv, pts, sh], fi) => { if (nv[0] * C[0] + nv[1] * C[1] + nv[2] * C[2] > 0.0001) out.push(<polygon key={`b${oi}f${fi}`} points={pts.map((p) => p.join(',')).join(' ')} fill={dark(base, sh)} stroke="#fff" strokeWidth={0.7} />); });
                if (t.style.labels) out.push(<text key={'v' + oi} x={b.top[0]} y={b.top[1] - 6} textAnchor="middle" fontSize={10} fontWeight={700} fill="#251f21">{d.series[b.s][b.i]}</text>);
                if (readback) { const rv = readback.series[b.s][b.i]; const yy = b.base[1] - (rv / dr.ymax) * HW * sc * phC; out.push(<g key={'rb' + oi}><circle cx={b.top[0]} cy={yy} r={5.5} fill="none" stroke="#ffb000" strokeWidth={2} /><text x={b.top[0] + 8} y={yy - 7} fontSize={10.5} fontWeight={700} fill="#ffb000">{rv.toFixed(1)}</text></g>); }
            });
        } else {
            const grid: Record<string, Extract<Drawing3['shapes'][number], { k: 'vert' }>> = {};
            dr.shapes.forEach((s) => { if (s.k === 'vert') grid[s.s + '|' + s.i] = s; });
            const quads: { pts: number[][]; depth: number; v: number }[] = [];
            for (let j = 0; j + 1 < k; j++) for (let i = 0; i + 1 < n; i++) {
                const q = [grid[names[j] + '|' + i], grid[names[j] + '|' + (i + 1)], grid[names[j + 1] + '|' + (i + 1)], grid[names[j + 1] + '|' + i]];
                quads.push({ pts: q.map((s) => s.p), depth: q.reduce((a, s) => a + s.depth, 0) / 4, v: (d.series[names[j]][i] + d.series[names[j]][i + 1] + d.series[names[j + 1]][i + 1] + d.series[names[j + 1]][i]) / 4 });
            }
            quads.sort((a, b) => b.depth - a.depth).forEach((q, qi) => out.push(<polygon key={'q' + qi} points={q.pts.map((p) => p.join(',')).join(' ')} fill={canonical ? mix('#dbeafe', '#1e40af', norm(q.v)) : heat(norm(q.v))} stroke="#fff" strokeWidth={0.8} strokeLinejoin="round" />));
            if (readback) names.forEach((s, j) => d.categories.forEach((_c, i) => { const g = grid[s + '|' + i], rv = readback.series[s][i]; const yy = g.b[1] - (rv / dr.ymax) * HW * sc * phC; out.push(<circle key={`rb${j}-${i}`} cx={g.p[0]} cy={yy} r={4.2} fill="none" stroke="#ffb000" strokeWidth={1.8} />); }));
            if (t.style.labels) names.forEach((s, j) => d.categories.forEach((_c, i) => { const g = grid[s + '|' + i]; out.push(<text key={`v${j}-${i}`} x={g.p[0]} y={g.p[1] - 5} textAnchor="middle" fontSize={8.5} fill="#251f21">{d.series[s][i]}</text>); }));
        }
        return out;
    }, [dr, t3, readback, canonical]);
    return <svg className="vtf-chart" viewBox={`0 0 ${W3} ${H3}`} role="img" aria-label={`3D chart: ${t.title}`}>
        <rect width={W3} height={H3} fill="#fff" />
        <text x={W3 / 2} y={24} textAnchor="middle" fontSize={15} fontWeight={700} fill="#251f21">{t.title}</text>
        {el}
        <text x={12} y={H3 - 10} fontSize={10.5} fill="#585254">view: yaw {Math.round(dr.view.yaw)}°, pitch {Math.round(dr.view.pitch)}°{dr.kind === 'pie3d' ? '' : `, scale ${dr.sc.toFixed(1)} px/unit`}</text>
    </svg>;
}
