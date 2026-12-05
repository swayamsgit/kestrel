import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChartView } from './chart';
import { draw, fmtAnswer, type Task } from './gen';

export function taskRecord(t: Task) {
    return {
        id: t.id, chart: t.chart, difficulty: t.diff, template: t.template, skill: t.skill,
        question: t.question, answer: t.answer, answer_type: t.atype, tolerance: t.tol,
        title: t.title, options: t.options, data: t.data, params: t.params, ...(t.src ? { source: t.src + ' (World Bank, CC BY 4.0)' } : {}),
    };
}

export function evalPackJsonl(tasks: Task[]): string {
    return tasks.map((t) => JSON.stringify({
        id: t.id, image: `images/${t.id}.png`,
        prompt: `${t.title}. ${t.question} Answer with just the ${t.atype === 'boolean' ? 'yes or no' : t.atype === 'number' || t.atype === 'count' ? 'number' : 'option'}.`,
        answer: fmtAnswer(t, t.answer), answer_raw: t.answer, tolerance: t.tol,
        chart: t.chart, difficulty: t.diff, skill: t.skill, template: t.template,
    })).join('\n');
}

export function jsonlFor(tasks: Task[]): string {
    return tasks.map((t) => JSON.stringify(taskRecord(t))).join('\n');
}

export function csvFor(tasks: Task[]): string {
    const esc = (v: any) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = 'id,chart,difficulty,template,skill,question,answer,answer_type,tolerance';
    const rows = tasks.map((t) => [t.id, t.chart, t.diff, t.template, t.skill, t.question, fmtAnswer(t, t.answer), t.atype, t.tol].map(esc).join(','));
    return [head, ...rows].join('\n');
}


export function runnerPy(): string {
    return String.raw`#!/usr/bin/env python3
"""Kestrel eval runner: score a vision model on a Kestrel eval pack.

Setup:
    unzip kestrel-eval-pack.zip -d kestrel-pack
    OPENAI_BASE_URL=http://localhost:11434/v1 OPENAI_API_KEY=none \
        python kestrel_eval_runner.py --pack kestrel-pack --model llava

Works with any OpenAI-compatible chat endpoint that accepts image input
(LM Studio, Ollama, vLLM, OpenAI, ...). Writes results.json into the pack
folder and prints accuracy overall and by chart, difficulty and skill.
Only the Python standard library is used.
"""
import argparse, base64, json, os, re, sys, time, urllib.request


def load_pack(pack):
    rows = []
    with open(os.path.join(pack, 'eval.jsonl')) as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def ask_model(base, key, model, prompt, image_b64):
    body = {
        'model': model,
        'messages': [{'role': 'user', 'content': [
            {'type': 'text', 'text': prompt},
            {'type': 'image_url', 'image_url': {'url': 'data:image/png;base64,' + image_b64}},
        ]}],
        'max_tokens': 64,
        'temperature': 0,
    }
    req = urllib.request.Request(
        base.rstrip('/') + '/chat/completions',
        data=json.dumps(body).encode(),
        headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read())['choices'][0]['message']['content']


def norm(s):
    return re.sub(r'\s+', ' ', str(s).strip().lower())


def check(rec, raw):
    """Mirror the Kestrel verifier: exact for categories/booleans, tolerance for numbers."""
    a = rec['answer']
    if isinstance(rec.get('answer_raw'), bool):
        t = norm(raw)
        want = 'yes' if rec['answer_raw'] else 'no'
        return t.startswith(want)
    try:
        want = float(a)
    except (TypeError, ValueError):
        return norm(raw) == norm(a) or norm(raw).startswith(norm(a))
    m = re.search(r'-?\d+(\.\d+)?', str(raw).replace(',', ''))
    if not m:
        return False
    return abs(float(m.group(0)) - want) <= float(rec.get('tolerance') or 0) + 1e-9


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pack', default='.', help='folder with eval.jsonl and images/')
    ap.add_argument('--model', required=True, help='model name for the endpoint')
    ap.add_argument('--limit', type=int, default=0, help='score only the first N tasks')
    args = ap.parse_args()
    base = os.environ.get('OPENAI_BASE_URL', 'http://localhost:11434/v1')
    key = os.environ.get('OPENAI_API_KEY', 'none')
    rows = load_pack(args.pack)
    if args.limit:
        rows = rows[:args.limit]
    results, t0 = [], time.time()
    for i, rec in enumerate(rows):
        img = os.path.join(args.pack, rec['image'])
        with open(img, 'rb') as f:
            b64 = base64.b64encode(f.read()).decode()
        try:
            raw = ask_model(base, key, args.model, rec['prompt'], b64)
            ok = check(rec, raw)
        except Exception as e:  # endpoint hiccup counts as a miss, not a crash
            raw, ok = 'ERROR: ' + str(e), False
        results.append({'id': rec['id'], 'ok': ok, 'model_answer': raw,
                        'expected': rec['answer'], 'chart': rec['chart'],
                        'difficulty': rec['difficulty'], 'skill': rec['skill']})
        print(f"[{i + 1}/{len(rows)}] {rec['id']} {'ok' if ok else 'MISS'} (model: {str(raw)[:40]!r}, expected: {rec['answer']})")
    def acc(rs):
        return round(100.0 * sum(r['ok'] for r in rs) / len(rs), 1) if rs else 0.0
    def group(key):
        out = {}
        for r in results:
            out.setdefault(r[key], []).append(r)
        return {k: acc(v) for k, v in sorted(out.items(), key=lambda kv: str(kv[0]))}
    summary = {'model': args.model, 'tasks': len(results), 'overall_pct': acc(results),
               'by_chart': group('chart'), 'by_difficulty': group('difficulty'),
               'by_skill': group('skill'), 'seconds': round(time.time() - t0, 1)}
    with open(os.path.join(args.pack, 'results.json'), 'w') as f:
        json.dump({'summary': summary, 'results': results}, f, indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == '__main__':
    main()
`;
}

export function downloadBlob(name: string, blob: Blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function downloadText(name: string, text: string, type = 'text/plain') {
    downloadBlob(name, new Blob([text], { type }));
}

export async function pngFor(t: Task): Promise<Blob> {
    const svg = renderToStaticMarkup(<ChartView t={t} dr={draw(t)} canonical />).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" ');
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
        const c = document.createElement('canvas');
        c.width = 1280; c.height = 800;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        return await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
    } finally {
        URL.revokeObjectURL(url);
    }
}

// ----- minimal store-only ZIP writer -----
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();

function crc32(buf: Uint8Array): number {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

export function zipStore(files: { name: string; data: Uint8Array }[]): Blob {
    const enc = new TextEncoder();
    const parts: Uint8Array[] = [];
    const central: Uint8Array[] = [];
    let offset = 0;
    const u16 = (v: number) => new Uint8Array([v & 0xff, (v >>> 8) & 0xff]);
    const u32 = (v: number) => new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]);
    for (const f of files) {
        const name = enc.encode(f.name);
        const crc = crc32(f.data);
        const local = [u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0), name];
        const localSize = local.reduce((a, p) => a + p.length, 0);
        central.push(...[u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name]);
        parts.push(...local, f.data);
        offset += localSize + f.data.length;
    }
    const centralSize = central.reduce((a, p) => a + p.length, 0);
    const end = [u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(centralSize), u32(offset), u16(0)];
    return new Blob([...parts, ...central, ...end] as any, { type: 'application/zip' });
}
