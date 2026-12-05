export type H = { id: string; chart: string; diff: number; skill: string; ok: boolean; secs: number; ts: number };
export type Group = { key: string; n: number; ok: number; acc: number; med: number };

export const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Accuracy and median time per group. Wilson lower bound ranks groups so a 1-for-1 group does not beat 18-for-20.
export function groups(h: H[], key: 'skill' | 'chart' | 'diff'): Group[] {
    const m: Record<string, H[]> = {};
    h.forEach((x) => (m[String(x[key])] ||= []).push(x));
    return Object.entries(m).map(([k, v]) => { const ok = v.filter((x) => x.ok).length; return { key: k, n: v.length, ok, acc: ok / v.length, med: median(v.map((x) => x.secs)) }; });
}
export function wilson(ok: number, n: number, z = 1.96) {
    if (!n) return 0;
    const p = ok / n, d = 1 + (z * z) / n;
    return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
}
export const weakest = (g: Group[], min = 3): Group | null => { const c = g.filter((x) => x.n >= min); return c.length ? c.sort((a, b) => wilson(a.ok, a.n) - wilson(b.ok, b.n))[0] : null; };

// Rolling accuracy over a window, one point per answer once the window fills.
export function rolling(h: H[], w = 20): number[] {
    const out: number[] = [];
    for (let i = w - 1; i < h.length; i++) out.push(h.slice(i - w + 1, i + 1).filter((x) => x.ok).length / w);
    return out;
}
// Speed-accuracy: does the user get faster, and is slower better or worse?
export function speedAccuracy(h: H[]) {
    const ok = h.filter((x) => x.ok).map((x) => x.secs), no = h.filter((x) => !x.ok).map((x) => x.secs);
    const mo = median(ok), mn = median(no);
    const verdict = h.length < 10 ? 'Answer at least 10 tasks to see a speed pattern.' : no.length < 3 ? 'Too few misses to compare speed.' : mn < mo * 0.7 ? 'Your misses are faster than your hits. Slow down on the hard ones.' : mn > mo * 1.3 ? 'Your misses take longer than your hits. Those tasks are hard for you, not rushed.' : 'Hits and misses take about the same time.';
    return { medOk: mo, medNo: mn, verdict };
}
// Radar geometry: n axes, radius scaled by accuracy. Returns polygon points.
export function radar(vals: number[], cx: number, cy: number, R: number) {
    const n = vals.length;
    return vals.map((v, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / n; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v] as [number, number]; });
}
export function polygonArea(p: [number, number][]) { let s = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; s += x1 * y2 - x2 * y1; } return Math.abs(s) / 2; }
