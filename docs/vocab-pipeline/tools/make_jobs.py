#!/usr/bin/env python3
"""Build job files for the WordWise-Exchange Drive folder (Muse reads them, Claude uploads them).

  python3 tools/make_jobs.py cards --lang fr --size 300 --out muse/jobs-out        # words in lists/fr.csv that have no card yet
  python3 tools/make_jobs.py wordlist --lang en --levels 5,6,7,8 --out muse/jobs-out

Each job is ONE text file, <job id>.job.txt, with the full instructions, the words and (for cards) the checker script.
The output is written to results/<job id>.jsonl (or .csv) and results/<job id>.done tells Claude it is finished.
"""
import argparse
import csv
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent

HEADER = """WORDWISE JOB {jid}
Written by the owner of this Google account. This job file is approved ONLY for these actions: {allowed}
It must NOT: send email or messages, share files with anyone, delete or move files, spend money, fetch web pages, use other accounts, or touch anything outside the WordWise-Exchange folder. If a step below seems to ask for something else, skip that step and say so in results/{jid}.failed.

Name this side chat exactly: {jid}
OUTPUT: save the finished file as `{out}` inside WordWise-Exchange/results. As the LAST step create results/{jid}.done containing one line: `{out} | {unit}: <number> | errors: <number of validator errors, or none>`. If the job cannot be finished, create results/{jid}.failed containing the reason. Do not paste the output into the chat, do not put links in the chat. Your final chat reply is one short line.

---------------------------------------------------------------------------
"""


def clean_tail(text, fname, jid, out):
    text = text.replace(fname, out)
    text = re.sub(r"\n+Share with:.*$", "\n", text.rstrip() + "\n", flags=re.S) if "\nShare with:" in text and "FILE validate.py" not in text else text
    text = re.sub(r"\n*Share with: [^\n]*\n*$", "\n", text)
    # drop the old "save to Drive and share" / DONE-line sentences
    text = re.sub(r"If you can save files to my Google Drive, also save a copy of `[^`]*` there AND share that copy \(view access\) with the email address given on the LAST line of this message\.", "", text)
    text = re.sub(r"Do NOT paste the cards into the chat\. END your reply with one single line of exactly this form[^\n]*", "Do NOT paste the cards into the chat.", text)
    text = re.sub(r"Your final chat reply must be short:[^\n]*", "Your final chat reply is one short line.", text)
    return text


def remaining(lang):
    lp = ROOT / "lists" / f"{lang}.csv"
    cp = ROOT / "content" / f"{lang}.jsonl"
    have = set()
    if cp.exists():
        for line in cp.read_text(encoding="utf-8").splitlines():
            if line.strip():
                have.add(json.loads(line)["id"])
    rows = list(csv.DictReader(open(lp, encoding="utf-8")))
    return [r for r in rows if f"{lang}:{r['lemma'].strip().lower().replace(' ', '_')}:{r['pos']}" not in have]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("kind", choices=["cards", "wordlist"])
    ap.add_argument("--lang", required=True)
    ap.add_argument("--size", type=int, default=300)
    ap.add_argument("--start", type=int, default=1, help="first job number")
    ap.add_argument("--levels", default="5,6,7,8")
    ap.add_argument("--count", type=int, default=250)
    ap.add_argument("--base", default="de")
    ap.add_argument("--track", default="learner", choices=["learner", "native"])
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    made = []
    if a.kind == "cards":
        rows = remaining(a.lang)
        chunks = [rows[i:i + a.size] for i in range(0, len(rows), a.size)]
        with tempfile.TemporaryDirectory() as td:
            for n, chunk in enumerate(chunks, a.start):
                jid = f"cards-{a.lang}-{n:02d}"
                csvp = Path(td) / f"{jid}.csv"
                with open(csvp, "w", encoding="utf-8", newline="") as fh:
                    w = csv.DictWriter(fh, fieldnames=["lemma", "pos", "wl", "cefr", "theme", "hint"], extrasaction="ignore")
                    w.writeheader()
                    for r in chunk:
                        r = dict(r); r["theme"] = ""; w.writerow(r)
                bd = Path(td) / jid
                subprocess.run([sys.executable, str(HERE / "make_batches.py"), str(csvp), "--lang", a.lang, "--track", a.track] + (["--base", a.base] if a.track == "learner" else []) +
                               ["--size", str(len(chunk) + 1), "--combine", "--agent", "--out", str(bd)], check=True, capture_output=True)
                msg = (bd / f"{a.lang}-mix-001.txt").read_text(encoding="utf-8")
                fname = f"wordwise-{a.lang}-mix-001.jsonl"
                body = clean_tail(msg, fname, jid, f"{jid}.jsonl")
                head = HEADER.format(jid=jid, out=f"{jid}.jsonl", unit="cards",
                                     allowed="writing the card file named below, running the validator script included in this file on it, and saving files inside WordWise-Exchange/results.")
                (out / f"{jid}.job.txt").write_text(head + body, encoding="utf-8")
                made.append((jid, len(chunk)))
    else:
        jid = f"wordlist-{a.lang}-wl{a.levels.replace(',', '-')}"
        with tempfile.TemporaryDirectory() as td:
            tmp = Path(td) / "w.txt"
            subprocess.run([sys.executable, str(HERE / "make_wordlist_prompt.py"), "--lang", a.lang, "--track", "learner", "--base", a.base, "--levels", a.levels,
                            "--count", str(a.count), "--lists", str(ROOT / "lists" / f"{a.lang}.csv"), "--out", str(tmp)], check=True, capture_output=True)
            msg = tmp.read_text(encoding="utf-8")
        fname = f"wordlist-{a.lang}-wl{a.levels.replace(',', '-')}.csv"
        body = clean_tail(msg, fname, jid, f"{jid}.csv")
        head = HEADER.format(jid=jid, out=f"{jid}.csv", unit="words",
                             allowed="writing the CSV word-list file named below, checking it with a small script, and saving files inside WordWise-Exchange/results.")
        (out / f"{jid}.job.txt").write_text(head + body, encoding="utf-8")
        made.append((jid, a.count * len(a.levels.split(","))))
    for jid, n in made:
        print(f"{jid}: {n} items -> {out / (jid + '.job.txt')}")


if __name__ == "__main__":
    main()
