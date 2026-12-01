#!/usr/bin/env python3
"""Check WordWise card files pasted from ChatGPT / Gemini / Claude, and merge good cards.

Usage:
  python3 validate.py drafts/de/de-wl3-007.gemini.jsonl            # check only
  python3 validate.py drafts/de/*.reviewed.jsonl --merge content/   # check, then merge valid cards
  python3 validate.py FILE --fix-prompt                             # print a "fix these cards" message to paste back

The input may be the raw reply: code fences and blank lines are ignored.
Merging writes content/<lang>.jsonl, one card per id (newer files replace older cards).
Only the Python standard library is needed.
"""
import argparse
import json
import re
import sys
from pathlib import Path

LANGS = {"en", "de", "fr"}
POS = {"noun", "verb", "adjective", "adverb", "preposition", "conjunction",
       "pronoun", "interjection", "phrase"}
CEFR = {"A1", "A2", "B1", "B2", "C1", "C2"}
BRIDGE_TYPES = {"cognate", "false_friend", "shared_root", "literal"}
MNEMONIC_TYPES = {"sound", "image", "story", "bridge", "morphology"}
REQUIRED = ["id", "lang", "lemma", "pos", "wl", "cefr", "themes", "syllables", "ipa",
            "grammar", "senses", "etymology", "family", "synonyms", "antonyms",
            "collocations", "bridges", "mnemonics", "watch_out", "distractors",
            "cloze", "image_prompt", "flags"]
OPTIONAL = {"review", "source", "emoji", "_errors", "schema", "ext", "meta"}
DE_ARTICLE = {"m": "der", "f": "die", "n": "das"}
DE_CASE_ART = {"m": {"nom": "der", "acc": "den", "dat": "dem", "gen": "des"},
               "f": {"nom": "die", "acc": "die", "dat": "der", "gen": "der"},
               "n": {"nom": "das", "acc": "das", "dat": "dem", "gen": "des"},
               "pl": {"nom": "die", "acc": "die", "dat": "den", "gen": "der"}}
SCHEMA = "wordwise.card/1"
UK_SPELLING = re.compile(r"\b(colour\w*|favourite\w*|neighbour\w*|grey|centre\w*|[Mm]um|mummy|realise\w*|organise\w*)\b")
SPELLING = "de"  # set from --spelling; "ch" accepts Swiss ss instead of ß
SWISS_SS = re.compile(r"\b(?:[Gg]ross\w*|[Ss]trasse\w*|draussen|[Aa]usser\w*|heiss\w*|[Ww]eiss\w*|[Ff]uss\w*|Spass|Gruss|[Gg]rüss\w*|[Ss]chliess\w*)")
CASES = ["nom", "acc", "dat", "gen"]
TARGET = re.compile(r"\[\[([^\[\]]+)\]\]")


def WW_norm(s):
    s = str(s or "").lower().replace("ß", "ss")
    s = "".join(ch for ch in __import__("unicodedata").normalize("NFD", s) if __import__("unicodedata").category(ch) != "Mn")
    return re.sub(r"[^a-z0-9 ]", "", s).strip()


def words(text):
    return len(re.findall(r"[\w'’-]+", text or ""))


