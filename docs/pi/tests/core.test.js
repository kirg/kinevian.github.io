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
