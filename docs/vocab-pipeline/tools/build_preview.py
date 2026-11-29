#!/usr/bin/env python3
"""Bundle the WordWise app and its word data into ONE html file (for a quick preview link or a USB-stick copy).

  python3 docs/vocab-pipeline/tools/build_preview.py wordwise OUTPUT.html

The bundle has no service worker (no offline install); progress is still saved in the browser.
"""
import json
import re
import sys
from pathlib import Path

app = Path(sys.argv[1] if len(sys.argv) > 1 else "wordwise")
out = Path(sys.argv[2] if len(sys.argv) > 2 else "wordwise-preview.html")
html = (app / "index.html").read_text(encoding="utf-8")

css = (app / "styles.css").read_text(encoding="utf-8")
html = re.sub(r'<link rel="stylesheet" href="styles.css">', lambda m: "<style>\n" + css + "\n</style>", html)
html = re.sub(r'<link rel="manifest"[^>]*>\n?', "", html)
html = re.sub(r'<link rel="apple-touch-icon"[^>]*>\n?', "", html)
html = re.sub(r'<link rel="icon"[^>]*>\n?', "", html)

data = json.dumps((app / "data" / "de.jsonl").read_text(encoding="utf-8"), ensure_ascii=False).replace("</", "<\\/")
data_tag = "<script>window.WORDWISE_DATA = {de: " + data + "};</script>\n"


def inline(m):
    code = (app / m.group(1)).read_text(encoding="utf-8").replace("</script", "<\\/script")
    return "<script>\n" + code + "\n</script>"


html = re.sub(r'<script src="(js/[^"]+)"></script>', inline, html)
html = html.replace("<script>\n/* WordWise core", data_tag + "<script>\n/* WordWise core", 1)
out.write_text(html, encoding="utf-8")
print(f"wrote {out} ({out.stat().st_size / 1024:.0f} KB)")
