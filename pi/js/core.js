/* Pi by Heart: pure logic (no DOM), shared by the app and the tests in docs/pi/tests.
   Positions: index 0 is the leading 3, index n is the n-th decimal digit. "learned" counts decimals. */
(function (root) {
  'use strict';

  /* ---------- spoken words -> digits ---------- */
  const ONES = {
    zero: '0', oh: '0', o: '0', nought: '0', naught: '0', nil: '0', zeroes: '0',
    one: '1', won: '1', two: '2', to: '2', too: '2', tu: '2', three: '3', tree: '3', four: '4', for: '4', fore: '4',
    five: '5', six: '6', sicks: '6', seven: '7', eight: '8', ate: '8', nine: '9', nein: '9',
  };
  const TEENS = { ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16',
    seventeen: '17', eighteen: '18', nineteen: '19' };
  const TENS = { twenty: '2', thirty: '3', forty: '4', fourty: '4', fifty: '5', sixty: '6', seventy: '7', eighty: '8', ninety: '9' };
  const REPEAT = { double: 2, triple: 3 };

  function tokens(text) {
    return String(text).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9.,]+/g, ' ')
      .split(' ').map((t) => t.replace(/^[.,]+|[.,]+$/g, '')).filter(Boolean);
  }
  function single(tok) { // a token that stands for exactly one digit
    if (/^\d$/.test(tok)) return tok;
    return Object.prototype.hasOwnProperty.call(ONES, tok) ? ONES[tok] : null;
  }
  function has(map, k) { return Object.prototype.hasOwnProperty.call(map, k); }

  /** Turns what a speech recogniser heard ("three point one four one five", "3.14159", "twenty six") into digits. */
  function wordsToDigits(text) {
    const t = tokens(text);
    let out = '';
    for (let i = 0; i < t.length; i++) {
      const w = t[i];
      if (/\d/.test(w)) { out += w.replace(/\D/g, ''); continue; }
      if (has(REPEAT, w) && i + 1 < t.length && single(t[i + 1]) !== null) { out += single(t[i + 1]).repeat(REPEAT[w]); i++; continue; }
      if (has(ONES, w)) {
        if (t[i + 1] === 'hundred') { // "two hundred sixty five" -> 265
          out += ONES[w]; i++;
          let j = i + 1; if (t[j] === 'and') j++;
          if (has(TENS, t[j])) { out += TENS[t[j]]; if (has(ONES, t[j + 1]) && ONES[t[j + 1]] !== '0') { out += ONES[t[j + 1]]; i = j + 1; } else { out += '0'; i = j; } }
          else if (has(TEENS, t[j])) { out += TEENS[t[j]]; i = j; }
          else if (has(ONES, t[j])) { out += '0' + ONES[t[j]]; i = j; }
          else out += '00';
          continue;
        }
        out += ONES[w]; continue;
      }
      if (has(TEENS, w)) { out += TEENS[w]; continue; }
      if (has(TENS, w)) {
        out += TENS[w];
        if (has(ONES, t[i + 1]) && ONES[t[i + 1]] !== '0') { out += ONES[t[i + 1]]; i++; } else out += '0';
        continue;
      }
      if (w === 'hundred') { out += '00'; continue; }
      // "point", "dot", "pi", filler words: ignored
    }
    return out;
  }

  /* ---------- checking a recital ---------- */
  /**
   * Follows someone reciting `digits` from `start` (to `end`, exclusive).
   * After a mistake it waits for them to resume: either with the right digit at the mistake,
   * or by going back up to `lookback` digits and saying them again up to (and past) the mistake.
   */
  function Matcher(digits, start, opts) {
    opts = opts || {};
    this.d = digits; this.start = start; this.pos = start;
    this.end = Math.min(opts.end == null ? digits.length : opts.end, digits.length);
    this.lookback = opts.lookback || 0;
    this.dropAfterError = !!opts.dropAfterError;
    this.recovering = false; this.buf = '';
    this.errorsAt = new Set(); this.tries = {}; this.mistakes = [];
  }
  Matcher.prototype.done = function () { return this.pos >= this.end; };
  Matcher.prototype._err = function (ch) {
    const p = this.pos, first = !this.errorsAt.has(p);
    this.errorsAt.add(p); this.tries[p] = (this.tries[p] || 0) + 1;
    if (first) this.mistakes.push({ pos: p, heard: ch, expected: this.d[p] });
    this.recovering = true; this.buf = '';
    return { t: 'err', pos: p, heard: ch, expected: this.d[p], first, tries: this.tries[p] };
  };
  Matcher.prototype._recover = function () {
    const B = this.buf, p = this.pos, d = this.d;
    if (B.length === 1 && B === d[p]) return p;
    let waiting = false;
    const from = [];
    for (let s = p - 1; s >= Math.max(this.start, p - this.lookback); s--) from.push(s);
    if (this.lookback && from.indexOf(this.start) === -1 && this.start < p) from.push(this.start); // starting over
    for (const s of from) {
      if (d.startsWith(B, s)) { if (s + B.length > p) return s; waiting = true; }
    }
    return waiting ? 'wait' : 'fail';
  };
  /** Marks a position as missed (a hint was asked for) without input. */
  Matcher.prototype.giveUp = function () {
    if (this.done()) return null;
    return this._err('?');
  };
  Matcher.prototype.feed = function (str) {
    const ev = [];
    for (const ch of String(str)) {
      if (this.done()) break;
      if (!this.recovering) {
        if (ch === this.d[this.pos]) { ev.push({ t: 'ok', pos: this.pos }); this.pos++; }
        else { ev.push(this._err(ch)); if (this.dropAfterError) break; }
        continue;
      }
      this.buf += ch;
      const r = this._recover();
      if (r === 'wait') continue;
      if (r === 'fail') { ev.push(this._err(ch)); if (this.dropAfterError) break; continue; }
      const to = Math.min(r + this.buf.length, this.end);
      ev.push({ t: 'resume', pos: this.pos, from: r });
      for (let q = this.pos; q < to; q++) ev.push({ t: 'ok', pos: q });
      this.pos = to; this.recovering = false; this.buf = '';
    }
    return ev;
  };

  /* ---------- days and streaks ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(date) { const d = date || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(key, n) { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); }
  function active(day) { return !!day && (!!day.check || (day.learned || 0) > 0); }
  function streak(days, today) {
    let k = active(days[today]) ? today : addDays(today, -1), n = 0;
    while (active(days[k])) { n++; k = addDays(k, -1); }
    return n;
  }

  /* ---------- what to learn and test ---------- */
  function nextChunk(learned, perDay, max) {
    const start = learned + 1;
    return { start, end: Math.min(start + perDay, max) };
  }
  /** Steps of a lesson for digits [start, end). */
  function lessonSteps(start, end) {
    const steps = [{ kind: 'look', a: start === 1 ? 0 : start, b: end }];
    steps.push({ kind: 'copy', a: start, b: end, vis: 'faint' });
    steps.push({ kind: 'fade', a: start, b: end, vis: 'alt' });
    steps.push({ kind: 'recall', a: start === 1 ? 0 : start, b: end, vis: 'hidden', strict: true });
    if (start > 1) steps.push({ kind: 'join', a: start <= 11 ? 0 : start - 10, b: end, vis: 'hidden', strict: true });
    return steps;
  }
  function weakList(weak, learned) {
    return Object.keys(weak).map(Number).filter((p) => p <= learned && weak[p] > 0).sort((a, b) => weak[b] - weak[a] || a - b);
  }
  function weakSegments(weak, learned, n) {
    return weakList(weak, learned).slice(0, n).map((p) => ({ start: Math.max(1, p - 3), end: Math.min(learned + 1, p + 5), label: 'Weak spot' }));
  }
  function spotSegments(learned, n, len, rand) {
    rand = rand || Math.random;
    if (learned < 2) return [];
    len = Math.min(len, learned);
    const span = learned - len + 1, segs = [], used = new Set();
    for (let k = 0; k < n * 4 && segs.length < n; k++) {
      const s = 1 + Math.floor(rand() * span);
      if (used.has(s) && used.size < span) continue;
      used.add(s); segs.push({ start: s, end: s + len, label: 'Spot check' });
    }
    return segs;
  }
  /** Fill-in-the-blanks puzzles: a stretch of up to `len` learned digits with a few of them hidden. */
  function blankSegments(learned, n, rand, len) {
    rand = rand || Math.random;
    if (learned < 4) return [];
    len = Math.min(len || 15, learned);
    const k = Math.max(1, Math.min(5, Math.round(len / 4)));
    const segs = [];
    for (let j = 0; j < n; j++) {
      const s = 1 + Math.floor(rand() * (learned - len + 1));
      const pool = []; for (let i = s; i < s + len; i++) pool.push(i);
      const blanks = [];
      while (blanks.length < k) { const x = pool.splice(Math.floor(rand() * pool.length), 1)[0]; blanks.push(x); }
      blanks.sort((x, y) => x - y);
      segs.push({ start: s, end: s + len, blanks, label: 'Fill in the blanks' });
    }
    return segs;
  }
  const FULL_CHECK_MAX = 150;
  function checkPlan(learned, weak, rand) {
    if (learned <= FULL_CHECK_MAX) return [{ start: 0, end: learned + 1, label: 'From the start' }];
    return spotSegments(learned - 30, 3, 10, rand)
      .concat(weakSegments(weak, learned, 2))
      .concat([{ start: learned - 29, end: learned + 1, label: 'Your latest 30' }]);
  }
  /** Mistakes make a spot weaker, going past it without a mistake heals it. covered: [[from, to)]. */
  function updateWeak(weak, covered, mistakes) {
    const w = Object.assign({}, weak), bad = new Set(mistakes);
    bad.forEach((p) => { w[p] = (w[p] || 0) + 2; });
    Object.keys(w).map(Number).forEach((p) => {
      if (bad.has(p)) return;
      if (covered.some(([a, b]) => p >= a && p < b)) { w[p] -= 1; if (w[p] <= 0) delete w[p]; }
    });
    return w;
  }

  const MILESTONES = [5, 10, 15, 20, 30, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 700, 762, 800, 1000,
    1500, 2000, 3000, 4000, 5000, 7500, 10000];
  function nextMilestone(learned) { return MILESTONES.find((m) => m > learned) || null; }
  function prevMilestone(learned) { let p = 0; MILESTONES.forEach((m) => { if (m <= learned) p = m; }); return p; }

  /** All places a digit sequence occurs, as positions of its first digit. */
  function findAll(digits, seq, limit) {
    const out = []; if (!seq) return out;
    let i = digits.indexOf(seq);
    while (i !== -1 && out.length < (limit || 50)) { out.push(i); i = digits.indexOf(seq, i + 1); }
    return out;
  }

  const api = { wordsToDigits, Matcher, dayKey, addDays, streak, nextChunk, lessonSteps, weakList, weakSegments,
    spotSegments, blankSegments, checkPlan, updateWeak, nextMilestone, prevMilestone, findAll, FULL_CHECK_MAX, MILESTONES };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.PiCore = api;
})(this);
