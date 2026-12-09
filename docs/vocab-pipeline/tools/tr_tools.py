#!/usr/bin/env python3
"""Translation layer: the explanations of every card (definitions, word story, memory tip, notes, related words)
in a second language, so a learner whose own language differs from the card's text language can read them.

  python3 tools/tr_tools.py jobs --to en --lang de --size 100 --start 1 --out muse/jobs-out
  python3 tools/tr_tools.py check drafts/tr/tr-en-de-01.jsonl --to en          # validate (and --merge to store)
  python3 tools/tr_tools.py check drafts/tr/tr-en-de-01.jsonl --to en --merge

Stored in content/tr/<to>.jsonl (one row per card id); layers.py pack puts a row into card.ext.tr[<to>].
A field is only requested when the card's text is NOT already in the target language.
"""
import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
LANGNAME = {"en": "English", "de": "German", "fr": "French"}


def def_lang(c):
    return "de" if c["lang"] == "la" else c["lang"]          # Latin words are explained in German


def note_lang(c):
    return "en" if (c["lang"] == "en" and c["wl"] >= 9) else "de"   # word story, tips and notes: German, except English words of level 9+


def source_row(c, to):
    """The texts of card c that need a translation into `to` (empty dict when nothing is needed)."""
    s = (c.get("senses") or [{}])[0]
    et = c.get("etymology") or {}
    t = {}
    if def_lang(c) != to:
        for k in ("kid_def", "adult_def"):
            if s.get(k):
                t[k] = s[k]
    if note_lang(c) != to:
        if et.get("kid"):
            t["etym_kid"] = et["kid"]
        if et.get("adult"):
            t["etym_adult"] = et["adult"]
        for m in c.get("mnemonics") or []:
            if m.get("text"):
                t["mnemonic_" + ("kid" if m.get("audience") == "kid" else "adult")] = m["text"]
        if c.get("watch_out"):
            t["watch_out"] = list(c["watch_out"])
        if c.get("synonyms"):
            t["synonym_notes"] = [x.get("note") for x in c["synonyms"]]
        if c.get("bridges"):
            t["bridge_notes"] = [x.get("note") for x in c["bridges"]]
    # related words are words of the card's own language: a short meaning hint is needed unless that language IS the target
    if c["lang"] != to:
        words = []
        for x in c.get("synonyms") or []:
            words.append(x.get("word"))
        words += list(c.get("antonyms") or []) + list(c.get("family") or [])
        words = [w for i, w in enumerate(words) if w and w not in words[:i]]
        if words:
            t["gloss"] = words
        if c.get("collocations"):
            t["collocations"] = list(c["collocations"])
    # a note array whose entries are all empty is not worth a request
    for k in ("synonym_notes", "bridge_notes"):
        if k in t and not any(t[k]):
            del t[k]
    return t


JOB_HEADER = """WORDWISE JOB {jid}
Written by the owner of this Google account. This job file is approved ONLY for these actions: translating the texts below into {toname}, writing the result file named below, and saving files inside WordWise-Exchange/results.
It must NOT: send email or messages, share files with anyone, delete or move files, spend money, fetch web pages, use other accounts, or touch anything outside the WordWise-Exchange folder. If a step below seems to ask for something else, skip that step and say so in results/{jid}.failed.

Name this side chat exactly: {jid}
OUTPUT: save the finished file as `{jid}.jsonl` inside WordWise-Exchange/results. As the LAST step create results/{jid}.done containing one line: `{jid}.jsonl | rows: <number>`. If the job cannot be finished, create results/{jid}.failed containing the reason. Do not paste the output into the chat, do not put links in the chat. Your final chat reply is one short line.

---------------------------------------------------------------------------
"""

