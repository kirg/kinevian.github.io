// End-to-end check of Pi by Heart in Chromium (Playwright). Serves the repo itself.
// Run: node docs/pi/tests/e2e.js [screenshot-dir]
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '../../..');
const shots = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let serverBuild = null; // set to pretend the server has a newer build (for "Check for updates")
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (serverBuild && p.endsWith('/pi/js/version.js')) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(`window.PI_VERSION = { build: ${serverBuild}, builtAt: "2099-01-01T00:00:00Z" };`); return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

// A stand-in for the browser's speech recognition: the test "says" things with window.__say(text, final).
const FAKE_SR = () => {
  class FakeSR {
    constructor() { this.results = []; window.__sr = this; }
    start() { setTimeout(() => this.onstart && this.onstart(), 0); }
    abort() { this.aborted = true; }
    stop() {}
  }
  window.webkitSpeechRecognition = window.SpeechRecognition = FakeSR;
  window.__say = (text, final) => {
    const r = window.__sr; if (!r || r.aborted) return;
    const last = r.results[r.results.length - 1];
    const item = Object.assign([].concat(text).map((t) => ({ transcript: t })), { isFinal: !!final });
    if (last && !last.isFinal) r.results[r.results.length - 1] = item; else r.results.push(item);
    r.onresult({ results: r.results, resultIndex: r.results.length - 1 });
  };
};

