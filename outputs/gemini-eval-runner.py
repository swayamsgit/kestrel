#!/usr/bin/env python3
"""Kestrel eval runner for the Gemini API (standard library only).

    GEMINI_API_KEY=... python gemini-eval-runner.py --pack kestrel-pack --model gemini-flash-lite-latest

Same pack format and same results.json shape as sample-eval-runner.py, so the
file imports straight into the Atlas tab. Scoring mirrors the Kestrel verifier.
"""
import argparse, concurrent.futures, base64, json, os, re, sys, time, urllib.error, urllib.request

def ask(key, model, prompt, b64):
    body = {'contents': [{'parts': [{'text': prompt}, {'inline_data': {'mime_type': 'image/png', 'data': b64}}]}],
            'generationConfig': {'temperature': 0, 'maxOutputTokens': 512}}
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
    for attempt in range(6):
        req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                j = json.loads(r.read())
            parts = j['candidates'][0]['content'].get('parts', [])
            return ''.join(p.get('text', '') for p in parts).strip()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 503) and attempt < 5:
                time.sleep(4 * (attempt + 1)); continue
            raise RuntimeError(f'HTTP {e.code}')
        except (KeyError, IndexError):
            raise RuntimeError('empty response')

def norm(s): return re.sub(r'\s+', ' ', str(s).strip().lower())

def check(rec, raw):
    a = rec['answer']
    if isinstance(rec.get('answer_raw'), bool):
        return norm(raw).startswith('yes' if rec['answer_raw'] else 'no')
    try: want = float(a)
    except (TypeError, ValueError): return norm(raw) == norm(a) or norm(raw).startswith(norm(a))
    m = re.search(r'-?\d+(\.\d+)?', str(raw).replace(',', ''))
    return bool(m) and abs(float(m.group(0)) - want) <= float(rec.get('tolerance') or 0) + 1e-9

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pack', default='.'); ap.add_argument('--model', required=True)
    ap.add_argument('--limit', type=int, default=0); ap.add_argument('--delay', type=float, default=0.0); ap.add_argument('--workers', type=int, default=3)
    a = ap.parse_args()
    key = os.environ['GEMINI_API_KEY']
    rows = [json.loads(l) for l in open(os.path.join(a.pack, 'eval.jsonl')) if l.strip()]
    if a.limit: rows = rows[:a.limit]
    t0 = time.time()
    cp = os.path.join(a.pack, 'results.partial.jsonl')  # checkpoint: reruns skip finished tasks
    done = {}
    if os.path.exists(cp):
        for l in open(cp):
            if l.strip(): d = json.loads(l); done[d['id']] = d
    def one(ix):
        i, rec = ix
        if rec['id'] in done: return done[rec['id']]
        b64 = base64.b64encode(open(os.path.join(a.pack, rec['image']), 'rb').read()).decode()
        try: raw = ask(key, a.model, rec['prompt'], b64); ok = check(rec, raw); err = False
        except Exception as e: raw, ok, err = 'ERROR: ' + str(e), False, True
        time.sleep(a.delay)
        print(f"[{i+1}/{len(rows)}] {rec['id']} {'ok' if ok else 'MISS'} model={raw[:30]!r} expected={rec['answer']}", flush=True)
        out = {'id': rec['id'], 'ok': ok, 'error': err, 'model_answer': raw, 'expected': rec['answer'], 'chart': rec['chart'], 'difficulty': rec['difficulty'], 'skill': rec['skill'], 'template': rec.get('template')}
        if not err:
            with open(cp, 'a') as f: f.write(json.dumps(out) + '\n')
        return out
    with concurrent.futures.ThreadPoolExecutor(a.workers) as ex:
        res = list(ex.map(one, enumerate(rows)))
    scored = [r for r in res if not r['error']]
    acc = lambda rs: round(100.0 * sum(r['ok'] for r in rs) / len(rs), 1) if rs else 0.0
    def group(k):
        o = {}
        for r in scored: o.setdefault(r[k], []).append(r)
        return {str(x): acc(v) for x, v in sorted(o.items(), key=lambda kv: str(kv[0]))}
    summary = {'model': a.model, 'tasks': len(res), 'api_errors': len(res) - len(scored), 'overall_pct': acc(scored), 'by_chart': group('chart'), 'by_difficulty': group('difficulty'), 'by_skill': group('skill'), 'by_template': group('template'), 'seconds': round(time.time() - t0, 1)}
    json.dump({'summary': summary, 'results': res}, open(os.path.join(a.pack, 'results.json'), 'w'), indent=1)
    print(json.dumps(summary, indent=1))

if __name__ == '__main__': main()
