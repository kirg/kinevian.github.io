#!/usr/bin/env python3
"""Turn word lists into ready-to-paste batch messages for an AI chat (Muse, ChatGPT, Gemini, Claude...).

  python3 tools/make_batches.py lists/de.csv --lang de --track native --size 10 --out batches/de
  python3 tools/make_batches.py lists/de.csv --lang de --size 10 --standalone     # each message also holds the full rules
  python3 tools/make_batches.py lists/de.csv --lang de --size 5 --limit 1         # one small test batch first
  python3 tools/make_batches.py lists/de.csv --lang de --content content          # skip words that already have cards

List format: CSV with a header row. Columns (only lemma and pos are required):
  lemma,pos,wl,cefr,theme,hint,keep
Words are cleaned (articles removed, duplicates dropped, keep=n skipped) and grouped by level, so each message
holds words of one level. Standard library only.
"""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
POS = {"noun", "verb", "adjective", "adverb", "preposition", "conjunction", "pronoun", "interjection", "phrase"}
POS_ALIASES = {"adj": "adjective", "adv": "adverb", "prep": "preposition", "conj": "conjunction", "pron": "pronoun",
               "intj": "interjection", "n": "noun", "v": "verb", "substantiv": "noun", "nom": "noun", "verbe": "verb",
               "adjectif": "adjective", "verbum": "verb", "adjektiv": "adjective"}
ARTICLES = ("der ", "die ", "das ", "le ", "la ", "les ", "l'", "l’", "the ", "a ", "an ", "un ", "une ", "ein ", "eine ")
NATIVE = {1: "grade 2, age 7-8", 2: "grade 3, age 8-9", 3: "grade 4, age 9-10", 4: "grade 5, age 10-11", 5: "grade 6, age 11-12",
          6: "grade 7, age 12-13", 7: "grade 8, age 13-14", 8: "grades 9-10, age 14-16", 9: "grades 11-12, age 16-18",
          10: "college", 11: "advanced adult", 12: "expert / literary"}
GRE = {9: "B2+: educated everyday vocabulary (advanced)", 10: "C1: GRE basics", 11: "GRE core vocabulary", 12: "GRE advanced: rare and literary words"}
LATIN = {1: "Latin year 1, first half", 2: "Latin year 1, second half", 3: "Latin year 2, first half", 4: "Latin year 2, second half",
         5: "Latin year 3, first half", 6: "Latin year 3, second half", 7: "Latin year 4, first half (author reading)", 8: "Latin year 4, second half (author reading)"}
LEARNER = {1: "Pre-A1", 2: "A1", 3: "A1+", 4: "A2", 5: "A2+", 6: "B1", 7: "B1+", 8: "B2", 9: "B2+", 10: "C1", 11: "C1+", 12: "C2"}
PREFACE = ("This is a plain text-writing task. Do not use tools, apps, web search or memory, do not ask me questions, "
           "and add no commentary before or after the answer.\n\n")


def VALIDATOR_BLOCK():
    code = (HERE / "validate.py").read_text(encoding="utf-8")
    return ("\n\n---\n\nFILE validate.py (save this exactly, character for character, as validate.py; it is the checker you run above):\n\n"
            + code.rstrip() + "\n\n--- END OF FILE validate.py ---\n")


AGENT_TASK = """TASK FOR YOU AS AN AGENT. Create a file named `{fname}` (UTF-8, one JSON object per line, no code fences, no other text in the file) with one vocabulary card for every one of the {n} words listed at the bottom, following the rules below exactly. Where the rules below say "reply with a code block", write that content to the file instead.

How to work:
- Write EVERY card yourself, by hand, as your own writing: never generate card text with code, loops, templates or sentence frames (the checker rejects a file where the same sentence pattern repeats across cards, and rewriting hundreds of cards costs us both time). Work in a loop: write about 10 cards at a time and append them to the file. Keep a second file `progress.txt` listing the lemmas you have finished, so you can resume if you are interrupted. Do not use the web and do not ask me questions; make sensible choices and keep going until all {n} words are done. If you split the words across several helpers or parallel jobs, give EVERY helper the complete rules below, and check the merged file with validate.py at the end (separate chunks tend to drift from the rules).
- When all cards are written: if you can run Python 3, run `python3 validate.py {fname}` (validate.py is included at the very end of this message under "FILE validate.py": save it exactly as validate.py in your workspace first if it is not there already). Fix every line marked ERROR by rewriting only those cards in the file, then run it again, until it reports no errors (warnings may stay). If you cannot run Python or validate.py is missing, skip this step.
- Your final chat reply must be short: how many cards were written, how many still have errors, and where the file(s) are. If you can save files to my Google Drive, also save a copy of `{fname}` there AND share that copy (view access) with the email address given on the LAST line of this message. Do NOT paste the cards into the chat. END your reply with one single line of exactly this form, so I can copy it back: `DONE {fname} | cards: <n> | errors: <n>`; do NOT put any link in your reply (links turn into previews I cannot copy): the file name is enough, I will find the shared copy on Drive.

"""