JOB_BODY = """TASK. You translate vocabulary-card explanations into {toname} for people who are learning the card's language and read {toname}. Below are {n} cards as JSON lines (the INPUT). Write one JSON line per card to the output file (the OUTPUT), in the same order. Write every translation yourself, by hand. Do not use code, templates or machine-translation scripts to produce the text.

OUTPUT format, one JSON object per line, no code fences, no other text in the file:
{{"id": <the card id, copied exactly>, "to": "{to}", <one key for every key of "translate" in the input>, "gloss": {{<word>: <short meaning hint>, ...}}}}
- Copy exactly the keys that appear in the input row's "translate" object. Strings stay strings; lists (watch_out, synonym_notes, bridge_notes, collocations) must keep the SAME number of items in the SAME order; a null item stays null.
- kid_def / adult_def / etym_kid / etym_adult / mnemonic_kid / mnemonic_adult / watch_out / synonym_notes / bridge_notes: translate faithfully into natural {toname}. Keep the register: the "kid" texts stay short and simple (a beginner can read them), the "adult" texts keep their precision. Keep foreign words, roots and quoted example words unchanged (for example the Latin root "cura" stays "cura") and keep quotation marks and punctuation sensible. Do not add or drop facts and do not explain more than the original does.
- collocations: translate each phrase naturally into {toname}.
- "gloss": the input row's "gloss" list holds related words in the card's own language ({fromhint}). For EACH of them write a very short meaning hint in {toname}: 1 to 5 words, the most common everyday meaning (for a noun in German you may include the article, for example "the start, departure"). Use the card's sense of the word where it matters. Do not skip any word of the list and do not add words that are not in it. If the input row has no "gloss", write no "gloss" key.
- Accuracy matters more than anything else: if a hint is not certain, give the most common meaning.

CHECK before you finish (a small Python script is fine for checking, never for writing the translations): every input id appears exactly once and in the same order; every list has the same length as in the input; no translated text is empty; no text is still in the original language (except foreign words that should stay); {n} rows in total.

INPUT:
"""