def check_card(c, seen):
    """Return (errors, warnings) for one card."""
    e, w = [], []
    for k in REQUIRED:
        if k not in c:
            e.append(f"missing field '{k}'")
    for k in c:
        # forward compatible: fields starting with x_ and anything inside "ext" are allowed
        if k not in REQUIRED and k not in OPTIONAL and not k.startswith("x_"):
            w.append(f"unknown field '{k}' (use x_{k} or put it in ext)")
    if "flags" in c and not (isinstance(c["flags"], list) and all(isinstance(f, str) for f in c["flags"])):
        e.append("flags must be a list of short strings (it is " + type(c["flags"]).__name__ + ")")
    if "ext" in c and not isinstance(c["ext"], dict):
        e.append("ext must be an object")
    if c.get("schema") not in (None, SCHEMA):
        w.append(f"schema '{c.get('schema')}' is not {SCHEMA}")
    if e:
        return e, w

    lang, pos, lemma, wl = c["lang"], c["pos"], c["lemma"], c["wl"]
    others = sorted(LANGS - {lang})
    if lang not in LANGS:
        e.append(f"lang must be one of {sorted(LANGS)}")
    if pos not in POS:
        e.append(f"pos '{pos}' not allowed")
    if not isinstance(wl, int) or not 1 <= wl <= 12:
        e.append("wl must be an integer 1-12")
        wl = 12
    if c["cefr"] not in CEFR:
        e.append("cefr must be A1-C2")
    want_id = f"{lang}:{str(lemma).lower().replace(' ', '_')}:{pos}"
    if c["id"] != want_id and not str(c["id"]).startswith(want_id + "~"):
        e.append(f"id should be '{want_id}' (add ~2, ~bench… only to tell apart two different words that are spelled alike)")
    if c["id"] in seen:
        e.append("duplicate id in this file")
    seen.add(c["id"])
    if lang == "de" and pos == "noun" and lemma[:1] != lemma[:1].upper():
        e.append("German noun lemma must be capitalised")
    if re.match(r"^(der|die|das|le|la|les|l'|the|a|an)\s", str(lemma), re.I):
        e.append("lemma must not include the article")
    for t in c["themes"] if isinstance(c["themes"], list) else []:
        if not isinstance(t, str) or " " in t or t != t.lower():
            w.append(f"theme '{t}' should be lower-case without spaces (use hyphens)")
    if lang == "de" and SPELLING == "de":
        def strings(x):
            if isinstance(x, str):
                yield x
            elif isinstance(x, dict):
                for k, v in x.items():
                    if k not in ("ext", "translations"):
                        yield from strings(v)
            elif isinstance(x, list):
                for v in x:
                    yield from strings(v)
        swiss = sorted({m for t in strings({k: v for k, v in c.items() if k != "ext"}) for m in SWISS_SS.findall(t)})
        if swiss:
            e.append("German spelling: use ß, not Swiss ss, in " + ", ".join(swiss[:6]) + " (run with --spelling ch if you want Swiss spelling)")
    if not str(c["ipa"]).startswith(("/", "[")):
        w.append("ipa should be in /slashes/")

    # senses
    senses = c["senses"]
    if not isinstance(senses, list) or not senses:
        e.append("senses must be a non-empty list")
        senses = []
    if len(senses) > (2 if wl <= 4 else 3):
        e.append(f"too many senses for WL{wl}")
    lem = str(lemma).lower()
    for i, s in enumerate(senses, 1):
        p = f"sense {i}: "
        for k in ("kid_def", "adult_def", "translations", "examples"):
            if k not in s:
                e.append(p + f"missing '{k}'")
        if any(k not in s for k in ("kid_def", "adult_def", "translations", "examples")):
            continue
        if words(s["kid_def"]) > 15:
            e.append(p + f"kid_def has {words(s['kid_def'])} words (max 15)")
        if lem and re.search(r"\b" + re.escape(lem), str(s["kid_def"]).lower()):
            w.append(p + "kid_def seems to use the word itself")
        if words(s["adult_def"]) > 30:
            w.append(p + "adult_def longer than 30 words")
        tr = s["translations"] or {}
        for o in others:
            if not tr.get(o):
                e.append(p + f"missing translation '{o}'")
        ex = s["examples"] or []
        need = (3, 3) if i == 1 else (1, 2)
        if not need[0] <= len(ex) <= need[1]:
            e.append(p + f"needs {need[0]}-{need[1]} examples, has {len(ex)}")
        for j, x in enumerate(ex, 1):
            q = p + f"example {j}: "
            text = x.get("text", "")
            sep = lang == "de" and pos == "verb" and (c.get("grammar") or {}).get("separable_prefix")
            if len(TARGET.findall(text)) not in ((1, 2) if sep else (1,)):
                e.append(q + "mark the target word with [[ ]] exactly once" + (" (twice for a separable verb: verb + prefix)" if sep else ""))
            limit = 12 if wl <= 4 else 20
            if words(TARGET.sub(r"\1", text)) > limit:
                w.append(q + f"longer than {limit} words")
            if x.get("audience") not in ("kid", "adult"):
                e.append(q + "audience must be kid or adult")
            xt = x.get("translations") or {}
            for o in others:
                if not xt.get(o):
                    e.append(q + f"missing translation '{o}'")

    for s in senses:
        for x in s.get("examples") or []:
            m = UK_SPELLING.search(str((x.get("translations") or {}).get("en", "")))
            if m:
                w.append(f"English translation should use US spelling ('{m.group(0)}')")
    # grammar
    g = c["grammar"] if isinstance(c["grammar"], dict) else {}
    if lang == "de" and pos == "noun":
        gen = g.get("gender")
        if gen not in DE_ARTICLE:
            e.append("de noun: grammar.gender must be m, f or n")
        elif g.get("article") != DE_ARTICLE[gen]:
            e.append(f"de noun: article should be '{DE_ARTICLE[gen]}' for gender {gen}")
        cases = g.get("cases") or {}
        for k in CASES:
            if k not in cases or not isinstance(cases[k], dict) or "sg" not in cases[k] or "pl" not in cases[k]:
                e.append(f"de noun: grammar.cases.{k} needs sg and pl (null if none)")
        if gen in DE_ARTICLE and cases.get("nom", {}).get("sg") and not str(cases["nom"]["sg"]).startswith(DE_ARTICLE[gen] + " "):
            e.append("de noun: cases.nom.sg should start with its article")
        if gen in DE_ARTICLE:
            # the case tables must agree with the gender, the plural and the genitive (catches AI slips)
            for k in CASES:
                row = cases.get(k) or {}
                sg, pl = row.get("sg"), row.get("pl")
                if sg and not str(sg).startswith(DE_CASE_ART[gen][k] + " "):
                    e.append(f"de noun: cases.{k}.sg should start with '{DE_CASE_ART[gen][k]}' for gender {gen}")
                if pl and not str(pl).startswith(DE_CASE_ART["pl"][k] + " "):
                    e.append(f"de noun: cases.{k}.pl should start with '{DE_CASE_ART['pl'][k]}'")
            bare = lambda x: str(x).split(" ", 1)[-1] if x else ""
            plural, nom_pl = g.get("plural"), (cases.get("nom") or {}).get("pl")
            if bare((cases.get("nom") or {}).get("sg")) not in ("", lemma):
                e.append("de noun: cases.nom.sg does not match the lemma")
            if plural and nom_pl and bare(nom_pl) != plural:
                e.append("de noun: cases.nom.pl does not match grammar.plural")
            if plural and (cases.get("dat") or {}).get("pl"):
                want = plural if plural.endswith(("n", "s")) else plural + "n"
                if bare(cases["dat"]["pl"]) != want:
                    w.append(f"de noun: dative plural is usually '{want}'")
            gsg = g.get("genitive_sg")
            if gsg and gen in ("m", "n") and not g.get("n_declension") and gsg == lemma and not str(lemma).endswith(("us", "is", "os")):
                e.append(f"de noun: masculine/neuter genitive needs -s/-es (des {lemma}s), not '{gsg}'")
            if gsg and gen == "f" and gsg != lemma:
                w.append(f"de noun: feminine genitive is unchanged ('{lemma}'), not '{gsg}'")
            if g.get("genitive_sg") and bare((cases.get("gen") or {}).get("sg")) not in ("", g["genitive_sg"]):
                e.append("de noun: genitive_sg does not match cases.gen.sg")
    elif lang == "de" and pos == "verb":
        for k in ("present_3sg", "preterite_3sg", "participle", "auxiliary", "present"):
            if not g.get(k):
                e.append(f"de verb: grammar.{k} missing")
        if g.get("auxiliary") not in (None, "haben", "sein"):
            e.append("de verb: auxiliary must be haben or sein")
    elif lang == "de" and pos == "preposition":
        if g.get("case") not in ("acc", "dat", "gen", "two-way"):
            e.append("de preposition: grammar.case must be acc, dat, gen or two-way")
    elif lang == "fr" and pos == "noun":
        if g.get("gender") not in ("m", "f"):
            e.append("fr noun: grammar.gender must be m or f")
        if g.get("article") not in ("le", "la", "l'"):
            e.append("fr noun: grammar.article must be le, la or l'")
        vowel = str(lemma)[:1].lower() in "aeiouéèêàâîïôûœh"
        if g.get("article") == "l'" and not vowel:
            e.append("fr noun: l' is only used before a vowel or mute h")
        if g.get("article") in ("le", "la") and vowel and not g.get("h_aspire"):
            w.append("fr noun: before a vowel the article is l' (unless h aspiré)")
        if (g.get("article"), g.get("gender")) in (("le", "f"), ("la", "m")):
            e.append("fr noun: article does not match gender")
    elif lang == "fr" and pos == "verb":
        if g.get("auxiliary") not in ("avoir", "être"):
            e.append("fr verb: auxiliary must be avoir or être")
    elif lang == "en" and pos == "verb":
        for k in ("past", "past_participle"):
            if not g.get(k):
                e.append(f"en verb: grammar.{k} missing")

    # etymology
    et = c["etymology"] or {}
    if et.get("confidence") not in ("high", "medium", "low"):
        e.append("etymology.confidence must be high, medium or low")
    if et.get("confidence") == "low" and "check:etymology" not in c["flags"]:
        w.append("low-confidence etymology without a check:etymology flag")

    # bridges
    for b in c["bridges"] or []:
        if b.get("lang") not in others:
            e.append(f"bridge to '{b.get('lang')}' must be to {others}")
        if b.get("type") not in BRIDGE_TYPES:
            e.append(f"bridge type '{b.get('type')}' not allowed")
        if b.get("type") in ("false_friend", "literal", "shared_root") and not b.get("note"):
            e.append(f"{b.get('type')} bridge '{b.get('word')}' needs a note")

    # mnemonics
    m = c["mnemonics"] or []
    if sorted(x.get("audience") for x in m) != ["adult", "kid"]:
        e.append("mnemonics needs exactly one kid and one adult tip")
    for x in m:
        if x.get("type") not in MNEMONIC_TYPES:
            e.append(f"mnemonic type '{x.get('type')}' not allowed")

    # tests
    d = c["distractors"] or {}
    for k in ("meanings", "words"):
        if len(d.get(k) or []) != 3:
            e.append(f"distractors.{k} needs exactly 3")
    right = {WW_norm(s.get("kid_def", "")) for s in senses} | {WW_norm(s.get("adult_def", "")) for s in senses}
    seen_m = set()
    for m_ in d.get("meanings") or []:
        k_ = WW_norm(m_)
        if k_ in right:
            e.append("a wrong answer (distractors.meanings) repeats the correct definition")
        if k_ in seen_m:
            e.append("distractors.meanings has the same wrong answer twice")
        seen_m.add(k_)
    syn = {str(s.get("word", "")).lower() for s in c["synonyms"] or []}
    for x in d.get("words") or []:
        if str(x).lower() in syn or str(x).lower() == lem:
            e.append(f"distractor '{x}' is the word or a synonym")
    cl = c["cloze"] or []
    if len(cl) == 0 and "no_cloze" in (c.get("flags") or []):
        w.append("no cloze sentences (the fill-the-gap question is skipped for this word)")
    elif len(cl) != 2:
        e.append("cloze needs exactly 2")
    ex_plain = {re.sub(r"\s+", " ", TARGET.sub(r"\1", str(x.get("text", "")))).strip().lower()
                for s in senses for x in (s.get("examples") or [])}
    for x in cl:
        filled = re.sub(r"\s+", " ", str(x.get("sentence", "")).replace("___", str(x.get("answer", "")))).strip().lower()
        if filled in ex_plain:
            e.append(f"cloze sentence copies an example sentence ('{str(x.get('sentence'))[:40]}…'): write a NEW sentence")
        if str(x.get("sentence", "")).count("___") != 1 or not x.get("answer"):
            e.append("cloze sentence needs exactly one ___ gap and an answer")

    r = c.get("review")
    if r is not None and r.get("verdict") not in ("ok", "fixed", "reject"):
        e.append("review.verdict must be ok, fixed or reject")
    return e, w



