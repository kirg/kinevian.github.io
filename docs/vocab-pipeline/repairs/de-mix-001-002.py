#!/usr/bin/env python3
"""Repairs applied to Muse's German batches wordwise-de-mix-001/002 (levels 4, 5, 7, 8) after review.

  python3 repairs/de-mix-001-002.py IN.jsonl OUT.jsonl

1. "shared_root" links: only pairs verified by hand are kept (the rest named different origins, were translations
   or loan-translations of each other). Two "cognate" links between non-cognates are removed.
2. Algorithmus is not an n-declension noun (genitive: des Algorithmus).
3. umweltbewusst: the flags field had received the image description; reset to an empty list.
"""
import json
import sys

KEEP = {  # (german lemma, other lang, other word)
    ("Klavier", "fr", "clavier"), ("talentiert", "fr", "talentueux"), ("regieren", "fr", "régner"), ("Münze", "en", "mint"),
    ("verstehen", "en", "understand"), ("Landkarte", "fr", "carte"), ("Skizze", "en", "sketch"), ("Theatersaal", "fr", "théâtre"),
    ("ressourcenschonend", "fr", "ressource"), ("sortieren", "en", "sort"), ("Familienleben", "fr", "famille"),
    ("Familienmitglied", "fr", "famille"), ("Stiefmutter", "en", "stepmother"), ("Stiefvater", "en", "stepfather"),
    ("krönen", "fr", "couronner"), ("schulisch", "fr", "scolaire"), ("erproben", "fr", "éprouver"), ("freiwillig", "en", "voluntary"),
    ("kandidieren", "fr", "candidat"), ("kandidieren", "en", "candidate"), ("Minderheit", "fr", "minorité"),
    ("Halbfinale", "fr", "demi-finale"), ("aktivieren", "en", "activate"), ("deaktivieren", "en", "deactivate"), ("per", "fr", "par"),
    ("Zwischenstopp", "en", "stopover"), ("innerlich", "en", "inner"), ("aufrichtig", "en", "upright"), ("auskurieren", "en", "cure"),
    ("skizzieren", "fr", "esquisser"), ("Sozialstruktur", "fr", "structure sociale"), ("Rollenverteilung", "fr", "rôle"),
    ("Karriereweg", "fr", "carrière"), ("kameradschaftlich", "fr", "camarade"), ("Immunsystem", "en", "immune system"),
    ("therapieren", "fr", "thérapie"), ("Ressourcenbedarf", "fr", "ressource"),
}
DROP_COGNATE = {("Pflanzenfresser", "fr", "herbivore"), ("Wirbeltier", "fr", "vertébré")}
stats = {"shared_root_removed": 0, "cognate_removed": 0, "fixed": 0}
out = []
for line in open(sys.argv[1], encoding="utf-8"):
    if not line.strip():
        continue
    c = json.loads(line)
    keep = []
    for b in c["bridges"]:
        key = (c["lemma"], b["lang"], b["word"])
        if b["type"] == "shared_root" and key not in KEEP:
            stats["shared_root_removed"] += 1
            continue
        if b["type"] == "cognate" and key in DROP_COGNATE:
            stats["cognate_removed"] += 1
            continue
        keep.append(b)
    c["bridges"] = keep
    if c["lemma"] == "Algorithmus" and c["grammar"].get("n_declension"):
        c["grammar"]["n_declension"] = False; stats["fixed"] += 1
    if not isinstance(c["flags"], list):
        c["flags"] = []; stats["fixed"] += 1
    out.append(c)
with open(sys.argv[2], "w", encoding="utf-8") as f:
    for c in out:
        f.write(json.dumps(c, ensure_ascii=False) + "\n")
print(len(out), "cards written;", stats)
