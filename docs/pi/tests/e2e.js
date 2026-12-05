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
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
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
    const item = Object.assign([{ transcript: text }], { isFinal: !!final });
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
  await page.waitForSelector('text=Start here');
  await shot(page, '01-welcome');

  // first lesson: look, copy, fade, recall
  await page.click('text=Learn the first 5 digits');
  await page.waitForSelector('text=Here is how π begins');
  await shot(page, '02-look');
  await page.click('text=I\'ve read them');
  await typeDigits(page, '14159');
  await page.waitForSelector('text=Some are hidden now');
  await typeDigits(page, '14');
  await page.click('.keypad [data-key="7"]'); // a slip: shown and buzzed
  await page.waitForSelector('.slot.wrong');
  assert.match(await page.textContent('#msg'), /Not 7/);
  await shot(page, '03-fade-mistake');
  await typeDigits(page, '159');
  await page.waitForSelector('text=Now from memory');
  await typeDigits(page, '314159');
  await page.waitForSelector('text=digits of π you know');
  await shot(page, '04-learned');
  await page.click('[data-act="home"]');
  await page.waitForSelector('.hero .big');
  assert.strictEqual((await page.textContent('.hero .big')).trim(), '5');

  // a second lesson (with the "join" step)
  await page.click('text=Learn 5 more');
  await page.click('text=I\'ve read them');
  await typeDigits(page, '26535');
  await page.waitForSelector('text=Some are hidden now');
  await typeDigits(page, '26535');
  await page.waitForSelector('text=Now from memory');
  await typeDigits(page, '26535');
  await page.waitForSelector('text=Join them on');
  await typeDigits(page, '31415926535');
  await page.waitForSelector('text=digits of π you know');
  await page.click('[data-act="home"]');
  assert.strictEqual((await page.textContent('.hero .big')).trim(), '10');

  // daily check by keypad, with a mistake
  await page.click('.card:has-text("Daily check") >> text=Type it');
  await page.waitForSelector('#tape');
  await typeDigits(page, '31415');
  await page.click('.keypad [data-key="0"]');
  assert.match(await page.textContent('#msg'), /digit #5 isn't 0/);
  await shot(page, '05-check-mistake');
  await typeDigits(page, '926535');
  await page.waitForSelector('text=Daily check done');
  await shot(page, '06-check-result');
  assert.match(await page.textContent('.mlist'), /digit #5/);
  await page.click('[data-act="home"]');
  await page.waitForSelector('.stepn.done');

  // recite by voice, past what has been learned, with a mistake and a resume by going back a few digits
  await page.click('.tab:has-text("Recite")');
  await page.click('text=Start reciting');
  await page.waitForSelector('text=Listening');
  await page.evaluate(() => window.__say('three point one four one five', false));
  await page.evaluate(() => window.__say('three point one four one five nine two six five three five eight nine seven nine', true));
  await page.waitForFunction(() => document.querySelector('#runstat').textContent.includes('#15'));
  await page.evaluate(() => window.__say('one', false)); // wrong: digit 15 is 9
  await page.waitForSelector('.cursor.wrong');
  assert.match(await page.textContent('#msg'), /digit #15 isn't 1/);
  await shot(page, '07-voice-mistake');
  await page.waitForTimeout(950);
  await page.evaluate(() => window.__say('eight nine seven nine three two three', true)); // back up four digits and run past it
  await page.waitForFunction(() => document.querySelector('#runstat').textContent.includes('#18'));
  assert.match(await page.textContent('#msg'), /Back on track/);
  await shot(page, '08-voice-resumed');
  await page.click('.stack >> text=Finish');
  await page.waitForSelector('text=You got to digit #17');
  await page.waitForSelector('text=You know more than the app thinks');
  await shot(page, '09-recite-result');
  await page.click('text=Yes, I know 14');
  await page.waitForSelector('.hero .big');
  assert.strictEqual((await page.textContent('.hero .big')).trim(), '14');

  // reference: search
  await page.click('.tab:has-text("Digits")');
  await page.fill('#find-q', '999999');
  await page.press('#find-q', 'Enter');
  await page.waitForSelector('text=starts at digit #762');
  assert.strictEqual(await page.locator('.dg.found').count(), 6);
  await page.waitForTimeout(500);
  await shot(page, '10-digits-find');
  await page.click('.chip:has-text("Colour digits")');
  await page.click('.tab:has-text("Settings")');
  await page.waitForSelector('text=New digits each day');
  await page.click('[data-act="per-day"][data-d="1"]');
  assert.strictEqual((await page.textContent('.stepper b')).trim(), '6');
  await shot(page, '11-settings');

  // practice: spot checks and weak spots exist
  await page.click('.tab:has-text("Practice")');
  await page.click('.card:has-text("Spot checks") >> text=Type it');
  await page.waitForSelector('.pill:has-text("1/5")');
  await page.click('[data-act="hint"]');
  assert.match(await page.textContent('#msg'), /is \d/);
  await shot(page, '12-spot-hint');
  await page.click('[data-act="close"]');
  page.once('dialog', (d) => d.accept());

  // offline: reload with the network cut
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.hero .big');
  await page.click('.tab:has-text("Digits")');
  await page.waitForSelector('#ref .rrow');
  await ctx.setOffline(false);

  assert.deepStrictEqual(errors, []);
  console.log('e2e: all good');
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
