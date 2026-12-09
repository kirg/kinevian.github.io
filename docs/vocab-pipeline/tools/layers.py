#!/usr/bin/env python3
"""Layers: add new kinds of metadata to cards you already have, without regenerating them.

A layer is a small spec file (layers/<name>.layer.json) that says which fields to add. This tool
  1. prompt  writes ready-to-paste messages for an AI chat (Muse, ChatGPT, Gemini, Claude...)
  2. check   validates the pasted replies against the spec and stores them
  3. pack    merges cards + all layers into the files the app loads

  python3 tools/layers.py prompt layers/story.layer.json --cards content/de.jsonl --out batches/story --size 15
  python3 tools/layers.py check  layers/story.layer.json drafts/story/de-story-001.muse.jsonl \\
          --cards content/de.jsonl --merge layer-data --by muse
  python3 tools/layers.py pack   --cards content --layers layer-data --out pack

Layer spec format and the rules for readers and writers: see FORMAT.md. Standard library only.
"""
import argparse
import collections
import gzip
import json
import re
import sys
from datetime import date
from pathlib import Path

LANGS = ["en", "de", "fr"]
WORD_RE = re.compile(r"[\w'’-]+", re.UNICODE)
MARK = re.compile(r"\[\[([^\[\]]+)\]\]")
NAME_RE = re.compile(r"^[a-z][a-z0-9_]{1,30}$")
STRIP_FROM_PACK = ("_errors", "_facts", "review", "source")

PREFACE = ("This is a plain text-writing task. Do not use tools, apps, web search or memory, do not ask me "
           "questions, and add no commentary before or after the answer.\n\n")
COMMON_RULES = """General rules
- Accuracy matters more than creativity. If you are not sure of a fact, use null (when the field allows it) or skip the word (see OUTPUT).
- Text for children (age 7+): short simple sentences, only words easier than the target word, no violence, scary or sad scenes, romance, brands, famous characters, religion or politics. Varied neutral first names (Mia, Leo, Amara, Jonas, Inès, Ravi, Yuki, Sam).
- German: current spelling, nouns capitalised, "du" for children. French: correct accents, "tu" for children, space before ? ! : ;. English: US spelling.
- Write in the language named in the field description; the card's own language is the "lang" of each input word.
- Mark the target word (any inflected form) with [[ ]] only where a field asks for it."""


