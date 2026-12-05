# Pi by Heart (`pi/`, live at kinevian.com/pi)

An offline-first PWA for memorising the digits of π a few at a time. Plain HTML/CSS/JS, no build step,
progress kept in `localStorage` on the device.

## How it works
- **Today**: the daily plan. (1) *Daily check*: recite everything you know from 3.14… (up to 150 digits),
  or above that a quick check (3 spot checks, 2 weak spots, your latest 30 digits). (2) *New digits*: the next
  chunk (5 a day by default, 1–20 in Settings). A streak counts days with a check or a lesson.
- **Lessons** go through steps: look (and listen), copy, fade (half hidden), recall from memory, and join
  (the 10 digits before plus the new ones). Recall and join must be done without a slip before moving on.
- **Practice**: from the start, spot checks, latest digits, weak spots (positions with recent mistakes;
  a mistake adds weight, going past it correctly later removes it) and relearning any stretch.
- **Recite**: say the digits out loud (Web Speech API) or type them. A wrong digit buzzes (Web Audio) and
  vibrates. The person carries on from the digit they missed, or goes back a few digits (or to the start)
  and runs up to it again; `Matcher` in `js/core.js` follows both. Digits past what has been learned are
  checked too, and the result offers to count a clean run as learned.
- **Digits**: the first 10,000 decimals, learned ones highlighted, search for a sequence or `#position`,
  optional per-digit colours.

Voice recognition belongs to the browser: Chrome, Edge and Safari support it; Chrome may need a network
unless on-device recognition is available (Settings shows this and offers the download where the browser
supports it). Everything else works offline after the first visit.

## Files
- `pi/js/digits.js`: the digits. Generated with Machin's formula and checked against the Chudnovsky series
  (both computed with Python integers to 10,030 digits; they agree, decimals 762–767 are the Feynman point).
- `pi/js/core.js`: pure logic (speech words to digits, recital matcher, streaks, plans, weak spots).
- `pi/js/voice.js`, `pi/js/sound.js`, `pi/js/app.js`: speech recognition, sounds, screens.
- `pi/sw.js`: precaches every file; `docs/pi/stamp_version.py` bumps its cache name and `js/version.js`.

## Tests
    node --test docs/pi/tests/core.test.js
    NODE_PATH=$(npm root -g) node docs/pi/tests/e2e.js [screenshot-dir]   # Playwright: lessons, check, voice (simulated), search, offline reload