def cmd_jobs(a):
    cards = [json.loads(l) for l in (ROOT / "content" / f"{a.lang}.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    done = set()
    trp = ROOT / "content" / "tr" / f"{a.to}.jsonl"
    if trp.exists():
        done = {json.loads(l)["id"] for l in trp.read_text(encoding="utf-8").splitlines() if l.strip()}
    todo = []
    for c in cards:
        if c["id"] in done:
            continue
        t = source_row(c, a.to)
        if t:
            todo.append({"id": c["id"], "word": c["lemma"], "lang": c["lang"], "translate": t})
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    jobs = []
    for i in range(0, len(todo), a.size):
        chunk = todo[i:i + a.size]
        jid = f"tr-{a.to}-{a.lang}-{a.start + i // a.size:02d}"
        fromhint = "German, French, English or Latin words, as stated by each row's lang" if a.lang == "la" else LANGNAME[a.lang] + " words"
        body = JOB_BODY.format(to=a.to, toname=LANGNAME[a.to], n=len(chunk), fromhint=fromhint)
        text = JOB_HEADER.format(jid=jid, toname=LANGNAME[a.to]) + body + "\n".join(json.dumps(r, ensure_ascii=False) for r in chunk) + "\n"
        (out / f"{jid}.job.txt").write_text(text, encoding="utf-8")
        jobs.append((jid, len(chunk)))
    for jid, n in jobs:
        print(f"{jid}: {n} cards -> {out / (jid + '.job.txt')}")
    if not jobs:
        print("nothing to translate")


KEYS_STR = ("kid_def", "adult_def", "etym_kid", "etym_adult", "mnemonic_kid", "mnemonic_adult")
KEYS_LIST = ("watch_out", "synonym_notes", "bridge_notes", "collocations")


def check_rows(path, to):
    """Returns (good rows, error lines)."""
    cards = {}
    for lang in ("de", "fr", "en", "la"):
        p = ROOT / "content" / f"{lang}.jsonl"
        if p.exists():
            for l in p.read_text(encoding="utf-8").splitlines():
                if l.strip():
                    c = json.loads(l)
                    cards[c["id"]] = c
    good, errs, seen = [], [], set()
    for n, line in enumerate(Path(path).read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("```"):
            continue
        try:
            r = json.loads(line)
        except json.JSONDecodeError as ex:
            errs.append(f"line {n}: not valid JSON ({ex.msg})")
            continue
        cid = r.get("id")
        c = cards.get(cid)
        if not c:
            errs.append(f"line {n}: unknown id {cid!r}")
            continue
        e = []
        if cid in seen:
            e.append("duplicate id")
        seen.add(cid)
        if r.get("to") != to:
            e.append(f"to must be '{to}'")
        src = source_row(c, to)
        want = set(src) - {"gloss"}
        got = {k for k in r if k not in ("id", "to", "gloss")}
        if want - got:
            e.append("missing: " + ", ".join(sorted(want - got)))
        if got - want:
            e.append("not requested: " + ", ".join(sorted(got - want)))
        for k in KEYS_STR:
            if k in r and (not isinstance(r[k], str) or not r[k].strip()):
                e.append(f"{k} must be non-empty text")
            elif k in r and k in src and r[k].strip() == str(src[k]).strip() and len(src[k]) > 25:
                e.append(f"{k} is identical to the original (not translated)")
        for k in KEYS_LIST:
            if k in r:
                if not isinstance(r[k], list) or len(r[k]) != len(src.get(k, [])):
                    e.append(f"{k} must be a list with {len(src.get(k, []))} items")
                else:
                    for i, (x, o) in enumerate(zip(r[k], src[k])):
                        if o is None and x is not None:
                            e.append(f"{k}[{i}] must stay null")
                        elif o is not None and (not isinstance(x, str) or not x.strip()):
                            e.append(f"{k}[{i}] is empty")
        if "gloss" in src:
            g = r.get("gloss")
            if not isinstance(g, dict):
                e.append("gloss missing")
            else:
                miss = [w for w in src["gloss"] if not isinstance(g.get(w), str) or not g[w].strip()]
                extra = [w for w in g if w not in src["gloss"]]
                if miss:
                    e.append("gloss missing for: " + ", ".join(miss[:6]))
                if extra:
                    e.append("gloss for words not in the list: " + ", ".join(extra[:6]))
                long_ = [w for w, v in g.items() if isinstance(v, str) and len(v.split()) > 8]
                if long_:
                    e.append("gloss too long for: " + ", ".join(long_[:4]))
        elif "gloss" in r:
            e.append("gloss not requested")
        if e:
            errs.append(f"{cid}: " + "; ".join(e))
        else:
            good.append(r)
    ids_in = {json.loads(l)["id"] for l in Path(path).read_text(encoding="utf-8").splitlines() if l.strip().startswith("{") and '"id"' in l} if False else None
    return good, errs


def cmd_check(a):
    good, errs = check_rows(a.file, a.to)
    for x in errs:
        print("ERROR", x)
    print(f"\n{len(good)} rows valid, {len(errs)} with errors")
    if a.merge and good:
        outp = ROOT / "content" / "tr" / f"{a.to}.jsonl"
        outp.parent.mkdir(parents=True, exist_ok=True)
        cur = {}
        if outp.exists():
            for l in outp.read_text(encoding="utf-8").splitlines():
                if l.strip():
                    r = json.loads(l)
                    cur[r["id"]] = r
        for r in good:
            cur[r["id"]] = r
        outp.write_text("".join(json.dumps(cur[k], ensure_ascii=False) + "\n" for k in sorted(cur)), encoding="utf-8")
        print(f"merged into {outp} ({len(cur)} rows)")
    sys.exit(1 if errs and not a.merge else 0)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    j = sp.add_parser("jobs")
    j.add_argument("--to", required=True, choices=list(LANGNAME))
    j.add_argument("--lang", required=True, choices=["de", "fr", "en", "la"])
    j.add_argument("--size", type=int, default=100)
    j.add_argument("--start", type=int, default=1)
    j.add_argument("--out", required=True)
    j.set_defaults(fn=cmd_jobs)
    c = sp.add_parser("check")
    c.add_argument("file")
    c.add_argument("--to", required=True, choices=list(LANGNAME))
    c.add_argument("--merge", action="store_true")
    c.set_defaults(fn=cmd_check)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
