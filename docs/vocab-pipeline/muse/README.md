# Generating all the word data with Muse (or any chat AI)

You do the generating in Muse; the scripts here prepare the messages, check the replies and merge everything into files the app can load. The data format is built to grow: see `../FORMAT.md`.

## First, what Muse is and what to verify
Muse is Meta's AI assistant/agent (launched 2026). Reported plans: Power ($20/month, ~500 M tokens a week) and Maximum ($100/month, ~3 billion tokens a week). **Check the exact allowance in your own account.** Token budget is not the problem: all three languages at 1,500 words each is roughly 20 million tokens, well under 1% of a week's allowance at the reported figure.

Muse is built as an everyday agent (errands, bookings, messaging), not as a bulk data tool. So the prompts tell it it's a plain text task with no tools. **Run the calibration (step 2) before generating anything at scale.** What to find out:
1. **How long a reply can be.** One card is about 3.5 KB (~1,200 tokens). A batch of 10 is a ~12,000-token reply. If Muse cuts replies short, use a smaller batch size.
2. **Whether it keeps to the format.** Only one `jsonl` code block, one card per line, valid JSON, no chatter.
3. **Whether it can keep long instructions** (custom instructions / a persistent setup). If not, use `--standalone` so every message carries the rules.

If Muse turns out to be poor at this, nothing here is tied to it: the same messages work in ChatGPT, Gemini or Claude.

## The flow (run commands from `docs/vocab-pipeline/`)

### 1. Word lists
Use `muse/prompts/01-word-list.md`: fill in the language, level and themes, paste into Muse, save the CSV reply to `lists/<lang>.csv` (several replies can go into one file; keep one header row). Suggested plan for 1,500 words per language, for children around 9 and 12:

| Level | Roughly | Words per language |
|---|---|---|
| WL2 | grade 3 | 150 |
| WL3 | grade 4 | 250 |
| WL4 | grade 5 | 300 |
| WL5 | grade 6 | 300 |
| WL6 | grade 7 | 300 |
| WL7 | grade 8 | 200 |

For adults learning a language use `Track: learner` and levels WL2–WL8 (A1–B2).

### 2. Calibration batch (5 words)
```bash
python3 tools/make_batches.py lists/de.csv --lang de --track native --size 5 --limit 1 --standalone --out batches/test
```
Open `batches/test/de-wl2-001.txt`, copy all of it, paste it into a **new Muse chat**, save the reply as `drafts/de/test.muse.jsonl`.
```bash
python3 tools/validate.py drafts/de/test.muse.jsonl --fix-prompt
```
German spelling defaults to ß (Germany/Austria); for Swiss spelling add `--german CH` to `make_batches.py` and `--spelling ch` to `validate.py`. Look at the output and read the cards yourself. Good signs: all 5 cards complete, 0 errors, German articles and case tables right, kid definitions really simple. If it's cut off or full of errors, lower `--size`, or paste the `--fix-prompt` text back to the chat and see if it corrects itself.

### 3. Set up Muse once (optional) or use standalone messages
- **If Muse has persistent instructions / a project / memory:** paste the rules from `prompts/00-setup-card-writer.md` (everything under the first `---`) there once, start the message with the line "This is a plain text-writing task. Do not use tools, apps, web search or memory, do not ask me questions.", then send only the short batch messages (no `--standalone`).
- **Otherwise:** add `--standalone` (as above). Every message then carries the ~3,000-token rules. It costs more tokens but you have plenty.

### 4. Generate the batches
```bash
python3 tools/make_batches.py lists/de.csv --lang de --track native --size 10 --standalone --out batches/de --content content
```
This writes `batches/de/de-wl3-001.txt` and so on (plus `index.tsv`). `--content content` skips words that already have cards, so you can re-run it any time to continue where you stopped.

For each file: paste into a chat, save the reply as `drafts/de/<batch-id>.muse.jsonl`. **Tips:** one batch per message; start a fresh chat every 5–10 batches (long chats get sloppy); if a reply is cut off, send `Continue from the next word after "<last lemma>". Same format, only the remaining cards.`

#### Agent mode (Muse writes the cards into a file)
If your Muse app can create files and run code, use `--agent` instead of replying in chat: `python3 tools/make_batches.py lists/de.csv --lang de --size 0 --agent`. The message tells Muse to write all cards into one `.jsonl` file in chunks, keep a `progress.txt` so it can resume, run `validate.py` on its own output (upload `tools/validate.py` with the message) and fix the errors it reports. You then only need to collect the file (ask Muse to save it to your Drive, or download it and add it to `drafts/de/`). Ready-made for the German level-3 list: `muse/ready/04-cards-de-wl3-AGENT.txt` plus `muse/ready/validate.py`.