def _mask(text, lemma, lang=None, names=True):
    t = re.sub(r"\[\[.*?\]\]", "_", str(text or ""))
    if names and lang != "de":                                                 # German capitalises every noun, so only mask names elsewhere
        t = re.sub(r"\b[A-Z][a-z\u00e0-\u00ff]+\b", "N", t)
    if lemma:
        t = re.sub(re.escape(str(lemma)), "_", t, flags=re.I)
    return re.sub(r"\s+", " ", t.replace("___", "_").lower()).strip()


def template_check(cards):
    """File-level check for machine-templated content: the same sentence pattern copied over many cards.
    Returns {card id: [error messages]}. A pattern is suspicious when it appears in at least max(5, 5%) of the cards."""
    n = len(cards)
    limit = max(5, int(0.05 * n))
    groups = {}
    for _, c in cards:
        lemma = c.get("lemma")
        sense = (c.get("senses") or [{}])[0] if isinstance(c.get("senses"), list) and c.get("senses") else {}
        et = c.get("etymology") if isinstance(c.get("etymology"), dict) else {}
        items = [("example", e.get("text")) for e in (sense.get("examples") or []) if isinstance(e, dict)]
        items += [("cloze", z.get("sentence")) for z in (c.get("cloze") or []) if isinstance(z, dict)]
        if et.get("confidence") != "low":              # an honest "origin unclear" note is allowed to repeat
            items += [("etymology", et.get("kid")), ("etymology", et.get("adult"))]
        items += [("mnemonic", m.get("text")) for m in (c.get("mnemonics") or []) if isinstance(m, dict)]
        items += [("watch_out", w) for w in (c.get("watch_out") or []) if isinstance(w, str)]
        seen_here = set()
        for kind, text in items:
            if not text:
                continue
            key = (kind, _mask(text, lemma, c.get("lang"), names=kind in ("example", "cloze")))
            if key in seen_here or len(key[1]) < 6:
                continue
            seen_here.add(key)
            groups.setdefault(key, []).append(c.get("id"))
    out = {}
    for (kind, pat), ids in groups.items():
        if len(ids) >= limit:
            for cid in ids:
                out.setdefault(cid, []).append(("warn" if kind in ("mnemonic", "watch_out", "etymology") else "error", f"template: the same {kind} pattern ('{pat[:50]}') appears in {len(ids)} cards; write each one individually and specific to the word"))
    same = [c.get("id") for _, c in cards if isinstance(c.get("senses"), list) and c.get("senses") and
            str(c["senses"][0].get("kid_def", "")).strip() == str(c["senses"][0].get("adult_def", "")).strip()]
    if len(same) >= max(10, int(0.1 * n)):
        for cid in same:
            out.setdefault(cid, []).append(("error", "kid_def and adult_def are identical; the adult version must add detail"))
    return out


