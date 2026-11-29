#!/usr/bin/env python3
"""Bundle the WordWise app and its word data into ONE html file (for a quick preview link or a USB-stick copy).

  python3 docs/vocab-pipeline/tools/build_preview.py wordwise OUTPUT.html [--extra fr=samples/learner-fr.jsonl --extra en=...]

--extra adds more languages from any JSONL file (for previews only; the real app loads data/<lang>.jsonl).

The bundle has no service worker (no offline install); progress is still saved in the browser.
"""
import json
import re
import sys
from pathlib import Path

args = sys.argv[1:]
extras = {}
while "--extra" in args:
    i = args.index("--extra")
    k, v = args[i + 1].split("=", 1)
    extras[k] = Path(v)
    del args[i:i + 2]
app = Path(args[0] if args else "wordwise")
out = Path(args[1] if len(args) > 1 else "wordwise-preview.html")
html = (app / "index.html").read_text(encoding="utf-8")

css = (app / "styles.css").read_text(encoding="utf-8")
html = re.sub(r'<link rel="stylesheet" href="styles.css">', lambda m: "<style>\n" + css + "\n</style>", html)
html = re.sub(r'<link rel="manifest"[^>]*>\n?', "", html)
html = re.sub(r'<link rel="apple-touch-icon"[^>]*>\n?', "", html)
html = re.sub(r'<link rel="icon"[^>]*>\n?', "", html)

import collections

langs = {"de": app / "data" / "de.jsonl"}
langs.update(extras)
manifest = {"languages": {}}
parts = []
for lang, path in langs.items():
    text = path.read_text(encoding="utf-8")
    rows = [json.loads(x) for x in text.splitlines() if x.strip()]
    manifest["languages"][lang] = {"cards": len(rows), "levels": {str(k): v for k, v in sorted(collections.Counter(r["wl"] for r in rows).items())}}
    parts.append(json.dumps(lang) + ": " + json.dumps(text, ensure_ascii=False))
parts.append("manifest: " + json.dumps(manifest))
data = "{" + ", ".join(parts) + "}"
data_tag = "<script>window.WORDWISE_DATA = " + data.replace("</", "<\\/") + ";</script>\n"


def inline(m):
    code = (app / m.group(1)).read_text(encoding="utf-8").replace("</script", "<\\/script")
    return "<script>\n" + code + "\n</script>"


html = re.sub(r'<script src="(js/[^"]+)"></script>', inline, html)
html = html.replace("<script>\n/* WordWise core", data_tag + "<script>\n/* WordWise core", 1)
out.write_text(html, encoding="utf-8")
print(f"wrote {out} ({out.stat().st_size / 1024:.0f} KB)")