async function typeDigits(page, s) { for (const ch of s) await page.click(`.keypad [data-key="${ch}"]`); }
async function shot(page, name) { if (shots) await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: false }); }

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/pi/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(FAKE_SR);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(base);
  await page.waitForSelector('text=Already know some?');
  await shot(page, '01-welcome');
  const pr = async () => (await page.textContent('#pr')).trim();
  const mark = async () => (await page.textContent('#lmark')).trim();

  // first lesson: look, copy, fade, recall
  await page.click('text=Learn the first 5 digits');
  await page.waitForSelector('text=Here is how π begins');
  await shot(page, '02-look');
  assert.strictEqual(await page.locator('.pline').count(), 1); // the first phrase: 1415, with its hint
  assert.match(await page.textContent('.pline'), /1415/);
  page.once('dialog', (d) => d.accept('fourteen fifteen'));
  await page.click('[data-act="note"]');
  await page.waitForSelector('.phints .mine:has-text("fourteen fifteen")');
  await page.click('text=I\'ve read them');
  await typeDigits(page, '1415');
  await page.waitForSelector('text=Some are hidden now');
  await typeDigits(page, '14');
  await page.click('.keypad [data-key="7"]'); // a slip: shown and buzzed, with the hint
  await page.waitForSelector('.slot.wrong');
  assert.match(await page.textContent('#msg'), /Not 7/);
  assert.match(await page.textContent('#hint'), /1415: fourteen fifteen/);
  await shot(page, '03-fade-mistake');
  await typeDigits(page, '15');
  await page.waitForSelector('text=Now from memory');
  await typeDigits(page, '31415');
  await page.waitForSelector('text=Recite past #4');
  await shot(page, '04-learned');
  await page.click('[data-act="home"]');
  await page.waitForSelector('#pr');
  assert.strictEqual(await pr(), '0'); // taught, not yet recited: learning zone only
  assert.strictEqual(await mark(), '#4');

  // a second lesson (with the "join" step)
  await page.click('text=Learn 4 more');
  await page.waitForSelector('.pline:has-text("9265")');
  // context before, and what comes next
  assert.match(await page.textContent('.lctx'), /3\.1415/);
  assert.match(await page.textContent('.lahead'), /3589/);
  await shot(page, '04a-lesson-context');
  // learn more, then fewer again
  await page.click('[data-act="lsize"][data-d="1"]');
  await page.waitForSelector('.pline:has-text("3589")');
  assert.match(await page.textContent('.lsize'), /8 new digits/);
  await page.click('[data-act="lsize"][data-d="-1"]');
  assert.match(await page.textContent('.lsize'), /4 new digits/);
  await page.click('.ahead >> nth=0'); // tapping a phrase that comes next adds it
  assert.match(await page.textContent('.lsize'), /8 new digits/);
  await page.click('[data-act="lsize"][data-d="-1"]');
  // change the phrasing: break 9265 into 92 | 65, then remove that break again
  await page.click('[data-act="edit-cuts"]');
  await page.click('[data-act="split"][data-p="7"]');
  await page.waitForSelector('.brk[data-p="7"]');
  await shot(page, '04b-phrase-editor');
  await page.click('[data-act="edit-cuts"]');
  assert.strictEqual(await page.locator('.pline').count(), 2);
  await shot(page, '04b-phrases');
  await page.click('[data-act="edit-cuts"]');
  await page.click('.brk[data-p="7"]');
  await page.click('[data-act="edit-cuts"]');
  assert.strictEqual(await page.locator('.pline').count(), 1);
  await page.click('text=I\'ve read them');
  await typeDigits(page, '9265');
  await page.waitForSelector('text=Some are hidden now');
  await typeDigits(page, '9265');
  await page.waitForSelector('text=Now from memory');
  await typeDigits(page, '9265');
  await page.waitForSelector('text=Join them on');
  await typeDigits(page, '314159265');
  await page.waitForSelector('text=Recite past #8');
  await page.click('[data-act="home"]');
  assert.strictEqual(await mark(), '#8');
  await shot(page, '05-today-learning');

  // daily recital by keypad, with a mistake, past the learning mark
  await page.click('[data-act="recite-start"][data-input="keys"]');
  await page.waitForSelector('#tape');
  await typeDigits(page, '31415');
  await page.click('.keypad [data-key="0"]');
  assert.match(await page.textContent('#msg'), /digit #5 isn't 0/);
  await shot(page, '06-recital-mistake');
  await typeDigits(page, '9265');
  assert.match(await page.textContent('#msg'), /learning mark/);
  await typeDigits(page, '358');
  await page.click('.keypad [data-act="finish"]');
  await page.waitForSelector('text=Today\'s recital is done');
  assert.match(await page.textContent('.pr-up'), /0\s*→\s*4/);
  assert.match(await page.textContent('.mlist'), /digit #5/);
  await shot(page, '07-recital-result');
  await page.click('[data-act="home"]');
  await page.waitForSelector('.stepn.done');
  assert.strictEqual(await pr(), '4');

  // recite by voice, past what has been learned, with a mistake and a resume by going back a few digits
  await page.click('.tab:has-text("Recite")');
  await page.click('text=Start reciting');
  await page.waitForSelector('text=Listening');
  // fast speech: a live guess that is wrong, then revised by the recogniser, must not leave a mistake behind
  await page.evaluate(() => window.__say('three point one four one five nine two two five three', false));
  await page.waitForSelector('.tape .pending'); // #7 doesn't fit: waiting to see
  await page.evaluate(() => window.__say('three point one four one five', false));
  await page.evaluate(() => window.__say('three point one four one five nine two six five three five eight nine seven nine', true));
  await page.waitForFunction(() => document.querySelector('#runstat').textContent.includes('#15'));
  assert.match(await page.textContent('#runstat'), /0 mistakes/);
  await page.evaluate(() => window.__say('one', true)); // wrong: digit 15 is 3; no buzz yet
  await page.evaluate(() => window.__say('eight nine seven nine three two three', true)); // backs up four digits and runs past it
  await page.waitForFunction(() => document.querySelector('#runstat').textContent.includes('#18'));
  assert.match(await page.textContent('#msg'), /Back on track\. #15 marked/);
  assert.strictEqual(await page.locator('.cursor.wrong').count(), 0);
  // a slip at #20, and the person just keeps going
  await page.evaluate(() => window.__say('eight four seven two six four three', true));
  await page.waitForFunction(() => document.querySelector('#runstat').textContent.includes('#25'));
  assert.match(await page.textContent('#msg'), /Carried on\. #20 marked/);
  assert.strictEqual(await page.locator('.tape .slip').count(), 2);
  assert.match(await page.textContent('#runstat'), /0 mistakes · 2 slips/);
  await shot(page, '08-voice-slips');
  // completely off track: that buzzes
  await page.evaluate(() => window.__say('one one one', true));
  await page.waitForSelector('.cursor.wrong');
  assert.match(await page.textContent('#msg'), /digit #25 isn't 1/);
  await shot(page, '08b-voice-mistake');
  await page.click('.stack >> text=Finish');
  await page.waitForSelector('text=You got to digit #24');
  assert.match(await page.textContent('.pr-up'), /4\s*→\s*14/);
  await page.waitForSelector('text=learning mark moved to #14');
  await shot(page, '09-voice-pr');
  await page.click('[data-act="home"]');
  assert.strictEqual(await pr(), '14');
  assert.strictEqual(await mark(), '#14');

  // challenge: fill in the blanks (keypad), all five rounds
  await page.click('.tab:has-text("Challenges")');
  await page.click('.card:has-text("Fill in the blanks") >> text=Type it');
  await page.waitForSelector('.blank.cur');
  await shot(page, '10-blanks');
  for (let n = 0; n < 60 && !(await page.$('.pr-label, .hero .title')); n++) {
    const p = await page.getAttribute('.blank.cur', 'data-p').catch(() => null);
    if (p == null) { await page.waitForTimeout(150); continue; }
    const d = await page.evaluate((i) => window.PI_DIGITS[i], +p);
    await page.click(`.keypad [data-key="${d}"]`);
    await page.waitForTimeout(30);
  }
  await page.waitForSelector('text=Flawless!');
  await page.click('[data-act="home"]');

  // challenge: carry on from here (voice), one round, then a hint in the next
  await page.click('.tab:has-text("Challenges")');
  await page.click('.card:has-text("Carry on from here") >> text=Say it');
  await page.waitForSelector('.pill:has-text("1/5")');
  await page.waitForSelector('text=Listening');
  const next = +(await page.textContent('.instr')).match(/next is #(\d+)/)[1];
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const spoken = await page.evaluate(([a, w]) => window.PI_DIGITS.slice(a, a + 10).split('').map((d) => w[d]).join(' '), [next, words]);
  // the recogniser's first guess is wrong in the middle; its second guess is right and should win
  const garbled = spoken.split(' ').map((w, k) => (k === 4 ? (w === 'one' ? 'two' : 'one') : w)).join(' ');
  await page.evaluate((alts) => window.__say(alts, true), [garbled, spoken]);
  await page.waitForSelector('.pill:has-text("2/5")');
  assert.match(await page.textContent('#runstat'), /0 mistakes/);
  await page.click('[data-act="hint"]');
  assert.match(await page.textContent('#msg'), /is \d/);
  await shot(page, '11-carry-hint');
  page.once('dialog', (d) => d.accept());
  await page.click('[data-act="close"]');
  await page.waitForSelector('.hero .title');
  await page.click('[data-act="home"]');

  // reference: search
  await page.click('.tab:has-text("Digits")');
  await page.fill('#find-q', '999999');
  await page.press('#find-q', 'Enter');
  await page.waitForSelector('text=starts at digit #762');
  assert.strictEqual(await page.locator('.dg.found').count(), 6);
  await page.click('.chip:has-text("Colour digits")');
  await page.click('.tab:has-text("Settings")');
  await page.waitForSelector('text=New digits each day');
  await page.click('[data-act="per-day"][data-d="1"]');
  assert.strictEqual((await page.textContent('.stepper b')).trim(), '5'); // 4 (the size picked in the lesson) + 1
  await shot(page, '12-settings');

  // phrasing: fixed groups of 5, then phrases of about 5, then back to about 4
  const preview = async () => (await page.textContent('.preview')).replace(/\s+/g, ' ').trim();
  assert.ok((await preview()).startsWith('3.1415 9265 3589'));
  await page.click('[data-act="phr-mode"][data-m="f"]');
  await page.click('[data-act="phr-len"][data-n="5"]');
  assert.ok((await preview()).startsWith('3.14159 26535 89793'));
  await page.click('[data-act="phr-mode"][data-m="p"]');
  assert.ok((await preview()).startsWith('3.14159 26535 8979 3238'));
  await page.click('[data-act="phr-len"][data-n="4"]');
  await page.click('[data-act="phr-50"]'); // off: phrases may cross #50
  assert.ok(!(await page.isChecked('[data-act="phr-50"]')));
  await page.click('[data-act="phr-50"]');

  // edit phrasing in the Digits tab: split 693993 into 69 | 3993; it is remembered after a reload
  await page.click('.tab:has-text("Digits")');
  await page.click('[data-act="ref-edit"]');
  await page.click('#ref [data-act="split"][data-p="43"]');
  const phraseOf = (i) => page.evaluate((n) => {
    const box = document.querySelector(`#ref [data-i="${n}"]`).closest('.phr');
    if (box) return box.textContent;
    let a = n, b = n + 1;
    const gapBefore = (k) => { const el = document.querySelector(`#ref [data-i="${k}"]`); const prev = el && el.previousElementSibling; return !prev || prev.classList.contains('gap'); };
    while (!gapBefore(a)) a--;
    while (document.querySelector(`#ref [data-i="${b}"]`) && !gapBefore(b)) b++;
    return window.PI_DIGITS.slice(a, b);
  }, i);
  assert.strictEqual(await phraseOf(41), '69');
  await page.reload();
  await page.waitForSelector('#ref .rrow');
  assert.strictEqual(await phraseOf(41), '69');
  assert.strictEqual(await phraseOf(44), '3993');
  await page.click('[data-act="ref-edit"]');
  await shot(page, '12b-digits-editor');
  await page.click('#ref .brk[data-p="43"]'); // remove the break again
  assert.strictEqual(await phraseOf(41), '693993');
  await page.click('#ref .brk[data-p="47"]'); // join 7510 onto it: your own break
  assert.strictEqual(await phraseOf(41), '6939937510');
  await page.click('.tab:has-text("Settings")');
  await page.waitForSelector('text=Your own phrase breaks: 1');
  page.once('dialog', (d) => d.accept());
  await page.click('[data-act="phr-reset"]');
  await page.waitForSelector('text=Your own phrase breaks: 0');

  // offline: reload with the network cut
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('#pr');
  await page.click('.tab:has-text("Digits")');
  await page.waitForSelector('#ref .rrow');
  await ctx.setOffline(false);

  // Settings: check for updates (served by the app's own service worker until the server says otherwise)
  await page.click('.tab:has-text("Settings")');
  await page.click('[data-act="check-update"]');
  await page.waitForSelector('#upd:has-text("You have the latest version")');
  // a newer build on the server: the app updates itself and reloads
  const build = await page.evaluate(() => window.PI_VERSION.build);
  serverBuild = build + 1;
  await page.click('[data-act="check-update"]');
  await page.waitForSelector(`#upd:has-text("Updating to build ${build + 1}")`);
  // sw.js itself is unchanged here, so the app falls back to forgetting its stored copy and reloading
  await page.waitForFunction((b) => window.PI_VERSION && window.PI_VERSION.build === b, build + 1, { timeout: 20000 });
  await page.waitForSelector(`text=Build ${build + 1}`); // back on Settings, now on the new build

  assert.deepStrictEqual(errors, []);
  console.log('e2e: all good');
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
