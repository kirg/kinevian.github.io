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

  /**
   * Speech recognisers return a few guesses for each phrase. Picks the guess (as digit strings) that best fits
   * `expected` around position `near`: the longest run that matches somewhere within `spread` of it.
   * Ties go to the earlier (more confident) guess.
   */
  function pickAlternative(alts, expected, near, spread) {
    spread = spread == null ? 20 : spread;
    let best = 0, bestScore = -1;
    alts.forEach((digits, k) => {
      let score = 0;
      for (let s = Math.max(0, near - spread); s <= near + spread && s < expected.length; s++) {
        let n = 0; while (n < digits.length && digits[n] === expected[s + n]) n++;
        if (n > score) score = n;
      }
      if (score > bestScore) { best = k; bestScore = score; }
    });
    return best;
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
    // resync (voice): after a slip, follow the person whichever way they go on: say it again, go back a few digits,
    // or simply keep going (also covers a digit the recogniser garbled or dropped).
    this.resync = !!opts.resync;
    // With resync a wrong digit doesn't buzz at once (`silent`): if what follows lines up again, the odd digits are
    // only marked as slips (slipsAt); if nothing fits after a few digits, it is an error (errorsAt) and buzzes.
    this.recovering = false; this.buf = ''; this.silent = false; this.inGrace = false; this.grace = 0;
    this.errorsAt = new Set(); this.slipsAt = new Set(); this.tries = {}; this.mistakes = [];
  }
  const SKIP_NEED = [0, 3, 4, 5]; // digits that must fit to accept jumping 1, 2 or 3 places ahead
  const SILENT_JUNK = 2; // before a buzz, at most this many digits may be put down as slips
  Matcher.prototype.done = function () { return this.pos >= this.end; };
  Matcher.prototype.snapshot = function () {
    return { pos: this.pos, recovering: this.recovering, buf: this.buf, silent: this.silent, inGrace: this.inGrace, grace: this.grace,
      errorsAt: Array.from(this.errorsAt), slipsAt: Array.from(this.slipsAt), tries: Object.assign({}, this.tries), mistakes: this.mistakes.slice() };
  };
  Matcher.prototype.restore = function (s) {
    this.pos = s.pos; this.recovering = s.recovering; this.buf = s.buf; this.silent = s.silent; this.inGrace = s.inGrace; this.grace = s.grace;
    this.errorsAt = new Set(s.errorsAt); this.slipsAt = new Set(s.slipsAt); this.tries = Object.assign({}, s.tries); this.mistakes = s.mistakes.slice();
  };
  Matcher.prototype._miss = function (p, ch, slip) {
    const first = !this.errorsAt.has(p) && !this.slipsAt.has(p);
    if (slip) this.slipsAt.add(p); else { this.errorsAt.add(p); this.slipsAt.delete(p); }
    this.tries[p] = (this.tries[p] || 0) + 1;
    if (first) this.mistakes.push(slip ? { pos: p, heard: ch, expected: this.d[p], slip: true } : { pos: p, heard: ch, expected: this.d[p] });
    else if (!slip) this.mistakes.forEach((x) => { if (x.pos === p) delete x.slip; });
    return first;
  };
  Matcher.prototype._err = function (ch) {
    const p = this.pos, first = this._miss(p, ch);
    this.recovering = true; this.silent = false; this.buf = this.resync ? ch : '';
    return { t: 'err', pos: p, heard: ch, expected: this.d[p], first, tries: this.tries[p] };
  };
  /** Where the buffered digits fit: {s, k} (k digits of the buffer ignored), 'wait' or 'fail'. */
  Matcher.prototype._recover = function () {
    const p = this.pos, d = this.d, buf = this.buf;
    const back = [];
    for (let s = p - 1; s >= Math.max(this.start, p - this.lookback); s--) back.push(s);
    if (this.lookback && back.indexOf(this.start) === -1 && this.start < p) back.push(this.start); // starting over
    const maxK = this.silent ? Math.min(SILENT_JUNK, buf.length - 1) : buf.length - 1;
    // No buzz yet: the first digits may be slips, so wait until more than that has been heard.
    if (this.silent && buf.length <= SILENT_JUNK) return 'wait';
    for (let k = 0; k <= maxK; k++) {
      const B = buf.slice(k);
      let waiting = false;
      if (d.startsWith(B, p)) return { s: p, k };
      for (const s of back) {
        if (d.startsWith(B, s)) { if (s + B.length > p) return { s, k }; waiting = true; }
      }
      if (this.resync) {
        for (let j = 1; j < SKIP_NEED.length && p + j < this.end; j++) {
          const s = p + j, n = Math.min(SKIP_NEED[j], this.end - s);
          if (d.startsWith(B, s)) { if (B.length >= n) return { s, k }; waiting = true; }
          else if (B.length < n && d.startsWith(B.slice(0, this.end - s), s)) waiting = true;
        }
      }
      // Something still fits with less ignored: wait for more rather than settle for a weaker reading.
      if (waiting) return 'wait';
      if (!this.resync) return 'fail';
    }
    return 'fail';
  };
  /** Marks a position as missed (a hint was asked for) without input. */
  Matcher.prototype.giveUp = function () {
    if (this.done()) return null;
    const e = this._err('?'); this.buf = ''; return e;
  };
  Matcher.prototype.feed = function (str) {
    const ev = [];
    for (const ch of String(str)) {
      if (this.done()) break;
      if (!this.recovering) {
        if (this.grace > 0) this.grace--;
        if (ch === this.d[this.pos]) { ev.push({ t: 'ok', pos: this.pos }); this.pos++; }
        else if (this.resync) { this.recovering = true; this.silent = true; this.inGrace = this.grace > 0; this.buf = ch; } // wait and see
        else { ev.push(this._err(ch)); if (this.dropAfterError && !this.resync) break; }
        continue;
      }
      this.buf += ch;
      let r = this._recover();
      if (!this.resync) {
        // What looked like going back a few digits didn't continue: forget the start of it and try what came after
        // (a stray digit, then the right one, must not count against the right one).
        for (let k = 1; r === 'fail' && k < this.buf.length; k++) {
          const whole = this.buf; this.buf = whole.slice(k); r = this._recover();
          if (r === 'fail') this.buf = whole;
        }
      }
      if (r === 'wait') continue;
      if (r === 'fail') {
        if (this.resync) {
          const silent = this.silent, first = this.buf[0];
          // Nothing fits: count the slip, then start looking again from the latest digit.
          ev.push(this._err(silent ? first : ch)); this.buf = '';
          if (silent && first !== ch) { this.buf = ch; if (this._recover() === 'fail') this.buf = ''; }
          continue;
        }
        ev.push(this._err(ch)); if (this.dropAfterError) break; continue;
      }
      const B = this.buf.slice(r.k), from = r.s, p = this.pos, to = Math.min(from + B.length, this.end);
      const skipped = Math.max(0, from - p), silent = this.silent, slips = [];
      // Just after a jump, going back over it is expected: not a slip. Otherwise the odd digit was one.
      if (silent && !(this.inGrace && from < p)) { this._miss(p, this.buf[0], true); slips.push(p); }
      for (let q = p + 1; q < from; q++) { this._miss(q, q - p < r.k ? this.buf[q - p] : '?', silent); if (silent) slips.push(q); }
      ev.push({ t: 'resume', pos: p, from, skipped, silent, slips });
      for (let q = Math.max(p, from); q < to; q++) if (q >= from) ev.push({ t: 'ok', pos: q });
      this.pos = to; this.recovering = false; this.silent = false; this.inGrace = false; this.buf = '';
      if (skipped) this.grace = 8;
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
  function lessonSteps(start, end, joinFrom) {
    const steps = [{ kind: 'look', a: start === 1 ? 0 : start, b: end }];
    steps.push({ kind: 'copy', a: start, b: end, vis: 'faint' });
    steps.push({ kind: 'fade', a: start, b: end, vis: 'alt' });
    steps.push({ kind: 'recall', a: start === 1 ? 0 : start, b: end, vis: 'hidden', strict: true });
    if (start > 1) steps.push({ kind: 'join', a: joinFrom != null ? joinFrom : start <= 11 ? 0 : start - 10, b: end, vis: 'hidden', strict: true });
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
    for (let k = 0; segs.length < n; k++) {
      const s = 1 + Math.floor(rand() * span);
      if (used.has(s) && used.size < span && k < n * 50) continue; // repeat a place only when there are too few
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

  /* ---------- phrases and memory hints ---------- */
  const NUMWORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const FAMOUS = {
    '007': 'James Bond', '101': 'the room in 1984', '123': 'one, two, three', '314': 'π itself!', '360': 'degrees in a circle',
    '365': 'days in a year', '404': 'page not found', '666': 'the number of the beast', '747': 'the jumbo jet', '777': 'lucky sevens',
    '911': 'the emergency number', '999': 'three 9s', '1001': 'Arabian nights', '1024': '2 to the 10th', '1066': 'the Battle of Hastings',
    '1492': 'Columbus sailed the ocean blue', '1729': 'the taxicab number', '1776': 'American independence', '1789': 'the French Revolution',
    '1815': 'Waterloo', '1914': 'the First World War began', '1945': 'the Second World War ended', '1969': 'the Moon landing',
    '2001': 'a space odyssey', '2048': '2 to the 11th', '4096': '2 to the 12th', '8086': 'the Intel chip',
  };
  const SUP = { 2: '²', 3: '³' };
  function isPrime(v) { if (v < 2) return false; for (let k = 2; k * k <= v; k++) if (v % k === 0) return false; return true; }
  const rev = (s) => s.split('').reverse().join('');
  const allSame = (s) => /^(\d)\1*$/.test(s);
  /** The same string with one character moved: describes how to get `s` from `t`, or null. */
  function oneMove(t, s) {
    if (t.length !== s.length || t === s) return null;
    for (let i = 0; i + 1 < t.length; i++) { // neighbours swapped
      if (t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2) === s) return `with ${t[i]} and ${t[i + 1]} swapped`;
    }
    for (let i = 0; i < t.length; i++) {
      const rest = t.slice(0, i) + t.slice(i + 1);
      for (let j = 0; j < t.length; j++) {
        if (rest.slice(0, j) + t[i] + rest.slice(j) !== s) continue;
        return `with the ${t[i]} moved ${j === t.length - 1 ? 'to the end' : j === 0 ? 'to the front' : `between ${s[j - 1]} and ${s[j + 1]}`}`;
      }
    }
    return null;
  }
  /**
   * Ways to remember a short string of digits, best first: [{score, text, a, b}] where [a, b) is the part it covers.
   * Looks for repeats, mirrors, counting runs, doubling, shuffles of a neat sequence, sums and products
   * between neighbouring digits, squares, years, famous numbers and primes.
   */
  function describe(s) {
    const n = s.length, d = s.split('').map(Number), out = [];
    const add = (score, text, a, b) => out.push({ score, text, a: a || 0, b: b == null ? n : b });
    // the same digit
    if (n >= 2 && allSame(s)) add(n === 2 ? 1.2 : n === 3 ? 2.6 : 2 + n * 2, n === 2 ? `double ${s[0]}` : `${NUMWORD[n] || n} ${s[0]}s in a row`);
    else {
      for (const m of s.matchAll(/(\d)\1+/g)) add(m[0].length >= 3 ? 2.6 : 1.2, `${m[0].length === 2 ? 'double' : m[0].length === 3 ? 'triple' : NUMWORD[m[0].length] + ' times'} ${m[1]}`, m.index, m.index + m[0].length);
      // mirrors
      if (n >= 3 && s === rev(s)) add(n === 3 ? 2 : 3 + (n - 4) * 0.8, `${s} reads the same both ways`);
      else {
        let found = false;
        for (let len = n - 1; len >= 3 && !found; len--) {
          for (let i = 0; i + len <= n; i++) {
            const t = s.substr(i, len);
            if (t === rev(t) && !allSame(t)) { add(1.4 + (len - 3) * 0.7, `${t} reads the same both ways`, i, i + len); found = true; break; }
          }
        }
      }
      // a repeated block
      let rep = false;
      for (let len = Math.floor(n / 2); len >= 2 && !rep; len--) {
        for (let i = 0; i + 2 * len <= n; i++) {
          const t = s.substr(i, len), j = s.indexOf(t, i + len);
          if (j >= 0 && !allSame(t)) { add(1.4 + len * 0.6, j === i + len ? `${t}, ${t} again` : `${t} comes twice`, i, j + len); rep = true; break; }
        }
      }
    }
    // counting up or down (in 1s or 2s), and doubling
    for (let i = 0; i + 2 < n; i++) {
      const k = d[i + 1] - d[i];
      if (!k || Math.abs(k) > 2) continue;
      let j = i + 1; while (j + 1 < n && d[j + 1] - d[j] === k) j++;
      if (j - i >= 2 && (i === 0 || d[i] - d[i - 1] !== k)) add(j - i >= 3 ? 3.4 : 2.1, `${s.slice(i, j + 1).split('').join(', ')}: counting ${k > 0 ? 'up' : 'down'}${Math.abs(k) === 2 ? ' in 2s' : ''}`, i, j + 1);
    }
    for (let i = 0; i + 2 < n; i++) {
      if (!(d[i] > 0 && d[i + 1] === 2 * d[i] && d[i + 2] === 2 * d[i + 1]) && !(d[i + 2] > 0 && d[i + 1] === 2 * d[i + 2] && d[i] === 2 * d[i + 1])) continue;
      let j = i + 2; while (j + 1 < n && (d[j + 1] === 2 * d[j] || 2 * d[j + 1] === d[j]) && d[j + 1]) j++;
      add(j - i >= 3 ? 3.4 : 2.3, `${s.slice(i, j + 1).split('').join(', ')}: ${d[i + 1] > d[i] ? 'doubling' : 'halving'}`, i, j + 1);
      i = j;
    }
    // a neat sequence, shuffled (8214 is 8421 with the 4 moved to the end)
    if (n >= 3 && n <= 6 && new Set(s).size === n) {
      const asc = s.split('').sort().join(''), desc = rev(asc);
      const neat = (+asc[n - 1] - +asc[0] === n - 1) || ['124', '248', '1248'].includes(asc);
      if (neat && s !== asc && s !== desc) {
        const first = d[0] > d[n - 1] ? [desc, asc] : [asc, desc];
        let txt = null;
        for (const t of first) { const mv = oneMove(t, s); if (mv) { txt = `like ${t}, ${mv}`; break; } }
        add(txt ? (n === 3 ? 2 : 2.8) : 1.4, txt || `the digits ${asc.split('').join(', ')}, shuffled`);
      }
    }
    // sums and products between neighbours: 5 1 3 2 -> 5+1 = 3×2 and 5×1 = 3+2
    const ops = (a, b) => {
      const r = a > 0 && b > 0 ? [[a + b, `${a}+${b}`]] : [];
      if (a > 1 && b > 1) r.push([a * b, `${a}×${b}`]);
      if (a > b && b > 0) r.push([a - b, `${a}−${b}`]);
      return r;
    };
    const pairOps = (a, b) => {
      const r = a > 0 && b > 0 ? [[a + b, `${a}+${b}`, false]] : [];
      if (a > 0 && b > 0) r.push([a * b, `${a}×${b}`, a === 1 || b === 1]);
      if (a > b && b > 0) r.push([a - b, `${a}−${b}`, false]);
      return r;
    };
    for (let i = 0; i + 3 < n; i++) {
      const [a, b, c, e] = d.slice(i, i + 4);
      if ((a === c && b === e) || (a === e && b === c)) continue; // the same pair again: nothing to remember
      const eq = [];
      pairOps(a, b).forEach(([x, tx, wx]) => pairOps(c, e).forEach(([y, ty, wy]) => { if (x === y) eq.push({ t: `${tx} = ${ty}`, weak: wx && wy }); }));
      eq.sort((p, q) => p.weak - q.weak);
      if (!eq.length) continue;
      const txt = eq.slice(0, 2).map((q) => q.t).join(' and '), minus = txt.includes('−');
      if (eq.length >= 2) add(eq[0].weak ? 2.4 : minus ? 2.6 : 3.4, txt, i, i + 4);
      else add(eq[0].weak ? 1.2 : minus ? 1.9 : 2.4, eq[0].t, i, i + 4);
    }
    for (let i = 0; i + 2 < n; i++) {
      const a = d[i], b = d[i + 1], rest = s.slice(i + 2);
      let hit = null;
      for (const [v, t] of ops(a, b)) { if (v > 0 && rest.startsWith(String(v)) && (v > 9 || t.includes('×') || t.includes('+'))) { hit = [v, t]; break; } }
      if (!hit && b > 0 && a === b + d[i + 2] && d[i + 2] > 0) hit = [a, `${b}+${d[i + 2]}`, true];
      if (hit) {
        const len = hit[2] ? 3 : 2 + String(hit[0]).length;
        add(hit[1].includes('×') ? 2.4 : 1.8, hit[2] ? `${a} = ${hit[1]}` : `${hit[1]} = ${hit[0]}`, i, i + len);
      }
      if (a >= 2 && rest.length >= 1 && (s.slice(i + 1).startsWith(String(a * a)))) add(a * a > 9 ? 2.5 : 2, `${a}, then ${a * a}: ${a} squared`, i, i + 1 + String(a * a).length);
    }
    // only a few different digits (693993: only 3s, 6s and 9s, all multiples of 3)
    const ds = [...new Set(s)].sort();
    if (n >= 5 && ds.length <= 3 && !allSame(s)) {
      const v = ds.map(Number);
      const note = v.every((x) => x % 2 === 0) ? ', all even' : v.every((x) => x % 2) ? ', all odd' : v.every((x) => x % 3 === 0 && x) ? ', all multiples of 3' : '';
      add(2.4 + (n - ds.length - 2) * 1.6 + (note ? 0.6 : 0), `only ${ds.slice(0, -1).join('s, ')}s and ${ds[ds.length - 1]}s${note}`);
    }
    // the whole phrase as a number
    if (n >= 2 && s[0] !== '0') {
      const v = +s;
      if (FAMOUS[s]) add(3.6, `${s}: ${FAMOUS[s]}`);
      else if (n === 4 && v >= 1000 && v <= 2099) add(v >= 1900 && v <= 2030 ? 2.6 : 1.7, `the year ${s}`);
      if (v >= 16 && (v & (v - 1)) === 0 && !FAMOUS[s]) add(3, `${s} is 2 to the ${Math.log2(v)}th`);
      for (const p of [2, 3]) {
        const r = Math.round(Math.pow(v, 1 / p));
        if (v >= 16 && Math.pow(r, p) === v) add(n >= 4 ? 2.6 : n === 3 ? 2 : 1.3, `${s} is ${r}${SUP[p]}`);
      }
      if (n >= 3 && n <= 7 && isPrime(v)) add(0.9, `${s} is a prime number`);
    }
    if (s[0] === '0') add(0.5, 'starts with a 0');
    if (s[n - 1] === '0') add(0.5, 'ends with a 0');
    const seen = new Set();
    return out.sort((x, y) => y.score - x.score).filter((h) => !seen.has(h.text) && seen.add(h.text));
  }
  // The chosen length is the natural rhythm; other lengths need a strong pattern or a zero at an edge to win.
  const BASES = {
    4: { 2: -2.6, 3: 0.9, 4: 3, 5: 1.1, 6: -0.6, 7: -2.2 },
    5: { 2: -3.2, 3: -0.8, 4: 1.3, 5: 3, 6: 1.1, 7: -0.6, 8: -2.2 },
    6: { 2: -3.6, 3: -1.8, 4: -0.2, 5: 1.3, 6: 3, 7: 1.1, 8: -0.6, 9: -2.2 },
  };
  const STRONG = 2.5;
  /** How good a string of digits is as one phrase, for phrases of about `target` digits. */
  function phraseScore(s, target) {
    let v = BASES[target || 4][s.length];
    if (v == null) return -Infinity;
    describe(s).filter((h) => h.score >= STRONG).slice(0, 2).forEach((h, k) => { v += (k ? 0.3 : 1) * 1.6 * (h.score - 1.5) * Math.pow((h.b - h.a) / s.length, 1.5); });
    if (s[0] === '0') v += 1.3;
    if (s[s.length - 1] === '0') v += 1.3;
    return v;
  }
  /** Cutting between two equal digits breaks a double; cutting a run of three or more breaks the pattern outright. */
  function cutCost(D, i) {
    if (i <= 0 || D[i - 1] !== D[i]) return 0;
    return D[i - 2] === D[i] || D[i + 1] === D[i] ? 6 : 0.6;
  }
  /**
   * Splits the decimals into phrases (best total score); returns their lengths as a string like "4434…".
   * opts.target: the usual phrase length (4, 5 or 6). opts.block: if set (e.g. 50), no phrase crosses a multiple
   * of it, so #50, #100, #150… always end a phrase.
   */
  function segment(decimals, opts) {
    const target = (opts && opts.target) || 4, block = (opts && opts.block) || 0, table = BASES[target];
    const lens = Object.keys(table).map(Number);
    const N = decimals.length, best = new Float64Array(N + 1).fill(-Infinity), from = new Int32Array(N + 1);
    best[0] = 0;
    for (let i = 1; i <= N; i++) {
      for (const L of lens) {
        if (L > i || best[i - L] === -Infinity) continue;
        if (block && Math.floor((i - L) / block) !== Math.floor((i - 1) / block)) continue;
        const v = best[i - L] + phraseScore(decimals.slice(i - L, i), target) - cutCost(decimals, i - L);
        if (v > best[i]) { best[i] = v; from[i] = i - L; }
      }
    }
    const out = [];
    for (let i = N; i > 0; i = from[i]) out.push(i - from[i]);
    return out.reverse().join('');
  }
  /** Fixed-length groups, restarting at every multiple of `block` (if set). */
  function fixedLens(n, block, total) {
    let out = '';
    for (let p = 0; p < total;) {
      const stop = block ? Math.min(total, (Math.floor(p / block) + 1) * block) : total;
      const L = Math.min(n, stop - p); out += String(L); p += L;
    }
    return out;
  }
  /** Phrase lookups from the lengths string: starts are π positions (decimal 1 is the first digit after the point). */
  function makePhrases(lens, cuts) {
    let starts = [1];
    for (const ch of lens) starts.push(starts[starts.length - 1] + +ch);
    const last = starts[starts.length - 1];
    if (cuts) { // the person's own changes: {position: true} starts a phrase there, {position: false} joins it to the one before
      const set = new Set(starts);
      Object.keys(cuts).forEach((k) => { const p = +k; if (p <= 1 || p >= last) return; if (cuts[k]) set.add(p); else set.delete(p); });
      starts = [...set].sort((x, y) => x - y);
    }
    const startSet = new Set(starts);
    function at(p) { // index of the phrase holding position p (p >= 1)
      let lo = 0, hi = starts.length - 2;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= p) lo = mid; else hi = mid - 1; }
      return lo;
    }
    return { starts, isStart: (p) => startSet.has(p), at, bounds: (k) => [starts[k], starts[k + 1]], count: starts.length - 1 };
  }
  /** The next lesson: from just after `learned` to the end of whole phrases, about `perDay` digits. */
  function nextLesson(learned, perDay, ph, max) {
    const start = learned + 1;
    if (start >= max) return { start, end: start };
    let k = ph.at(start), end = ph.bounds(k)[1];
    while (end - start < perDay - 1 && k + 1 < ph.count) { k++; end = ph.bounds(k)[1]; }
    return { start, end: Math.min(end, max) };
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

  const api = { wordsToDigits, pickAlternative, Matcher, dayKey, addDays, streak, nextChunk, lessonSteps, weakList, weakSegments,
    spotSegments, blankSegments, checkPlan, describe, phraseScore, segment, fixedLens, makePhrases, nextLesson, updateWeak, nextMilestone, prevMilestone, findAll, FULL_CHECK_MAX, MILESTONES };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.PiCore = api;
})(this);
