#!/usr/bin/env python3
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