def core_prompt():
    """The rules text, taken from prompts/00-setup-card-writer.md (everything under the first ---)."""
    text = (HERE.parent / "prompts" / "00-setup-card-writer.md").read_text(encoding="utf-8")
    return text.partition("\n---\n")[2].strip()


def clean_lemma(w, lang, pos):
    w = w.strip()
    low = w.lower()
    for a in ARTICLES:
        if low.startswith(a) and len(w) > len(a):
            w = w[len(a):].strip()
            break
    if lang == "de" and pos == "noun" and w:
        w = w[0].upper() + w[1:]
    return w


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("list")
    ap.add_argument("--lang", required=True, choices=["en", "de", "fr", "la"])
    ap.add_argument("--track", default="native", choices=["native", "learner"],
                    help="native = the learner already speaks the language; learner = learning it as a foreign language")
    ap.add_argument("--size", type=int, default=10, help="words per message; 0 = the whole list (per level) in one message")
    ap.add_argument("--out", help="output folder (default batches/<lang>)")
    ap.add_argument("--combine", action="store_true", help="put several levels into one message (use --size for the words per message, e.g. 500); words are listed under level headings")
    ap.add_argument("--standalone", action="store_true", help="put the full rules at the top of every message")
    ap.add_argument("--share-with", default="<PUT THE EMAIL ADDRESS HERE>", help="agent mode: email address Muse should share the Drive copy with (not stored in the repo by default)")
    ap.add_argument("--agent", action="store_true", help="for an agent that can create files: it writes the cards to a file instead of replying in chat (implies --standalone)")
    ap.add_argument("--content", help="folder with merged cards; words already in it are skipped")
    ap.add_argument("--limit", type=int, help="only write this many messages (for a test run)")
    ap.add_argument("--wl", type=int, help="level for rows without a wl column")
    ap.add_argument("--base", default="de", choices=["en", "de", "fr"], help="learner track: the learner's own language (translations and notes are written in it)")
    ap.add_argument("--english", default="US", choices=["US", "UK"])
    ap.add_argument("--german", default="DE", choices=["DE", "CH"], help="German spelling: DE = ß (Germany/Austria), CH = Swiss ss")
    a = ap.parse_args()

    done = set()
    if a.content and (Path(a.content) / f"{a.lang}.jsonl").exists():
        for line in (Path(a.content) / f"{a.lang}.jsonl").read_text(encoding="utf-8").splitlines():
            if line.strip():
                done.add(json.loads(line)["id"])

    rows, seen, notes = [], set(), []
    # the list may be pasted straight from a chat reply, so ignore code fences and blank lines
    text = Path(a.list).read_text(encoding="utf-8-sig")
    lines = [l for l in text.splitlines() if l.strip() and not l.strip().startswith("```")]
    if True:
        rd = csv.DictReader(lines)
        rd.fieldnames = [h.strip().lower() for h in rd.fieldnames or []]
        if "lemma" not in rd.fieldnames or "pos" not in rd.fieldnames:
            sys.exit("the list needs a header row with at least: lemma,pos")
        for n, r in enumerate(rd, 2):
            if (r.get("keep") or "y").strip().lower().startswith("n"):
                continue
            pos = (r.get("pos") or "").strip().lower()
            pos = POS_ALIASES.get(pos, pos)
            if pos not in POS:
                notes.append(f"line {n}: unknown pos '{r.get('pos')}' for '{r.get('lemma')}' (skipped)")
                continue
            lemma = clean_lemma(r.get("lemma") or "", a.lang, pos)
            if not lemma:
                continue
            cid = f"{a.lang}:{lemma.lower().replace(' ', '_')}:{pos}"
            if cid in seen:
                notes.append(f"line {n}: duplicate '{lemma}' ({pos}) skipped")
                continue
            seen.add(cid)
            if cid in done:
                continue
            try:
                wl = int(r.get("wl") or a.wl or 3)
            except ValueError:
                wl = a.wl or 3
            rows.append({"lemma": lemma, "pos": pos, "wl": min(12, max(1, wl)), "theme": (r.get("theme") or "").strip(),
                         "hint": (r.get("hint") or "").strip()})
    if not rows:
        print("no words to do" + (" (everything is already in the content folder)" if done else ""))
        return

    out = Path(a.out or f"batches/{a.lang}")
    out.mkdir(parents=True, exist_ok=True)
    levels = LATIN if a.lang == "la" else LEARNER if a.track == "learner" else NATIVE
    if a.lang == "en" and a.track == "learner":
        levels = dict(levels); levels.update(GRE)
    a.standalone = a.standalone or a.agent
    rules = core_prompt() if a.standalone else ""
    by_wl = {}
    for r in rows:
        by_wl.setdefault(r["wl"], []).append(r)
    written, index = 0, []
    if a.combine:
        allrows = [r for wl in sorted(by_wl) for r in sorted(by_wl[wl], key=lambda r: (r["theme"], r["lemma"].lower()))]
        step = a.size if a.size > 0 else max(1, len(allrows))
        for i in range(0, len(allrows), step):
            if a.limit and written >= a.limit:
                break
            grp, n = allrows[i:i + step], i // step + 1
            bid = f"{a.lang}-mix-{n:03d}"
            lv = sorted({g["wl"] for g in grp})
            lines = [f"BATCH {bid}", f"Language: {a.lang}", f"Track: {a.track}"] + ([f"Base language: {a.base}"] if a.track == "learner" else []) + [
                     "Level: mixed. The words are grouped under level headings; use the level of the heading above each word as its wl.", "Theme: mixed"]
            if a.lang == "en":
                lines.append(f"English spelling: {a.english}")
            if a.lang == "de":
                lines.append(f"German spelling: {a.german}")
            lines.append("Words (lemma | pos | optional sense hint):")
            cur = None
            for g in grp:
                if g["wl"] != cur:
                    cur = g["wl"]
                    lines.append(f"== WL{cur} ({levels[cur]}) ==")
                lines.append(f"{g['lemma']} | {g['pos']}" + (f" | {g['hint']}" if g["hint"] else ""))
            lines += ["", "Write one card per word, in this order, following the WordWise rules." if a.agent else
                      "Write one card per word following the WordWise rules. Reply with only one ```jsonl code block, one card per line, in this order."]
            body = "\n".join(lines) + "\n"
            if a.agent:
                body = AGENT_TASK.format(fname=f"wordwise-{bid}.jsonl", n=len(grp)) + rules + "\n\n---\n\nHere is the batch:\n\n" + body + VALIDATOR_BLOCK() + "\nShare with: " + a.share_with + "\n"
            elif a.standalone:
                body = PREFACE + rules + "\n\n---\n\nHere is the batch:\n\n" + body
            (out / f"{bid}.txt").write_text(body, encoding="utf-8")
            index.append(f"{bid}\t{len(grp)}\t" + "+".join(f"WL{x}" for x in lv))
            written += 1
        by_wl = {}

    for wl in sorted(by_wl):
        ws = sorted(by_wl[wl], key=lambda r: (r["theme"], r["lemma"].lower()))
        step = a.size if a.size > 0 else max(1, len(ws))
        for i in range(0, len(ws), step):
            if a.limit and written >= a.limit:
                break
            n = i // step + 1
            grp = ws[i:i + step]
            bid = f"{a.lang}-wl{wl}-{n:03d}"
            themes = {g["theme"] for g in grp if g["theme"]}
            theme = themes.pop() if len(themes) == 1 else ("mixed" if themes else "general")
            lines = [f"BATCH {bid}", f"Language: {a.lang}", f"Track: {a.track}"] + ([f"Base language: {a.base}"] if a.track == "learner" else []) + [
                     f"Level: WL{wl} ({levels[wl]})", f"Theme: {theme}"]
            if a.lang == "en":
                lines.append(f"English spelling: {a.english}")
            if a.lang == "de":
                lines.append(f"German spelling: {a.german}")
            lines.append("Words (lemma | pos | optional sense hint):")
            for g in grp:
                lines.append(f"{g['lemma']} | {g['pos']}" + (f" | {g['hint']}" if g["hint"] else ""))
            if a.agent:
                lines += ["", "Write one card per word, in this order, following the WordWise rules."]
            else:
                lines += ["", "Write one card per word following the WordWise rules. Reply with only one ```jsonl code block, "
                              "one card per line, in this order."]
            body = "\n".join(lines) + "\n"
            if a.agent:
                body = AGENT_TASK.format(fname=f"wordwise-{bid}.jsonl", n=len(grp)) + rules + "\n\n---\n\nHere is the batch:\n\n" + body + VALIDATOR_BLOCK() + "\nShare with: " + a.share_with + "\n"
            elif a.standalone:
                body = PREFACE + rules + "\n\n---\n\nHere is the batch:\n\n" + body
            (out / f"{bid}.txt").write_text(body, encoding="utf-8")
            index.append(f"{bid}\t{len(grp)}\t{grp[0]['lemma']}")
            written += 1
    (out / "index.tsv").write_text("batch\twords\tfirst_word\n" + "\n".join(index) + "\n", encoding="utf-8")
    for x in notes[:15]:
        print("note:", x)
    if len(notes) > 15:
        print(f"note: … and {len(notes) - 15} more")
    print(f"{len(rows)} words -> {written} messages in {out}/ (see index.tsv)." +
          (f" {len(done)} words already done were skipped." if done else ""))
    print(f"Paste each message into the chat; save the reply as drafts/{a.lang}/<batch-id>.<tool>.jsonl, "
          f"then: python3 tools/validate.py drafts/{a.lang}/*.jsonl --merge content --fix-prompt")


if __name__ == "__main__":
    main()
