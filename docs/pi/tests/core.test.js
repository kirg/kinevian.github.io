// Run: node --test docs/pi/tests
const test = require('node:test');
const assert = require('node:assert');
const PI = require('../../../pi/js/digits.js');
const C = require('../../../pi/js/core.js');

test('digits: 10,000 decimals with known landmarks', () => {
  assert.strictEqual(PI.length, 10001);
  assert.ok(PI.startsWith('3141592653589793238462643383279502884197169399375105820974944592'));
  assert.strictEqual(PI.slice(762, 768), '999999'); // Feynman point: decimals 762-767
  assert.strictEqual(PI.slice(-10), '5256375678'); // decimals 9991-10000
  assert.match(PI, /^\d+$/);
});

test('wordsToDigits', () => {
  const w = C.wordsToDigits;
  assert.strictEqual(w('three point one four one five nine'), '314159');
  assert.strictEqual(w('3.14159 26535'), '31415926535');
  assert.strictEqual(w('Two six five three five'), '26535');
  assert.strictEqual(w('for to ate oh won'), '42801');
  assert.strictEqual(w('fourteen fifteen ninety-two'), '141592');
  assert.strictEqual(w('twenty six'), '26');
  assert.strictEqual(w('ninety'), '90');
  assert.strictEqual(w('double five triple nine'), '55999');
  assert.strictEqual(w('two hundred sixty five'), '265');
  assert.strictEqual(w('one hundred and five'), '105');
  assert.strictEqual(w('three hundred'), '300');
  assert.strictEqual(w('1,592 653'), '1592653');
  assert.strictEqual(w('um pi is'), '');
});

function run(m, s) { return m.feed(s); }

test('matcher: clean run', () => {
  const m = new C.Matcher(PI, 0, { end: 6 });
  const ev = run(m, '3141599');
  assert.strictEqual(ev.filter((e) => e.t === 'ok').length, 6);
  assert.ok(m.done());
  assert.strictEqual(m.mistakes.length, 0);
});

test('matcher: mistake then the right digit (keypad)', () => {
  const m = new C.Matcher(PI, 0);
  run(m, '3147');
  assert.strictEqual(m.pos, 3);
  assert.deepStrictEqual(m.mistakes, [{ pos: 3, heard: '7', expected: '1' }]);
  run(m, '8'); // wrong again: still one mistake at this position, two tries
  assert.strictEqual(m.mistakes.length, 1);
  assert.strictEqual(m.tries[3], 2);
  run(m, '159');
  assert.strictEqual(m.pos, 6);
});

test('matcher: voice drops the rest of a batch after a mistake', () => {
  const m = new C.Matcher(PI, 0, { dropAfterError: true, lookback: 12 });
  run(m, '314199999');
  assert.strictEqual(m.pos, 4);
  assert.strictEqual(m.mistakes.length, 1);
  run(m, '5926');
  assert.strictEqual(m.pos, 8);
});

test('matcher: resuming by repeating a few digits before the mistake', () => {
  const m = new C.Matcher(PI, 0, { dropAfterError: true, lookback: 12 });
  run(m, '3141592657'); // mistake at index 9 (expected 3)
  assert.strictEqual(m.pos, 9);
  const ev = run(m, '265358');
  assert.ok(ev.some((e) => e.t === 'resume' && e.from === 6));
  assert.strictEqual(m.pos, 12);
  assert.strictEqual(m.mistakes.length, 1);
});

test('matcher: starting over from the beginning after a mistake', () => {
  const m = new C.Matcher(PI, 0, { dropAfterError: true, lookback: 12 });
  run(m, '31415926535897');
  run(m, '1'); // wrong at 14 (expected 9)
  run(m, '3141592653589793');
  assert.strictEqual(m.pos, 16);
});

