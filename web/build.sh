#!/bin/sh
# Builds dist-<theme>/index.html: one self-contained file, no server needed. Deploy by dropping it on any static host.
# Usage: sh build.sh [light|aurora|paper]   (default: light)
THEME="${1:-light}"
OUT="dist-$THEME"
mkdir -p "$OUT"
npx esbuild src/main.tsx --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile="$OUT/app.js"
THEME="$THEME" OUT="$OUT" python3 - <<'PY'
import os
out=os.environ['OUT']
js=open(f'{out}/app.js').read().replace('</script>','<\\/script>')
css=open('src/app.css').read()+open(f"src/themes/{os.environ['THEME']}.css").read()
FAV_THEME=os.environ['THEME']
head='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kestrel: chart tests with verified answers</title>
<meta name="description" content="Kestrel generates chart-reading tasks with verified ground-truth answers, and benchmarks how well solvers read them.">
<meta name="theme-color" content="#0c0c0c"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png"><meta property="og:type" content="website"><meta property="og:title" content="Kestrel: chart tests with verified answers"><meta property="og:description" content="Chart-reading tasks whose answers are proven by reading the drawn pixels back. Generate, solve and benchmark."><meta property="og:url" content="https://kestrel-vtf.pages.dev/"><meta name="twitter:card" content="summary"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Plus+Jakarta+Sans:wght@500;600;700&family=Space+Grotesk:wght@500;600;700&family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Bricolage+Grotesque:wght@500;600;700&family=IBM+Plex+Mono:wght@500;600;700&family=Sora:wght@500;600;700&family=Archivo:wght@500;700;800&family=Inter+Tight:wght@500;600;700&family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700&family=Syne:wght@500;600;700;800&family=Michroma&family=Nunito:wght@700;800&family=Figtree:wght@500;600;800&family=Syncopate:wght@400;700&display=swap" rel="stylesheet">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 34'%3E%3Crect width='34' height='34' rx='5' fill='%230b0b0b'/%3E%3Cpath d='M6.5 10.5 L22 8 L28.5 12.5 L25 15 L27 18.5 L20 15.5 L17.5 26 L11.5 20 L8 21.5 Z' fill='%23ffb000'/%3E%3Cpath d='M9.5 13.5 L14.5 15.5 L9 17.5 Z' fill='%230b0b0b'/%3E%3Ccircle cx='21' cy='12.3' r='1.6' fill='%230b0b0b'/%3E%3C/svg%3E">
<style>'''
if FAV_THEME=='telemetry':
    head=head.replace('%233ddc97','%230c0c0c').replace('%2305271a','%23ffb000')
open(f'{out}/index.html','w').write(head+css+'</style></head><body><div id="root"></div><script>'+js+'</script></body></html>')
PY
