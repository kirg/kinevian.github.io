#!/usr/bin/env python3
"""Replace "wrong" answers that repeat the correct definition (or each other) by the definition of another word.

  python3 repairs/fix-duplicate-distractors.py content/de.jsonl      (edits the file in place, safe to run again)

The replacement is the kid definition of a different word of the same part of speech and level, picked by a fixed
rule, so the result is the same every time.
"""
import json
import re
import sys
import unicodedata
import zlib


def norm(s):
    s = str(s or "").lower().replace("ß", "ss")
    s = "".join(ch for ch in unicodedata.normalize("NFD", s) if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9 ]", "", s).strip()


path = sys.argv[1]
cards = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
fixed = 0
for c in cards:
    sense = c["senses"][0]
    right = {norm(sense["kid_def"]), norm(sense["adult_def"])}
    seen, keep = set(right), []
    for m in c["distractors"]["meanings"]:
        k = norm(m)
        if k not in seen:
            keep.append(m); seen.add(k)
    if len(keep) == len(c["distractors"]["meanings"]):
        continue
    pool = [o for o in cards if o["pos"] == c["pos"] and o["wl"] == c["wl"] and o["id"] != c["id"]]
    pool.sort(key=lambda o: zlib.crc32((c["id"] + o["id"]).encode()))
    for o in pool:
        cand = o["senses"][0]["kid_def"]
        if norm(cand) not in seen and len(keep) < 3:
            keep.append(cand); seen.add(norm(cand))
    c["distractors"]["meanings"] = keep
    fixed += 1
with open(path, "w", encoding="utf-8") as f:
    for c in cards:
        f.write(json.dumps(c, ensure_ascii=False) + "\n")
print(fixed, "cards fixed in", path)
