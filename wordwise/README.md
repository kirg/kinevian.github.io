# WordWise (prototype)

A small installable web app (PWA) for learning words: a few new words a day, flashcard-style reviews with spaced repetition, tests, a lookup box, progress and a Swiss/ß spelling switch. No build step and no libraries: plain HTML, CSS and JavaScript.

## Open it
- On the web: `https://kinevian.com/wordwise/` after this branch is merged into `main` (GitHub Pages).
- Locally: `python3 -m http.server 8000` in the repo root, then open `http://localhost:8000/wordwise/`.
- On a phone: open the page, then "Add to Home screen". It works offline after the first visit.
- One-file copy (preview link, USB stick): `python3 docs/vocab-pipeline/tools/build_preview.py wordwise out.html`.

## Where things are
| Path | What |
|---|---|
| `js/core.js` | helpers, German spelling switch (stored with ß, shown as ss for Swiss), word search incl. inflected forms |
| `js/srs.js` | spaced-repetition scheduler (SM-2 style, easy to swap for FSRS) |
| `js/quiz.js` | question types: meaning, find the word, fill the gap, article, write the word |
| `js/store.js` | profiles and progress in `localStorage` |
| `js/syncmerge.js`, `js/sync.js` | merge of two devices' progress (pure, unit-tested) and Google sign-in + Firestore sync; switched on by `js/firebase-config.js` (see `docs/firebase-setup.md`) |
| `js/views.js`, `js/main.js` | screens, routing, sessions |
| `data/` | the word pack: copy `docs/vocab-pipeline/pack/*` here to update the words |
| `sw.js` | offline cache (network first). Bump `CACHE` when you add files to `SHELL` |

## Update the words
```bash
python3 docs/vocab-pipeline/tools/layers.py pack          # rebuild the pack from content/ and layer-data/
cp docs/vocab-pipeline/pack/* wordwise/data/
```
The app reads `data/de.jsonl` today. More languages and levels need a language/level picker (planned).

## Not built yet
French and English content, parent PIN, email-code sign-in, audio files (it uses the device's own voices), push reminders.
