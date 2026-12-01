#!/usr/bin/env python3
"""Remove two filler cloze sentences that were copied onto 50 German cards (no context, so the answer is a guess).
Idempotent. Run from docs/vocab-pipeline: python3 repairs/de-drop-filler-cloze.py"""
import json
from pathlib import Path

FILLER = ("Das neue Wort in unserer Liste heißt ___.", "Im Wörterbuch steht ___ an einer frühen Stelle.")
p = Path("content/de.jsonl")
rows = [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()]
fixed = 0
for c in rows:
    keep = [z for z in c.get("cloze") or [] if z.get("sentence") not in FILLER]
    if len(keep) != len(c.get("cloze") or []):
        c["cloze"] = keep
        if not keep and "no_cloze" not in (c.get("flags") or []):
            c["flags"] = (c.get("flags") or []) + ["no_cloze"]
        fixed += 1
p.write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in rows), encoding="utf-8")
print(f"{fixed} cards had filler cloze sentences removed")