def read_cards(path):
    cards, errors = [], []
    for n, line in enumerate(Path(path).read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("```"):
            continue
        try:
            cards.append((n, json.loads(line)))
        except json.JSONDecodeError as ex:
            errors.append((n, f"not valid JSON ({ex.msg} at column {ex.colno})"))
    return cards, errors


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="+")
    ap.add_argument("--merge", metavar="DIR", help="merge valid cards into DIR/<lang>.jsonl")
    ap.add_argument("--fix-prompt", action="store_true", help="print a message to paste back to the model")
    ap.add_argument("--strict", action="store_true", help="treat warnings as errors")
    ap.add_argument("--spelling", choices=["de", "ch"], default="de", help="German spelling: de = ß (Germany/Austria), ch = Swiss ss")
    a = ap.parse_args()
    global SPELLING
    SPELLING = a.spelling

    good, total, bad_lines = [], 0, []
    for f in a.files:
        cards, parse_errors = read_cards(f)
        for n, msg in parse_errors:
            print(f"{f}:{n}: ERROR {msg}")
            bad_lines.append(f"line {n}: {msg}")
        seen = set()
        tmpl = template_check(cards)
        for n, c in cards:
            total += 1
            cid = c.get("id", f"line {n}")
            errs, warns = check_card(c, seen)
            errs = errs + [m for sev, m in tmpl.get(c.get("id"), []) if sev == "error"]
            warns = warns + [m for sev, m in tmpl.get(c.get("id"), []) if sev == "warn"]
            if a.strict:
                errs, warns = errs + warns, []
            for x in errs:
                print(f"{f}:{n}: ERROR {cid}: {x}")
            for x in warns:
                print(f"{f}:{n}: warn  {cid}: {x}")
            rejected = (c.get("review") or {}).get("verdict") == "reject"
            if rejected:
                print(f"{f}:{n}: note  {cid}: rejected by reviewer: {c['review'].get('issues')}")
            if errs:
                bad_lines.append(f"{cid}: " + "; ".join(errs))
            elif not rejected:
                c.setdefault("source", Path(f).name)
                c.setdefault("schema", SCHEMA)
                good.append(c)
    print(f"\n{len(good)} of {total} cards valid" + (f", {len(bad_lines)} with errors" if bad_lines else ""))

    if a.fix_prompt and bad_lines:
        print("\n--- paste this back into the chat ---")
        print("Fix these cards and resend only them, same jsonl format:")
        print("\n".join(bad_lines))

    if a.merge and good:
        out = Path(a.merge)
        out.mkdir(parents=True, exist_ok=True)
        by_lang = {}
        for c in good:
            by_lang.setdefault(c["lang"], []).append(c)
        for lang, cs in by_lang.items():
            p = out / f"{lang}.jsonl"
            existing = {}
            if p.exists():
                for line in p.read_text(encoding="utf-8").splitlines():
                    if line.strip():
                        x = json.loads(line)
                        existing[x["id"]] = x
            for c in cs:
                existing[c["id"]] = c
            p.write_text("".join(json.dumps(existing[k], ensure_ascii=False) + "\n"
                                 for k in sorted(existing)), encoding="utf-8")
            print(f"merged {len(cs)} cards into {p} ({len(existing)} total)")
    sys.exit(1 if bad_lines else 0)


if __name__ == "__main__":
    main()