test('matcher: replay that goes wrong is another mistake', () => {
  const m = new C.Matcher(PI, 0, { lookback: 12 });
  run(m, '31415');
  run(m, '0'); // wrong at 5 (expected 9)
  run(m, '4');  // could be a replay of index 2..
  assert.strictEqual(m.recovering, true);
  run(m, '7');  // "47" is nowhere nearby -> another try
  assert.strictEqual(m.tries[5], 2);
  run(m, '9');
  assert.strictEqual(m.pos, 6);
});

test('matcher: segment start and end', () => {
  const m = new C.Matcher(PI, 10, { end: 15 });
  run(m, PI.slice(10, 20));
  assert.strictEqual(m.pos, 15);
  assert.ok(m.done());
});

test('matcher: hint counts as a mistake', () => {
  const m = new C.Matcher(PI, 0);
  m.giveUp();
  assert.strictEqual(m.mistakes.length, 1);
  run(m, '3');
  assert.strictEqual(m.pos, 1);
});

test('days and streaks', () => {
  assert.strictEqual(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(C.addDays('2026-03-01', -1), '2026-02-28');
  const days = { '2026-12-03': { learned: 5 }, '2026-12-04': { check: {} }, '2026-12-05': {} };
  assert.strictEqual(C.streak(days, '2026-12-05'), 2); // today not done yet: count up to yesterday
  days['2026-12-05'].learned = 5;
  assert.strictEqual(C.streak(days, '2026-12-05'), 3);
  assert.strictEqual(C.streak({}, '2026-12-05'), 0);
});

test('lessons', () => {
  assert.deepStrictEqual(C.nextChunk(0, 5, PI.length), { start: 1, end: 6 });
  const first = C.lessonSteps(1, 6).map((s) => s.kind);
  assert.deepStrictEqual(first, ['look', 'copy', 'fade', 'recall']);
  const later = C.lessonSteps(36, 41);
  assert.deepStrictEqual(later.map((s) => s.kind), ['look', 'copy', 'fade', 'recall', 'join']);
  assert.strictEqual(later[4].a, 26);
  assert.strictEqual(C.lessonSteps(6, 11)[4].a, 0);
});

test('check plan', () => {
  assert.deepStrictEqual(C.checkPlan(35, {}), [{ start: 0, end: 36, label: 'From the start' }]);
  let r = 0; const rand = () => (r = (r + 0.37) % 1);
  const plan = C.checkPlan(400, { 120: 4, 900: 9 }, rand);
  assert.strictEqual(plan.length, 5); // 3 spot checks, 1 weak spot (900 is not learned yet), latest 30
  assert.deepStrictEqual(plan[plan.length - 1], { start: 371, end: 401, label: 'Your latest 30' });
  plan.forEach((s) => { assert.ok(s.start >= 1 && s.end <= 401 && s.end > s.start); });
});

test('weak spots', () => {
  let w = C.updateWeak({}, [[0, 50]], [12, 30]);
  assert.deepStrictEqual(w, { 12: 2, 30: 2 });
  w = C.updateWeak(w, [[0, 20]], []);
  assert.deepStrictEqual(w, { 12: 1, 30: 2 });
  w = C.updateWeak(w, [[0, 50]], []);
  assert.deepStrictEqual(w, { 30: 1 });
  assert.deepStrictEqual(C.weakList({ 3: 1, 9: 5, 40: 2 }, 30), [9, 3]);
});

test('find', () => {
  assert.deepStrictEqual(C.findAll(PI, '999999', 5), [762]);
  assert.strictEqual(C.findAll(PI, '14159')[0], 1);
});

test('fill in the blanks', () => {
  let r = 0; const rand = () => (r = (r + 0.61) % 1);
  const segs = C.blankSegments(30, 5, rand);
  assert.strictEqual(segs.length, 5);
  segs.forEach((g) => {
    assert.ok(g.start >= 1 && g.end <= 31 && g.end - g.start === 15);
    assert.strictEqual(g.blanks.length, 4);
    assert.strictEqual(new Set(g.blanks).size, 4);
    g.blanks.forEach((p) => assert.ok(p >= g.start && p < g.end));
  });
  assert.deepStrictEqual(C.blankSegments(3, 5, rand), []);
  assert.strictEqual(C.blankSegments(6, 1, rand)[0].end, 7);
  // the missing digits are checked as their own little sequence
  const g = segs[0], m = new C.Matcher(g.blanks.map((p) => PI[p]).join(''), 0);
  m.feed(g.blanks.map((p) => PI[p]).join(''));
  assert.ok(m.done());
});

test('memory hints', () => {
  const t = (s) => C.describe(s).map((h) => h.text);
  assert.ok(t('8214').includes('like 8421, with the 4 moved to the end'));
  assert.ok(t('5132').includes('5+1 = 3×2 and 5×1 = 3+2'));
  assert.ok(t('693993').includes('only 3s, 6s and 9s, all multiples of 3'));
  assert.ok(t('693993').includes('93 comes twice'));
  assert.ok(t('3993').includes('3993 reads the same both ways'));
  assert.ok(t('999999').includes('six 9s in a row'));
  assert.ok(t('1971').includes('the year 1971'));
  assert.ok(t('1234').some((x) => x.includes('counting up')));
  assert.ok(t('8421').some((x) => x.includes('halving')));
  assert.ok(t('3981').some((x) => x.includes('9 is 3 squared') || x.includes('3 squared')));
  assert.ok(t('1024').some((x) => x.includes('2 to the 10th')));
  assert.ok(t('7510').includes('ends with a 0'));
  assert.ok(!t('3993').some((x) => x.includes('9+3')), 'no trivial commuted pairs');
});

test('phrases', () => {
  const P = require('../../../pi/js/phrases.js');
  for (const k of ['p4', 'p4b', 'p5', 'p5b', 'p6', 'p6b']) {
    assert.match(P[k], /^[2-9]+$/, k);
    assert.strictEqual([...P[k]].reduce((n, c) => n + +c, 0), 10000, k);
    const t = +k[1], share = [...P[k]].filter((c) => +c === t).length / P[k].length;
    assert.ok(share > 0.6, `${k}: mostly ${t}-digit phrases (${share})`);
  }
  const ph = C.makePhrases(P.p4b);
  const at = (p) => PI.slice(...ph.bounds(ph.at(p)));
  assert.strictEqual(at(1), '1415');
  assert.strictEqual(at(41), '693993');
  assert.strictEqual(at(101), '8214');
  assert.strictEqual(at(110), '5132');
  assert.strictEqual(at(762), '999999'); // the Feynman point stays whole
  for (let m = 51; m < 10000; m += 50) assert.ok(ph.isStart(m), `a phrase starts at #${m}`);
  const free = C.makePhrases(P.p4);
  assert.ok(!Array.from({ length: 199 }, (_, k) => 51 + 50 * k).every((m) => free.isStart(m)), 'without the option, phrases may cross #50');
  // the person's own cuts
  const mine = C.makePhrases(P.p4b, { 43: true, 5: false });
  assert.strictEqual(PI.slice(...mine.bounds(mine.at(41))), '69');
  assert.strictEqual(PI.slice(...mine.bounds(mine.at(43))), '3993');
  assert.strictEqual(PI.slice(...mine.bounds(mine.at(1))), '14159265');
  // lessons take whole phrases, about perDay digits
  assert.deepStrictEqual(C.nextLesson(0, 5, ph, PI.length), { start: 1, end: 5 });
  assert.deepStrictEqual(C.nextLesson(40, 5, ph, PI.length), { start: 41, end: 47 });
  assert.deepStrictEqual(C.nextLesson(40, 10, ph, PI.length), { start: 41, end: 51 });
  assert.deepStrictEqual(C.nextLesson(42, 5, ph, PI.length), { start: 43, end: 47 }); // finishes a phrase started earlier
});

test('fixed groups', () => {
  assert.strictEqual(C.fixedLens(5, 50, 100), '5'.repeat(20));
  assert.strictEqual(C.fixedLens(4, 50, 100), '444444444444' + '2' + '444444444444' + '2');
  assert.strictEqual(C.fixedLens(4, 0, 10), '442');
  const ph = C.makePhrases(C.fixedLens(3, 50, 10000));
  assert.ok(ph.isStart(51) && ph.isStart(4) && ph.isStart(49) && !ph.isStart(50));
});

test('matcher: a stray digit after a mistake does not spoil the right one (heard "2652-585")', () => {
  const m = new C.Matcher(PI, 0, { dropAfterError: true, lookback: 14 });
  m.feed('3141592652'); // mistake at #9: expected 3
  assert.strictEqual(m.pos, 9);
  const ev = m.feed('2'); // looks like going back to #6 ("2 6 5 …"), so it waits
  assert.ok(!ev.some((e) => e.t === 'err'));
  const ev2 = m.feed('3'); // "2 3" is no replay, but 3 is right at #9
  assert.ok(!ev2.some((e) => e.t === 'err'), JSON.stringify(ev2));
  assert.strictEqual(m.pos, 10);
  assert.strictEqual(m.mistakes.length, 1);
  m.feed('58979');
  assert.strictEqual(m.pos, 15);
});

test('matcher: a real second mistake after a failed replay is still caught', () => {
  const m = new C.Matcher(PI, 0, { lookback: 14 });
  m.feed('3141592652'); // mistake at #9
  m.feed('2');
  const ev = m.feed('7'); // "27": no replay, and 7 is wrong at #9
  assert.ok(ev.some((e) => e.t === 'err' && e.heard === '7'));
  assert.strictEqual(m.tries[9], 2);
});

test('picking the speech guess that fits pi', () => {
  const alts = ['3141592652585', '3141592653589', '3141592652'];
  assert.strictEqual(C.pickAlternative(alts, PI, 0), 1);
  assert.strictEqual(C.pickAlternative(['58979', '58989'], PI, 10), 0); // near #10
  assert.strictEqual(C.pickAlternative(['1', '1'], PI, 0), 0); // ties: the most confident
  assert.strictEqual(C.pickAlternative(['four', ''].map(C.wordsToDigits), PI, 2), 0);
});

/* ---------- resync (voice): following the person after a slip ---------- */
const V = (start, o) => new C.Matcher(PI, start || 0, Object.assign({ lookback: 14, resync: true }, o));
const errs = (ev) => ev.filter((e) => e.t === 'err');

test('resync: keeps going past a wrong digit (or one the recogniser garbled): a slip, no buzz', () => {
  const m = V();
  m.feed('3141592');
  assert.strictEqual(errs(m.feed('7')).length, 0); // #7 is 6: wait and see
  const ev = m.feed('5358979');
  assert.strictEqual(errs(ev).length, 0, JSON.stringify(ev));
  assert.ok(ev.some((e) => e.t === 'resume' && e.from === 8 && e.skipped === 1 && e.silent && e.slips[0] === 7));
  assert.strictEqual(m.pos, 15);
  assert.deepStrictEqual(m.mistakes, [{ pos: 7, heard: '7', expected: '6', slip: true }]);
  assert.ok(m.slipsAt.has(7) && !m.errorsAt.has(7));
});

test('resync: two wrong digits in a row, then carrying on', () => {
  const m = V();
  m.feed('3141592' + '00' + '358979');
  assert.strictEqual(m.pos, 15);
  assert.deepStrictEqual(m.mistakes.map((x) => [x.pos, x.heard, !!x.slip]), [[7, '0', true], [8, '0', true]]);
});

test('resync: going down a wrong path buzzes', () => {
  const m = V();
  m.feed('3141592');
  const ev = m.feed('777');
  assert.strictEqual(errs(ev).length, 1);
  assert.ok(m.errorsAt.has(7) && !m.slipsAt.has(7));
  assert.strictEqual(m.pos, 7);
  m.feed('6535');
  assert.strictEqual(m.pos, 11);
});

test('resync: correcting yourself ("7… 6") is a slip, no buzz', () => {
  const m = V();
  m.feed('3141592');
  const ev = m.feed('765358');
  assert.strictEqual(errs(ev).length, 0);
  assert.strictEqual(m.pos, 12);
  assert.ok(m.slipsAt.has(7));
});

test('resync: a digit the recogniser dropped', () => {
  const m = V();
  m.feed('31415926'); // then "5" is lost
  const ev = m.feed('358979');
  assert.strictEqual(errs(ev).length, 0);
  assert.strictEqual(m.pos, 15);
  assert.deepStrictEqual(m.mistakes.map((x) => x.pos), [8]);
});

test('resync: two digits lost needs more proof, then carries on', () => {
  const m = V();
  m.feed('314159265');
  m.feed('897'); // "3 5" lost; three digits are not enough proof to jump 2
  assert.strictEqual(m.recovering, true);
  m.feed('9');
  assert.strictEqual(m.pos, 15);
  assert.deepStrictEqual(m.mistakes.map((x) => x.pos), [9, 10]);
});

test('resync: going back a few digits after a buzz that came late is not a second mistake', () => {
  const m = V();
  m.feed('3141592' + '7' + '535'); // slip at #7, carried on to #11
  assert.strictEqual(m.pos, 11);
  const ev = m.feed('9265358979323');
  assert.strictEqual(errs(ev).length, 0, JSON.stringify(ev));
  assert.strictEqual(m.pos, 18);
  assert.deepStrictEqual(m.mistakes.map((x) => x.pos), [7]);
});

test('resync: a real mistake soon after a jump is still caught', () => {
  const m = V();
  m.feed('3141592' + '7' + '535'); // at #11, expects 8
  const ev = m.feed('000000');
  assert.ok(errs(ev).length >= 1);
  assert.ok(m.mistakes.some((x) => x.pos === 11));
});

test('resync: the old recoveries still work', () => {
  let m = V();
  m.feed('3141592657');
  assert.ok(m.feed('265358').some((e) => e.t === 'resume' && e.from === 6));
  assert.strictEqual(m.pos, 12);
  m = V();
  m.feed('31415926535897'); m.feed('1'); m.feed('3141592653589793');
  assert.strictEqual(m.pos, 16);
  m = V();
  m.feed('3141592652'); m.feed('2');
  assert.strictEqual(errs(m.feed('3')).length, 0);
  assert.strictEqual(m.pos, 10);
  m = V();
  m.feed('3141592657'); m.feed('3'); // said again: wait for a little more proof
  assert.strictEqual(m.pos, 9);
  m.feed('58');
  assert.strictEqual(m.pos, 12);
  assert.strictEqual(m.mistakes.length, 1);
});

test('resync: a wrong digit then nonsense counts tries', () => {
  const m = V();
  m.feed('31415');
  m.feed('0'); m.feed('0'); m.feed('0'); m.feed('0'); m.feed('0'); m.feed('0');
  assert.ok(m.tries[5] >= 2);
  m.feed('9');
  assert.strictEqual(m.pos, 6);
});

test('matcher: snapshot and restore', () => {
  const m = V();
  m.feed('3141592');
  const s = m.snapshot();
  m.feed('7535');
  assert.strictEqual(m.pos, 11);
  m.restore(s);
  assert.strictEqual(m.pos, 7);
  assert.strictEqual(m.mistakes.length, 0);
  assert.strictEqual(m.errorsAt.size, 0);
  m.feed('65358');
  assert.strictEqual(m.pos, 12);
});

test('spot checks: always as many rounds as asked, even with few digits learned', () => {
  for (let t = 0; t < 300; t++) {
    const segs = C.spotSegments(14, 5, 10);
    assert.strictEqual(segs.length, 5);
    assert.strictEqual(new Set(segs.map((g) => g.start)).size, 5); // 5 places to start from: all different
  }
  assert.strictEqual(C.spotSegments(10, 5, 10).length, 5); // only one place: it repeats
});
