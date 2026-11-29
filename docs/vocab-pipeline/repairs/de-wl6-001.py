#!/usr/bin/env python3
"""Repairs applied to Muse's first German grade-7 batch (wordwise-de-wl6-001) after review.

  python3 repairs/de-wl6-001.py IN.jsonl OUT.jsonl

Only facts that were checked by hand are changed:
 1. Cross-language links: Muse labelled many word pairs "shared_root" although the words come from different
    sources (e.g. oeffentlich/public). Only the pairs verified below are kept, the rest are removed.
    Three "cognate" links between unrelated words are removed as well.
 2. Gedanke is an n-declension noun like Buchstabe (des Gedankens, dem Gedanken).
 3. Nouns without a real plural get plural = null (and null plural case forms).
"""
import json
import sys

KEEP_SHARED_ROOT = {  # (german lemma, other lang, other word) verified as genuinely related
    ("Abfall", "en", "offal"), ("Verpackung", "en", "packaging"), ("unsicher", "en", "insecure"),
    ("zweifeln", "en", "doubt"), ("Gemeinschaft", "en", "community"), ("Kumpel", "fr", "copain"),
    ("Heilung", "en", "healing"), ("körperlich", "fr", "corporel"), ("regelmäßig", "en", "regularly"),
    ("mittelalterlich", "en", "medieval"), ("Kanal", "en", "channel"), ("schriftlich", "en", "script"),
    ("Experiment", "fr", "expérience"), ("Nachbarschaft", "en", "neighborhood"), ("verbinden", "en", "bind"),
    ("vernetzt", "en", "net"), ("Gedanke", "en", "thought"),
}
DROP_COGNATE = {("Beobachtung", "en", "observation"), ("Beobachtung", "fr", "observation"), ("Anwendung", "en", "application")}
NO_PLURAL = {"Ärger", "Schwerkraft", "Vielfalt", "Nachhilfe", "Anwesenheit", "Begeisterung", "Luftverschmutzung", "Ernährung", "Vorsorge"}

stats = {"shared_root_removed": 0, "cognate_removed": 0, "no_plural": 0, "n_declension": 0}
out = []
for line in open(sys.argv[1], encoding="utf-8"):
    if not line.strip():
        continue
    c = json.loads(line)
    keep = []
    for b in c["bridges"]:
        key = (c["lemma"], b["lang"], b["word"])
        if b["type"] == "shared_root" and key not in KEEP_SHARED_ROOT:
            stats["shared_root_removed"] += 1
            continue
        if b["type"] == "cognate" and key in DROP_COGNATE:
            stats["cognate_removed"] += 1
            continue
        keep.append(b)
    c["bridges"] = keep
    if c["lang"] == "de" and c["pos"] == "noun":
        g = c["grammar"]
        if c["lemma"] == "Gedanke" and not g.get("n_declension"):
            g["n_declension"] = True
            stats["n_declension"] += 1
        if c["lemma"] in NO_PLURAL and g.get("plural"):
            g["plural"] = None
            for k in g["cases"]:
                g["cases"][k]["pl"] = None
            stats["no_plural"] += 1
    out.append(c)
with open(sys.argv[2], "w", encoding="utf-8") as f:
    for c in out:
        f.write(json.dumps(c, ensure_ascii=False) + "\n")
print(len(out), "cards written;", stats)