#### Bigger messages: fewer prompts
Since Muse writes to a file, one message can carry many levels:
- **Word lists, several levels in one message** (asks for a CSV file, no reply-length limit): `python3 tools/make_wordlist_prompt.py --lang de --levels 4,5,7,8 --count 250 --out msg.txt`. Words you already have are excluded automatically.
- **Cards, several levels in one message:** `python3 tools/make_batches.py lists/de.csv --lang de --size 500 --combine --agent --content content`. Each message holds up to 500 words under level headings and Muse writes one file. `--size 1000` works the same way.
- **How big?** Start with 500 per message. Bigger saves prompts but costs more per failure, and later parts of a very long job tend to drift from the rules (the checker catches it). The progress file in the message lets Muse resume an interrupted run.
- **Share line:** the generated messages end with a line `Share with: <PUT THE EMAIL ADDRESS HERE>`. Replace it with the Google account that should be able to read the file (the one connected to Claude), so Muse shares the saved file with it. The address is not stored in this repo on purpose.

#### Trying the whole list in one go
Use `--size 0` (all words of a level in one message) or a big size such as `--size 60`. Muse may stop part-way: when it does, type `Continue from the next word after "<last lemma>". Same format, only the remaining cards.` in the same chat and repeat. Watch quality: if later cards get thinner (missing fields, repeated phrasing) or errors rise, go back to smaller messages. Always start a **new chat** for a new list, because an old chat still contains older rules.

**Getting long replies back to me or into the repo.** A reply of 20+ cards is too long for a chat message. Either save each reply as a note or Google Doc in your Drive and tell me its name (I can read it through the Drive connector), or add it as a file in the repo with GitHub's web editor (Add file → Create new file → `docs/vocab-pipeline/drafts/de/<name>.muse.jsonl`, committing to this branch).

### 5. Check and merge
```bash
python3 tools/validate.py drafts/de/*.muse.jsonl --merge content --fix-prompt
```
Valid cards go to `content/de.jsonl` (replacing any older card with the same id). For cards with errors, the printed "Fix these cards…" text can be pasted back into the same chat; save the corrected lines as a new file and run the command again. The checker also verifies that German case tables, plurals and genitives agree with each other and with the gender, and that French articles match gender and elision, which catches the most common AI slips in grammar.

### 6. Review a sample
Muse checking its own cards is weaker than a second opinion. Pick ~10% of the cards (all of the lowest level your youngest child uses) and review them with `prompts/03-review-batch.md` in a **different** tool (ChatGPT, Gemini or Claude) or at least a fresh Muse chat, with web search on if available. Fix anything flagged and re-merge. Also read ~20 cards yourself in each language: you will spot odd wording quickly.

### 7. Add extra metadata (layers), now or any time later
```bash
python3 tools/layers.py prompt layers/story.layer.json --cards content/de.jsonl --out batches/story --size 15 --skip-done layer-data
#   paste each batches/story/*.txt into Muse, save replies as drafts/story/<same name>.muse.jsonl
python3 tools/layers.py check layers/story.layer.json drafts/story/de-story-001.muse.jsonl --cards content/de.jsonl --merge layer-data --by muse --fix-prompt
```
Two ready-made layers exist (`story`, `usage`); `layers/_template.layer.json` is the starting point for your own. These messages are short (~600 tokens of rules + the words), so repeating them in every message is fine. Adding a new kind of data never requires regenerating the cards.

### 8. Build the files for the app
```bash
python3 tools/layers.py pack --cards content --layers layer-data --out pack
```
`pack/manifest.json` + `pack/<lang>.jsonl` are what the app loads. Commit `pack/` to the repo. When you ask Claude to code the app, point it at `docs/vocab-pipeline/FORMAT.md` (the last section says how the app should read the pack).

## Rough effort
| | Count |
|---|---|
| 1,500 words per language, 10 per message | 150 messages per language, 450 in total |
| Reply size | ~12,000 tokens per message of 10 |
| Your time | ~2–3 minutes per message once you are in the rhythm; ~15–20 hours for all three languages. Do one language first, use it with the children, then continue |

Keep your `drafts/` folder (it's git-ignored by default; back it up or remove the line from `.gitignore`): if a better model or a better prompt comes along, only the weak batches need redoing.

## Privacy and terms
Only words go into the prompts, never names or personal data. Check Muse's current terms for how conversations are used and for using generated text in an app; for a family-only app this is low risk, but check again before sharing the app publicly.
