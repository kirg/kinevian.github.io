# Pi by Heart (`pi/`, live at kinevian.com/pi)

An offline-first PWA for memorising the digits of π a few at a time. Plain HTML/CSS/JS, no build step,
progress kept in `localStorage` on the device.

## How it works
Voice recitation is the centre of the app; the keypad is always there as a fallback.

- **Two marks, shown on Today, Recite and Digits**:
  - **PR** (`known`): the furthest decimal reached from 3.14… *without a mistake*, by voice or keypad.
    It only ever rises, and only by reciting from the start. Reaching past the learning mark raises that too.
  - **Learning mark** (`learned`): how far lessons have taught. Digits between the PR and this mark are the
    *learning zone* (amber, dotted): taught but not yet proven.
- **Today**: (1) *Daily recital*: a big "Recite π" (voice) from 3.14…, open-ended; it counts once you pass the
  learning mark, says "New PR!" live, and tells you when you pass your learning mark. Above 150 digits a quick check
  (spot checks, weak spots, latest 30) is offered too. (2) *New digits*: the next chunk (5 a day by default),
  with a nudge to lock digits in when the learning zone grows large. (3) *Challenges*. A streak counts days with
  a recital or a lesson.
- **Phrases, not fixed groups**: the decimals are cut into short phrases, like lines of a poem
  (`pi/js/phrases.js`, made by `docs/pi/tools/make_phrases.js` with `PiCore.segment`). Settings choose the style:
  phrases of about 4, 5 or 6 digits (pre-computed as `p4`, `p5`, `p6`), or fixed groups of 3–6 (`PiCore.fixedLens`).
  A phrase is longer or shorter than the chosen length only when that keeps a strong pattern whole
  (693993, 999999) or puts a 0 at its edge (7950, 7510, 5820). Cutting between equal digits is penalised.
  With "Break at every 50th digit" (on by default; the `b` variants) no phrase crosses #50, #100, #150…, and
  reference rows restart there. Lessons take whole phrases, about `perDay` digits.
- **Your own phrasing**: one editor (`phraseEditor` in app.js) in a lesson ("✂️ Change the phrasing") and in
  the Digits tab ("✂️ Edit phrasing"): phrases are boxes of large digits; tap a digit to start a new phrase
  there, tap the × on a break to remove it. Edits are remembered per style in `st.cutsBy[style]` (a position mapped to
  true starts a phrase there, false joins it to the one before) and used everywhere; Settings can undo them.
- **Memory hints** (`PiCore.describe`): repeats, mirrors, a block that comes twice, counting up/down, doubling,
  a neat sequence shuffled ("8214: like 8421, with the 4 moved to the end"), sums and products between
  neighbours ("5132: 5+1 = 3×2 and 5×1 = 3+2"), x then x², only a few different digits ("only 3s, 6s and 9s,
  all multiples of 3"), years, famous numbers, powers, squares, primes, zeros at the edges. Shown with each
  phrase in a lesson, after a mistake, and when tapping a digit in the reference. Anyone can add their own
  hint to a phrase (`st.notes`); theirs is shown first.
- **Lessons**: look (and listen), copy, fade (half hidden), recall, join (10 digits before plus the new
  ones). The look step shows the last 8 or more known digits ("Before", whole phrases), the new phrases with
  their hints, and the next two phrases ("Coming next", tap one to add it). "− Fewer / ＋ More" change the
  lesson by whole phrases; the size picked becomes `perDay`, so the next lessons start at that size. Recall and join must be done without a slip. The lesson ends with "Recite now".
- **Challenges** (all within the learning mark): *Carry on from here* (a few digits from somewhere in the middle,
  then say the next 10), *Fill in the blanks* (a stretch of 15 with ~4 hidden; say the missing digits left to
  right), from the start, latest digits, weak spots, relearn a stretch.
- **Recite**: by keypad, a wrong digit buzzes (Web Audio) and vibrates. By voice, a digit that doesn't fit
  first waits (shown faintly after the cursor): if what follows lines up again, the odd digits are only marked
  as *slips* (amber; they still count against a PR) and the recital goes on; if nothing fits after three
  digits, it buzzes. Say it again, go back a few digits (or to the start) and run up to it, or just keep going:
  `Matcher` in `js/core.js` (option `resync`, used for voice) lines up again with whichever you do. Keeping going past a slip needs 3 matching digits to jump 1 place (4 for 2,
  5 for 3), which also covers a digit the recogniser garbled or dropped; the jumped digits count as mistakes.
  Right after a jump, a mismatch is first checked as "going back a few digits" (the buzz often comes after
  the person has already said more) before it counts.
- **Fast speech**: `voice.js` hands over everything heard in the recognition session and how much of it is
  settled (all but the last word of a live guess, or all of it after 380 ms without change). The app judges
  settled digits one at a time, keeping a matcher snapshot before each; when the recogniser revises digits
  already judged, it rewinds to the snapshot and judges the new ones. There is no pause after a buzz.
- **Digits**: the first 10,000 decimals (known and learning digits highlighted), search for a sequence or
  `#position`, optional per-digit colours.

Voice recognition belongs to the browser: Chrome, Edge and Safari support it; Chrome may need a network
unless on-device recognition is available (Settings shows this and offers the download where the browser
supports it). Everything else works offline after the first visit.

## Files
- `pi/js/digits.js`: the digits. Generated with Machin's formula and checked against the Chudnovsky series
  (both computed with Python integers to 10,030 digits; they agree, decimals 762–767 are the Feynman point).
- `pi/js/core.js`: pure logic (speech words to digits, recital matcher, streaks, plans, weak spots, hints, phrasing).
- `pi/js/phrases.js`: phrase lengths; regenerate with `node docs/pi/tools/make_phrases.js` after changing the scoring.
- `pi/js/voice.js`, `pi/js/sound.js`, `pi/js/app.js`: speech recognition, sounds, screens.
- `pi/sw.js`: precaches every file; `docs/pi/stamp_version.py` bumps its cache name and `js/version.js`.
  Settings → "Check for updates" fetches `js/version.js` past the cache (`cache: 'no-store'`, which the service
  worker lets through) and compares builds. If the server's is newer, it asks the service worker to update
  (the page reloads when the new one takes over). If that hasn't happened after 8 s, it unregisters the
  worker, deletes the `pi-` caches and reloads.

## Tests
    node --test docs/pi/tests/core.test.js
    NODE_PATH=$(npm root -g) node docs/pi/tests/e2e.js [screenshot-dir]   # Playwright: lessons, check, voice (simulated), search, offline reload