# ---------- reading ----------
def read_rows(path):
    """Lines of JSON; code fences and blank lines are ignored. Returns (rows, errors)."""
    rows, errs = [], []
    for n, line in enumerate(Path(path).read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("```"):
            continue
        try:
            rows.append((n, json.loads(line)))
        except json.JSONDecodeError as ex:
            errs.append((n, f"not valid JSON ({ex.msg} at column {ex.colno})"))
    return rows, errs


def read_strict(path):
    return [json.loads(l) for l in Path(path).read_text(encoding="utf-8").splitlines() if l.strip()]


def write_jsonl(path, rows):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")


def load_spec(path):
    spec = json.loads(Path(path).read_text(encoding="utf-8"))
    problems = []
    if not NAME_RE.match(str(spec.get("layer", ""))):
        problems.append("layer: lower-case name with letters, digits, _ (2-31 chars)")
    if not isinstance(spec.get("version"), int):
        problems.append("version: integer required")
    if not isinstance(spec.get("fields"), dict) or not spec["fields"]:
        problems.append("fields: object with at least one field required")
    if problems:
        sys.exit(f"{path}: invalid layer spec: " + "; ".join(problems))
    return spec


def applies(spec, card):
    a = spec.get("applies_to") or {}
    wl = card.get("wl", 0)
    if "min_wl" in a and wl < a["min_wl"]:
        return False
    if "max_wl" in a and wl > a["max_wl"]:
        return False
    if a.get("pos") and card.get("pos") not in a["pos"]:
        return False
    if a.get("lang") and card.get("lang") not in a["lang"]:
        return False
    return True


# ---------- field checking ----------
def n_words(s):
    return len(WORD_RE.findall(MARK.sub(r"\1", s)))


def check_value(name, f, v, lang):
    t = f.get("type", "string")
    if v is None:
        return [] if f.get("nullable") else [f"{name}: null is not allowed"]
    errs = []
    if t == "string":
        if not isinstance(v, str) or not v.strip():
            return [f"{name}: must be a non-empty string"]
        if f.get("enum") and v not in f["enum"]:
            errs.append(f"{name}: '{v}' is not one of {f['enum']}")
        if f.get("max_words") and n_words(v) > f["max_words"]:
            errs.append(f"{name}: {n_words(v)} words (max {f['max_words']})")
        marks = len(MARK.findall(v))
        if f.get("marked") == "one" and marks != 1:
            errs.append(f"{name}: mark the target word with [[ ]] exactly once")
        if f.get("marked") == "some" and marks < 1:
            errs.append(f"{name}: mark the target word with [[ ]] at least once")
    elif t in ("integer", "number"):
        ok = isinstance(v, int) if t == "integer" else isinstance(v, (int, float))
        if not ok or isinstance(v, bool):
            return [f"{name}: must be a{'n integer' if t == 'integer' else ' number'}"]
        if "min" in f and v < f["min"]:
            errs.append(f"{name}: below {f['min']}")
        if "max" in f and v > f["max"]:
            errs.append(f"{name}: above {f['max']}")
    elif t == "boolean":
        if not isinstance(v, bool):
            errs.append(f"{name}: must be true or false")
    elif t == "string[]":
        if not isinstance(v, list) or not all(isinstance(x, str) and x.strip() for x in v):
            return [f"{name}: must be a list of non-empty strings"]
        if "min_items" in f and len(v) < f["min_items"]:
            errs.append(f"{name}: needs at least {f['min_items']} items")
        if "max_items" in f and len(v) > f["max_items"]:
            errs.append(f"{name}: at most {f['max_items']} items")
        for x in v:
            if f.get("item_max_words") and n_words(x) > f["item_max_words"]:
                errs.append(f"{name}: item '{x[:30]}…' longer than {f['item_max_words']} words")
            if f.get("enum") and x not in f["enum"]:
                errs.append(f"{name}: '{x}' is not one of {f['enum']}")
    elif t == "object":
        if not isinstance(v, dict):
            errs.append(f"{name}: must be an object")
    elif t == "object[]":
        if not isinstance(v, list) or not all(isinstance(x, dict) for x in v):
            errs.append(f"{name}: must be a list of objects")
        elif "max_items" in f and len(v) > f["max_items"]:
            errs.append(f"{name}: at most {f['max_items']} items")
    elif t == "translations":
        if not isinstance(v, dict):
            return [f"{name}: must be an object with keys {LANGS}"]
        for k in v:
            if k not in LANGS:
                errs.append(f"{name}: unknown language key '{k}'")
        for o in LANGS:
            if o == lang:
                if v.get(o):
                    errs.append(f"{name}: leave '{o}' out or null (it is the card's own language)")
            elif not isinstance(v.get(o), str) or not v[o].strip():
                errs.append(f"{name}: missing translation '{o}'")
    else:
        errs.append(f"{name}: spec has unknown type '{t}'")
    return errs


# ---------- prompt ----------
def field_line(name, f):
    bits = [f.get("type", "string")]
    bits.append("required" if f.get("required", True) else "optional")
    if f.get("nullable"):
        bits.append("null allowed")
    if f.get("enum"):
        bits.append("one of: " + ", ".join(f["enum"]))
    if f.get("max_words"):
        bits.append(f"max {f['max_words']} words" + (" each" if f.get("type") == "string[]" else ""))
    if f.get("item_max_words"):
        bits.append(f"each item max {f['item_max_words']} words")
    if "min_items" in f or "max_items" in f:
        bits.append(f"{f.get('min_items', 0)}-{f.get('max_items', '∞')} items")
    if "min" in f or "max" in f:
        bits.append(f"{f.get('min', '-∞')} to {f.get('max', '∞')}")
    if f.get("marked") == "one":
        bits.append("target word marked [[ ]] exactly once")
    elif f.get("marked") == "some":
        bits.append("target word marked [[ ]] at least once")
    if f.get("type") == "translations":
        bits.append('keys "en","de","fr"; leave the card\'s own language out')
    return f"- {name} ({', '.join(bits)}): {f.get('description', '')}"


def card_context(c):
    s = (c.get("senses") or [{}])[0]
    ctx = {"id": c["id"], "lang": c["lang"], "lemma": c["lemma"], "pos": c["pos"], "wl": c["wl"]}
    art = (c.get("grammar") or {}).get("article")
    if art:
        ctx["article"] = art
    if c.get("themes"):
        ctx["themes"] = c["themes"]
    ctx["meaning"] = s.get("kid_def") or s.get("adult_def")
    if s.get("translations"):
        ctx["translations"] = s["translations"]
    return ctx


def cmd_prompt(a):
    spec = load_spec(a.spec)
    cards = []
    for p in a.cards:
        cards += [c for c in read_strict(p) if "needs-fix" not in (c.get("flags") or [])]
    done = set()
    if a.skip_done:
        for p in Path(a.skip_done).glob(f"{spec['layer']}/*.jsonl"):
            done |= {r["id"] for r in read_strict(p) if isinstance(r.get("data"), dict)}
    todo = [c for c in cards if applies(spec, c) and c["id"] not in done]
    if not todo:
        print("nothing to do: every matching card already has this layer")
        return
    head = [
        f"You add one extra layer of metadata to existing WordWise vocabulary cards (an app teaching English, German and French to children from age 7 and to adults).",
        "",
        f"LAYER: {spec['layer']} (version {spec['version']})",
        f"PURPOSE: {spec.get('description', '')}",
    ]
    if spec.get("instructions"):
        head += ["", "Layer rules", spec["instructions"]]
    head += ["", COMMON_RULES, "", "FIELDS: each answer has a \"data\" object with exactly these keys, no others:"]
    head += [field_line(n, f) for n, f in spec["fields"].items()]
    head += ["", "OUTPUT: reply with ONLY one ```jsonl code block, one single-line JSON object per input word, in the same order:",
             '{"id": "<the id from the input>", "data": { ...the fields above... }}',
             'If you cannot do a word reliably, output {"id": "<id>", "data": null, "skip": "short reason"} instead.',
             "Valid JSON only: straight double quotes, escape inner quotes, no comments, no trailing commas."]
    header = "\n".join(head)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    by_lang = {}
    for c in todo:
        by_lang.setdefault(c["lang"], []).append(c)
    total = 0
    for lang, cs in sorted(by_lang.items()):
        for i in range(0, len(cs), a.size):
            n = i // a.size + 1
            grp = cs[i:i + a.size]
            body = (PREFACE if not a.no_preface else "") + header + f"\n\nBATCH {lang}-{spec['layer']}-{n:03d}\nINPUT WORDS (one JSON object per line):\n"
            body += "\n".join(json.dumps(card_context(c), ensure_ascii=False) for c in grp) + "\n"
            (out / f"{lang}-{spec['layer']}-{n:03d}.txt").write_text(body, encoding="utf-8")
            total += 1
        print(f"{lang}: {len(cs)} cards -> {-(-len(cs) // a.size)} messages")
    print(f"wrote {total} messages to {out}/. Paste each into the chat; save the reply as "
          f"drafts/{spec['layer']}/<same name>.<tool>.jsonl, then run: layers.py check {a.spec} <file> --cards <cards> --merge layer-data")


# ---------- check ----------
def cmd_check(a):
    spec = load_spec(a.spec)
    cards = {}
    for p in a.cards or []:
        for c in read_strict(p):
            cards[c["id"]] = c
    rows, perrs = read_rows(a.input)
    bad, good, skipped, seen = [], [], [], set()
    for n, msg in perrs:
        print(f"{a.input}:{n}: ERROR {msg}")
        bad.append(f"line {n}: {msg}")
    for n, row in rows:
        cid = row.get("id")
        errs, warns = [], []
        if not isinstance(cid, str) or ":" not in cid:
            print(f"{a.input}:{n}: ERROR row needs an id like de:apfel:noun")
            bad.append(f"line {n}: missing id")
            continue
        lang = cid.split(":")[0]
        if cid in seen:
            errs.append("duplicate id in this file")
        seen.add(cid)
        if cards:
            if cid not in cards:
                errs.append("id is not in the cards file")
            elif not applies(spec, cards[cid]):
                warns.append("card is outside this layer's applies_to")
        data = row.get("data")
        if data is None and row.get("skip"):
            skipped.append(cid)
            print(f"{a.input}:{n}: note  {cid}: skipped by the AI: {row['skip']}")
            continue
        if not isinstance(data, dict):
            errs.append("data must be an object")
        else:
            for name, f in spec["fields"].items():
                if name not in data:
                    if f.get("required", True):
                        errs.append(f"{name}: missing")
                    continue
                errs += check_value(name, f, data[name], lang)
            for k in data:
                if k not in spec["fields"] and not k.startswith("x_"):
                    warns.append(f"unknown field '{k}' (not in the spec; it will be kept)")
        for x in errs:
            print(f"{a.input}:{n}: ERROR {cid}: {x}")
        for x in warns:
            print(f"{a.input}:{n}: warn  {cid}: {x}")
        if errs:
            bad.append(f"{cid}: " + "; ".join(errs))
        else:
            good.append({"id": cid, "layer": spec["layer"], "v": spec["version"], "data": data,
                         "meta": {"by": a.by, "at": str(date.today()), "src": Path(a.input).name}})
    print(f"\n{len(good)} of {len(rows)} rows valid" + (f", {len(bad)} with errors" if bad else "")
          + (f", {len(skipped)} skipped by the AI" if skipped else ""))
    if bad and a.fix_prompt:
        print("\n--- paste this back into the chat ---")
        print(f"Fix these rows for layer '{spec['layer']}' and resend only them, same jsonl format:")
        print("\n".join(bad))
    if a.merge and good:
        by_lang = {}
        for r in good:
            by_lang.setdefault(r["id"].split(":")[0], []).append(r)
        for lang, rs in by_lang.items():
            p = Path(a.merge) / spec["layer"] / f"{lang}.jsonl"
            existing = {r["id"]: r for r in read_strict(p)} if p.exists() else {}
            for r in rs:
                existing[r["id"]] = r
            write_jsonl(p, [existing[k] for k in sorted(existing)])
            print(f"merged {len(rs)} rows into {p} ({len(existing)} total)")
    sys.exit(1 if bad else 0)


# ---------- pack ----------
def cmd_pack(a):
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    manifest = {"schema": "wordwise.pack/1", "built": str(date.today()), "card_schema": "wordwise.card/1", "languages": {}}
    tr_rows = {}                                   # translation layer: content/tr/<to>.jsonl, rows keyed by card id
    for tp in sorted((Path(a.cards) / "tr").glob("*.jsonl")) if (Path(a.cards) / "tr").exists() else []:
        for line in tp.read_text(encoding="utf-8").splitlines():
            if line.strip():
                r = json.loads(line)
                tr_rows.setdefault(r["id"], {})[r.get("to") or tp.stem] = {k: v for k, v in r.items() if k not in ("id", "to")}
    for lang in LANGS + ["la"]:
        cp = Path(a.cards) / f"{lang}.jsonl"
        if not cp.exists():
            continue
        cards = read_strict(cp)
        layers = {}
        for lp in sorted(Path(a.layers).glob(f"*/{lang}.jsonl")) if Path(a.layers).exists() else []:
            layers[lp.parent.name] = {r["id"]: r for r in read_strict(lp)}
        packed, skipped = [], []
        layer_info = {}
        for c in cards:
            if "needs-fix" in (c.get("flags") or []) and not a.include_flagged:
                skipped.append(c["id"])
                continue
            for k in STRIP_FROM_PACK:
                c.pop(k, None)
            ext = dict(c.get("ext") or {})
            if c["id"] in tr_rows:
                ext["tr"] = tr_rows[c["id"]]
            for name, rows in layers.items():
                r = rows.get(c["id"])
                if r and isinstance(r.get("data"), dict):
                    ext[name] = r["data"]
                    info = layer_info.setdefault(name, {"v": r.get("v", 1), "count": 0})
                    info["v"] = max(info["v"], r.get("v", 1))
                    info["count"] += 1
            c["schema"] = "wordwise.card/1"
            c["ext"] = ext
            packed.append(c)
        raw = "".join(json.dumps(c, ensure_ascii=False, separators=(",", ":")) + "\n" for c in packed).encode("utf-8")
        (out / f"{lang}.jsonl").write_bytes(raw)
        manifest["languages"][lang] = {"cards": len(packed), "skipped_needs_fix": len(skipped), "bytes": len(raw),
                                       "bytes_gzip": len(gzip.compress(raw, 9)), "layers": layer_info,
                                       "levels": {str(k): v for k, v in sorted(collections.Counter(c["wl"] for c in packed).items())}}
        names = ", ".join("%s (%d)" % (k, v["count"]) for k, v in layer_info.items()) or "none"
        print(f"{lang}: {len(packed)} cards, {len(raw) / 1024:.0f} KB ({len(gzip.compress(raw, 9)) / 1024:.0f} KB gzip), "
              f"layers: {names}" + (f", {len(skipped)} left out (needs-fix)" if skipped else ""))
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out}/manifest.json")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("prompt")
    p.add_argument("spec"); p.add_argument("--cards", nargs="+", required=True); p.add_argument("--out", required=True)
    p.add_argument("--size", type=int, default=15); p.add_argument("--skip-done", metavar="LAYER_DATA_DIR")
    p.add_argument("--no-preface", action="store_true", help="omit the 'plain text task, no tools' line")
    p = sub.add_parser("check")
    p.add_argument("spec"); p.add_argument("input"); p.add_argument("--cards", nargs="+")
    p.add_argument("--merge", metavar="DIR"); p.add_argument("--by", default="unknown"); p.add_argument("--fix-prompt", action="store_true")
    p = sub.add_parser("pack")
    p.add_argument("--cards", default="content"); p.add_argument("--layers", default="layer-data")
    p.add_argument("--out", default="pack"); p.add_argument("--include-flagged", action="store_true")
    a = ap.parse_args()
    {"prompt": cmd_prompt, "check": cmd_check, "pack": cmd_pack}[a.cmd](a)


if __name__ == "__main__":
    main()
