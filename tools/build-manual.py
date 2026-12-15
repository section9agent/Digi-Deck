#!/usr/bin/env python3
"""Builds the in-app user manual (assets/manual/manual.html) from docs/MANUAL.md.
Run after editing docs/MANUAL.md:  python3 tools/build-manual.py   (needs: pip install markdown)"""
import html, os, re, markdown

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, 'docs', 'MANUAL.md'), encoding='utf-8').read()
md = markdown.Markdown(extensions=['tables', 'toc', 'sane_lists'], extension_configs={'toc': {'toc_depth': '2-2'}})
body = md.convert(src)
toc = md.toc
CSS = """
:root{--bg:#0f141b;--panel:#161d27;--ink:#dfe6ee;--muted:#93a2b4;--line:#2a3545;--accent:#5fb0ff;--code:#1d2633}
:root[data-theme=light]{--bg:#f6f7f9;--panel:#fff;--ink:#1b2430;--muted:#5b6777;--line:#d9dee6;--accent:#1a6fd1;--code:#eef1f5}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "Segoe UI",system-ui,-apple-system,sans-serif}
.wrap{display:grid;grid-template-columns:230px minmax(0,1fr);min-height:100vh}
nav{position:sticky;top:0;height:100vh;overflow:auto;padding:22px 16px;background:var(--panel);border-right:1px solid var(--line)}
nav .t{font-weight:700;font-size:16px;margin-bottom:12px}nav ul{list-style:none;margin:0;padding:0}nav li{margin:2px 0}
nav a{color:var(--muted);text-decoration:none;display:block;padding:4px 8px;border-radius:6px}nav a:hover{color:var(--ink);background:var(--code)}
main{max-width:860px;padding:28px 40px 80px}h1{font-size:28px;margin:0 0 18px}h2{font-size:22px;margin:42px 0 10px;padding-top:12px;border-top:1px solid var(--line)}
h3{font-size:16px;margin:24px 0 6px}a{color:var(--accent)}code{background:var(--code);padding:1px 5px;border-radius:4px;font-size:13px}
table{border-collapse:collapse;width:100%;margin:10px 0 16px;font-size:14px}th,td{border:1px solid var(--line);padding:6px 9px;text-align:left;vertical-align:top}
th{background:var(--code)}li{margin:3px 0}
@media (max-width:720px){.wrap{grid-template-columns:1fr}nav{position:static;height:auto}main{padding:18px 16px}}
"""
page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Digi-Deck User Manual</title><style>{CSS}</style></head>
<body><div class="wrap"><nav><div class="t">Digi-Deck Manual</div>{toc}</nav><main>{body}</main></div>
<script>try{{if(matchMedia('(prefers-color-scheme: light)').matches)document.documentElement.dataset.theme='light'}}catch(e){{}}</script></body></html>"""
out = os.path.join(root, 'assets', 'manual', 'manual.html')
open(out, 'w', encoding='utf-8').write(page)
print('wrote', out)
