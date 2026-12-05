/* Pi by Heart: screens and flow. State lives in localStorage; everything works offline. */
(function () {
  'use strict';
  const PI = window.PI_DIGITS, C = window.PiCore, S = window.PiSound, V = window.PiVoice;
  const KEY = 'pi-by-heart-v1';
  const DEFAULTS = {
    v: 3, learned: 0, perDay: 5, phrasing: 'p4', break50: true, cutsBy: {}, notes: {}, sound: true, tick: false, vibrate: true, colors: false,
    reveal: 'two', input: '', voiceLang: 'en-US', voiceLocal: false, theme: '', known: 0, days: {}, weak: {}, created: 0,
  };
  const LANGS = [['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-IN', 'English (India)'], ['en-AU', 'English (Australia)'],
    ['en-CA', 'English (Canada)'], ['en-IE', 'English (Ireland)'], ['en-NZ', 'English (New Zealand)'], ['en-ZA', 'English (South Africa)']];

  /* ---------- state ---------- */
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
    const was = s.v || 1;
    s = Object.assign({}, DEFAULTS, s);
    if (was < 2 && s.group === 5) s.group = 0; // phrases replace fixed groups of five
    if (was < 3) { // one setting for phrases or fixed groups; phrase edits kept per style
      s.phrasing = s.group ? 'f' + s.group : 'p4';
      if (s.cuts && Object.keys(s.cuts).length) s.cutsBy = { p4: s.cuts };
      delete s.cuts; delete s.group;
    }
    if (!s.created) s.created = Date.now();
    if (s.best != null) { s.known = Math.max(s.known || 0, s.best); delete s.best; }
    if (s.known > s.learned) s.learned = s.known;
    return s;
  }
  let st = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { toast('Could not save progress on this device.'); } }
  function applySettings() {
    S.enabled = st.sound; S.vibrate = st.vibrate;
    if (st.theme) document.documentElement.dataset.theme = st.theme; else delete document.documentElement.dataset.theme;
  }
  applySettings();
  /* phrases: the decimals cut into short, memorable pieces (pi/js/phrases.js), plus the person's own cuts */
  // st.phrasing: 'p4'/'p5'/'p6' = phrases of about that many digits, 'f3'…'f6' = fixed groups.
  // st.break50: a phrase always ends at #50, #100, #150…  st.cutsBy[style]: the person's own breaks for that style.
  let DEF_PH = null, PH = null;
  function baseLens() {
    const n = +st.phrasing.slice(1);
    if (st.phrasing[0] === 'f') return C.fixedLens(n, st.break50 ? 50 : 0, PI.length - 1);
    return window.PI_PHRASES['p' + n + (st.break50 ? 'b' : '')];
  }
  const myCuts = () => st.cutsBy[st.phrasing] || (st.cutsBy[st.phrasing] = {});
  function rebuildPhrases() { const base = baseLens(); DEF_PH = C.makePhrases(base); PH = C.makePhrases(base, st.cutsBy[st.phrasing]); }
  /** Starts a phrase before digit i, or (if one starts there) joins it to the phrase before. Remembered for this style. */
  function toggleCut(i) {
    if (i <= 1 || i >= PI.length) return;
    const cuts = myCuts(), want = !PH.isStart(i);
    if (want === DEF_PH.isStart(i)) delete cuts[i]; else cuts[i] = want;
    rebuildPhrases(); save();
  }
  rebuildPhrases();
  const nextLesson = () => C.nextLesson(st.learned, st.perDay, PH, PI.length);
  function joinFrom(start) { return start <= 11 ? 0 : PH.starts[Math.max(0, PH.at(start - 1) - 1)]; }
  /** Memory hints for a phrase: the person's own first, then the best automatic ones. */
  function hintTexts(p, q) {
    const auto = C.describe(PI.slice(p, q));
    let top = auto.filter((h) => h.score >= 1).slice(0, 2);
    if (!top.length) top = auto.slice(0, 1);
    return { note: st.notes[p] || '', auto: top.map((h) => h.text) };
  }
  /** One line of help for the phrase holding position i, shown after a mistake. */
  function hintLine(i) {
    if (i < 1) return '';
    const [p, q] = PH.bounds(PH.at(i)), h = hintTexts(p, q), t = h.note || h.auto[0];
    return t ? `💡 ${PI.slice(p, q)}: ${t}` : '';
  }
  const todayKey = () => C.dayKey();
  function day() { const k = todayKey(); return st.days[k] || (st.days[k] = {}); }

  /* ---------- small helpers ---------- */
  const app = document.getElementById('app');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, w, ws) => n + ' ' + (n === 1 ? w : (ws || w + 's'));
  const num = (n) => n.toLocaleString('en-US');
  const $ = (id) => document.getElementById(id);
  function gapBefore(i, a) { return i > a && i > 1 && PH.isStart(i); }
  const groupStart = (i) => i > 1 && PH.isStart(i);
  function dg(i, cls) { return `<span class="dg${st.colors ? ' c' + PI[i] : ''}${cls ? ' ' + cls : ''}">${PI[i]}</span>`; }
  /** Digits [a, b) with group gaps and the decimal point after the 3. */
  function digitsHTML(a, b, cls) {
    let h = '';
    for (let i = a; i < b; i++) {
      if (gapBefore(i, a)) h += '<span class="gap"> </span>';
      h += dg(i, cls ? cls(i) : '');
      if (i === 0) h += '<span class="dot">.</span>';
    }
    return h;
  }
  function posLabel(i) { return i === 0 ? 'the 3' : 'digit #' + num(i); }
  function fmtTime(ms) { const s = Math.round(ms / 1000); return s < 60 ? s + 's' : Math.floor(s / 60) + 'm ' + (s % 60 ? (s % 60) + 's' : ''); }
  let toastTimer = null;
  function toast(msg, action) {
    let t = $('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = esc(msg) + (action ? ` <button class="link" data-act="${action.act}">${esc(action.label)}</button>` : '');
    t.classList.add('on'); clearTimeout(toastTimer);
    if (!action) toastTimer = setTimeout(() => t.classList.remove('on'), 3200);
  }

  const ICONS = {
    today: '<path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
    challenges: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    recite: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    digits: '<path d="M5 7h14M9 7v11M15 7v8.5c0 1.5.8 2.5 2.5 2.5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
  const TABS = [['today', 'Today'], ['challenges', 'Challenges'], ['recite', 'Recite'], ['digits', 'Digits'], ['settings', 'Settings']];
  function page(tab, body) {
    return `<div class="shell has-nav"><main id="main" tabindex="-1">${body}</main></div>
      <nav class="tabbar" aria-label="Sections">${TABS.map(([k, l]) => `<a class="tab${k === tab ? ' on' : ''}" href="#/${k}"${k === tab ? ' aria-current="page"' : ''}>${icon(k)}<span>${l}</span></a>`).join('')}</nav>`;
  }
  function focusPage(title, body, extra) {
    return `<div class="shell focus"><header class="top"><button class="icon-btn" data-act="close" aria-label="Close">✕</button>
      <div class="ftitle">${title}</div><div class="fextra">${extra || ''}</div></header><main id="main" tabindex="-1">${body}</main></div>`;
  }
  function keypad(opts) {
    opts = opts || {};
    const k = (d) => `<button class="key" data-key="${d}">${d}</button>`;
    return `<div class="keypad" role="group" aria-label="Digits">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k).join('')}
      ${opts.hint ? '<button class="key fn" data-act="hint">Hint</button>' : '<span></span>'}${k(0)}${opts.right || '<span></span>'}</div>`;
  }
  function voiceButtons(act) {
    if (!V.supported) return `<button class="btn primary" data-act="${act}" data-input="keys">⌨️ Type it</button>`;
    const v = st.input !== 'keys';
    return `<div class="row2"><button class="btn${v ? ' primary' : ''}" data-act="${act}" data-input="voice">🎤 Say it</button>
      <button class="btn${v ? '' : ' primary'}" data-act="${act}" data-input="keys">⌨️ Type it</button></div>`;
  }

  /* ---------- routing ---------- */
  let session = null;
  function route() { return (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0]; }
  function go(r) { if (route() === r) render(); else location.hash = '#/' + r; }
  function render() {
    const r = route();
    if (session && session.type !== 'result' && r !== session.type) endSession();
    if ((r === 'learn' || r === 'run') && (!session || session.type !== r)) { go('today'); return; }
    if (r === 'result' && (!session || session.type !== 'result')) { go('today'); return; }
    const v = VIEWS[r] || VIEWS.today;
    app.innerHTML = v();
    if (v.after) v.after();
    const m = $('main'); if (m) m.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function endSession() { V.stop(); releaseWake(); if (session && session.type !== 'result') session = null; }

  /* ---------- Today ---------- */
  /** Digits up to the learning mark: the known part (PR) plain, the part still being learned marked. */
  function levelStrip(K, L) {
    const cls = (i) => (i > K ? 'ln' : '');
    if (L <= 60) return `<div class="strip">${digitsHTML(0, L + 1, cls)}</div>`;
    return `<div class="strip">${digitsHTML(0, 1)}<span class="dg muted">…</span>${digitsHTML(L - 39, L + 1, cls)}</div>`;
  }
  function levelHero() {
    const K = st.known, L = st.learned, streak = C.streak(st.days, todayKey());
    const nextM = C.nextMilestone(K), scale = Math.max(C.nextMilestone(L) || L, 1);
    return `<section class="card hero"><div class="pr-row">
        <div><div class="pr-label">Your PR</div><div class="big" id="pr">${num(K)}</div>
          <div class="small muted">${K === 1 ? 'digit' : 'digits'} recited from 3.14… without a mistake</div></div>
        <div class="learn-box"><div class="pr-label">Learning to</div><div class="mid" id="lmark">#${num(L)}</div>
          <div class="small muted">${L > K ? plural(L - K, 'digit') + ' to lock in' : L ? 'all locked in' : 'nothing yet'}</div></div></div>
      ${levelStrip(K, L)}
      <div class="lvbar" aria-hidden="true"><i class="k" style="width:${(100 * K / scale).toFixed(1)}%"></i><i class="l" style="width:${(100 * (L - K) / scale).toFixed(1)}%"></i></div>
      <div class="stats"><span><i class="lkey k"></i>Known (PR)</span><span><i class="lkey l"></i>Learning</span><span>🔥 ${plural(streak, 'day')}</span>${nextM ? `<span>Next PR goal: ${num(nextM)}${nextM === 762 ? ' (Feynman point)' : ''}</span>` : ''}</div></section>`;
  }
  const prefInput = () => (st.input === 'keys' || !V.supported ? 'keys' : 'voice');
  function reciteButton(label) {
    const v = prefInput() === 'voice';
    return `<button class="btn primary mic-btn" data-act="recite-start" data-input="${v ? 'voice' : 'keys'}">${v ? '🎤' : '⌨️'} ${label || 'Recite π'}</button>
      <button class="link center" data-act="recite-start" data-input="${v ? 'keys' : 'voice'}"${!v && !V.supported ? ' hidden' : ''}>${v ? 'Type it instead' : 'Say it instead'}</button>`;
  }
  function VIEWS_today() {
    const L = st.learned, K = st.known, d = st.days[todayKey()] || {};
    const ch = nextLesson();
    let h = `<header class="top"><div><div class="title">Pi by Heart</div><div class="lead">Say π from memory, a few more digits each day.</div></div>
      <div class="pi-badge" aria-hidden="true">π</div></header>${levelHero()}`;
    if (L === 0) {
      h += `<section class="card"><h2>Already know some?</h2><p>Recite π out loud as far as you can. I'll listen, and that sets your PR.</p>${reciteButton()}</section>
        <section class="card"><h2>Start from scratch</h2><p>Each day you learn a few new digits (${st.perDay} by default), then lock them in by reciting.
        Your first chunk is <b>3.14159</b>.</p><button class="btn ghost" data-act="learn">Learn the first ${st.perDay} digits</button></section>`;
      return page('today', h);
    }
    // 1. the daily recital
    h += `<section class="card"><div class="step-h"><span class="stepn${d.check ? ' done' : ''}">${d.check ? '✓' : '1'}</span><h2>Daily recital</h2></div>
      <p class="muted">${d.check ? `Done today (${plural(d.check.digits, 'digit')}, ${d.check.mistakes ? plural(d.check.mistakes, 'mistake') : 'no mistakes'}). Go again to push your PR.`
        : `Say π from 3.14… past your learning mark, #${num(L)}.${K < L ? ` Do it without a mistake to lock in ${plural(L - K, 'more digit')}.` : ' Keep going to set a new PR.'}`}</p>
      ${reciteButton()}
      ${L > C.FULL_CHECK_MAX && !d.check ? `<p class="small muted">Short on time? <button class="link" data-act="check" data-input="${prefInput()}">Quick check</button>: spot checks, weak spots and your latest 30 digits.</p>` : ''}</section>`;
    // 2. new digits
    const zone = L - K, heavy = zone >= Math.max(10, 2 * st.perDay);
    h += `<section class="card"><div class="step-h"><span class="stepn${d.learned ? ' done' : ''}">${d.learned ? '✓' : '2'}</span><h2>New digits</h2></div>`;
    if (ch.start >= PI.length) h += '<p>You have learned every digit in this app. Remarkable.</p>';
    else {
      h += d.learned ? `<p>You learned ${plural(d.learned, 'new digit')} today.</p>`
        : `<p class="muted">Digits #${num(ch.start)}–${num(ch.end - 1)}: <span class="hidden-digits">${'•'.repeat(ch.end - ch.start)}</span></p>`;
      if (heavy) h += `<p class="small warn">You're learning ${plural(zone, 'digit')} you haven't recited cleanly yet. Lock them in before adding more.</p>`;
      h += `<button class="btn ${d.learned || heavy ? 'ghost' : 'primary'}" data-act="learn">${d.learned ? `Learn ${ch.end - ch.start} more` : `Learn today's ${ch.end - ch.start}`}</button>`;
    }
    h += '</section>';
    // 3. challenges
    if (L >= 5) {
      h += `<section class="card"><h2>Challenges</h2><p class="muted small">From anywhere in what you've learned (up to #${num(L)}).</p>
        <div class="row2"><button class="btn" data-act="c-carry" data-input="${prefInput()}">↪ Carry on from here</button>
        <button class="btn" data-act="c-blanks" data-input="${prefInput()}">▢ Fill in the blanks</button></div></section>`;
    }
    const weak = C.weakList(st.weak, L);
    if (weak.length) h += `<section class="card slim"><p>${plural(weak.length, 'weak spot')} to polish.</p><button class="btn ghost" data-act="weak" data-input="${prefInput()}">Practise them</button></section>`;
    if (installEvt) h += `<section class="card slim"><p>Install the app to use it offline, like any other app.</p><button class="btn ghost" data-act="install">Install</button></section>`;
    return page('today', h);
  }

  /* ---------- Lessons ---------- */
  const STEP_TEXT = {
    look: (s) => (s.a === 0 ? 'Here is how π begins.' : `New digits #${num(session.start)}–${num(s.b - 1)}.`) + ' Say each line out loud, like a line of a poem.',
    copy: () => 'Type them while you can still see them.',
    fade: () => 'Some are hidden now. Type all of them.',
    recall: (s) => s.a === 0 ? 'Now from memory, starting with the 3.' : 'Now from memory.',
    join: (s) => s.a === 0 ? 'Join them on: type π from the beginning.' : `Join them on: type from digit #${num(s.a)} to #${num(s.b - 1)}.`,
  };
  function startLesson() {
    const ch = nextLesson();
    if (ch.start >= PI.length) return;
    session = { type: 'learn', start: ch.start, end: ch.end, steps: C.lessonSteps(ch.start, ch.end, joinFrom(ch.start)), si: 0, locked: false, msg: '' };
    enterStep(); go('learn');
  }
  function enterStep() { const L = session, s = L.steps[L.si]; L.pos = s.a; L.errs = 0; L.wrong = null; }
  function slotsHTML() {
    const L = session, s = L.steps[L.si];
    let h = '';
    const ctxFrom = Math.max(0, s.a - LESSON_CTX);
    if (s.a > 0) h += `<span class="ctx">${ctxFrom > 0 ? '…' : ''}${digitsHTML(ctxFrom, s.a)}</span>`;
    for (let i = s.a; i < s.b; i++) {
      if (gapBefore(i, s.a) || (i === s.a && groupStart(i))) h += '<span class="gap"> </span>';
      let cls = 'slot', ch = '';
      if (s.kind === 'look') { cls += ' show'; ch = PI[i]; }
      else if (i < L.pos) { cls += ' done'; ch = PI[i]; }
      else {
        if (i === L.pos) cls += ' cur';
        const vis = s.vis === 'faint' || (s.vis === 'alt' && (i - s.a) % 2 === 0);
        if (L.wrong && L.wrong.pos === i) { cls += ' wrong'; ch = PI[i]; }
        else if (vis) { cls += ' faint'; ch = PI[i]; }
      }
      if (st.colors && ch) cls += ' c' + PI[i];
      h += `<span class="${cls}">${ch}</span>`;
      if (i === 0) h += '<span class="dot">.</span>';
    }
    return h;
  }
  function VIEWS_learn() {
    const L = session, s = L.steps[L.si];
    const dots = L.steps.map((x, i) => `<i class="${i < L.si ? 'done' : i === L.si ? 'on' : ''}"></i>`).join('');
    let body = `<div class="dots" aria-label="Step ${L.si + 1} of ${L.steps.length}">${dots}</div>
      <p class="instr">${L.editing && s.kind === 'look' ? 'Change the phrasing. It is remembered and used everywhere in the app.' : STEP_TEXT[s.kind](s)}</p>
      ${s.kind === 'look' ? lessonMap(L, s)
        : `<div class="card slots-card"><div class="slots" id="slots">${slotsHTML()}</div></div>`}
      <p class="msg" id="msg" aria-live="polite">${esc(L.msg)}</p><p class="hintline" id="hint">${esc(L.hint || '')}</p>`;
    if (s.kind === 'look') {
      body += `<div class="stack">${L.editing ? '' : lessonSize(L)}<button class="btn${L.editing ? ' primary' : ''}" data-act="edit-cuts">${L.editing ? '✓ Done' : '✂️ Change the phrasing'}</button>
        ${L.editing ? '' : `${S.canSpeak ? '<button class="btn" data-act="listen">🔊 Listen</button>' : ''}
        <button class="btn primary" data-act="next-step">I've read them →</button>`}</div>`;
    } else body += keypad();
    return focusPage(`Learn #${num(L.start)}–${num(L.end - 1)}`, body);
  }
  function updateLesson() {
    const el = $('slots'); if (el) el.innerHTML = slotsHTML();
    const m = $('msg'); if (m) { m.textContent = session.msg; m.className = 'msg' + (session.msgCls ? ' ' + session.msgCls : ''); }
    const h = $('hint'); if (h) h.textContent = session.hint || '';
  }
  /** The phrases of [a, b) as lines of a poem, each with its memory hints. */
  function phraseLines(a, b) {
    let h = '';
    for (let k = PH.at(Math.max(1, a)); k < PH.count && PH.starts[k] < b; k++) {
      const [p, q] = PH.bounds(k), from = Math.max(p, a), to = Math.min(q, b), ht = hintTexts(p, q);
      h += `<div class="pline"><div class="pdig">${a === 0 && p === 1 ? digitsHTML(0, 1) : ''}${from > p ? `<span class="ctx">${digitsHTML(p, from)}</span>` : ''}${digitsHTML(from, to)}${to < q ? '<span class="dg muted">…</span>' : ''}</div>
        <ul class="phints">${ht.note ? `<li class="mine">✏️ ${esc(ht.note)}</li>` : ''}${ht.auto.map((t) => `<li>💡 ${esc(t)}</li>`).join('')}</ul>
        <button class="link small" data-act="note" data-p="${p}" data-q="${q}">${ht.note ? 'Edit your hint' : '✏️ Add your own hint'}</button></div>`;
    }
    return h;
  }
  /** The phrases over [a, b) as boxes: tap a digit to start a new phrase there, tap × on a break to remove it.
      With `lead`, a break right before a also gets its ×. */
  function phraseEditor(a, b, cls, lead) {
    let h = '<div class="ped">', open = false;
    for (let i = a; i < b; i++) {
      const start = i > 1 && PH.isStart(i);
      if (i === a || start) {
        if (open) h += '</span>';
        if (start && (i > a || lead)) h += `<button class="brk" data-act="cut" data-p="${i}" aria-label="Remove the break before digit #${num(i)}" title="Remove this break">×</button>`;
        h += '<span class="phr">'; open = true;
      }
      const c = 'pd' + (cls ? ' ' + cls(i) : '');
      h += i <= 1 || start ? `<span class="${c}" data-i="${i}">${PI[i]}</span>` : `<button class="${c}" data-i="${i}" data-act="split" data-p="${i}" aria-label="Start a new phrase at digit #${num(i)}">${PI[i]}</button>`;
      if (i === 0) h += '<span class="pd dot">.</span>';
    }
    return h + (open ? '</span>' : '') + '</div>';
  }
  /* What a lesson shows first: a few digits you know, the new phrases (with hints), and what comes next. */
  const LESSON_CTX = 8, LESSON_AHEAD = 2;
  function lessonCtxStart(L) {
    let k = PH.at(L.start), s = PH.starts[k];
    while (k > 0 && L.start - s < LESSON_CTX) { k--; s = PH.starts[k]; }
    return L.start <= 1 ? L.start : Math.max(1, s);
  }
  function lessonAhead(L) {
    const out = [];
    for (let k = L.end < PI.length ? PH.at(L.end) : PH.count; k < PH.count && out.length < LESSON_AHEAD; k++) out.push(PH.bounds(k));
    return out;
  }
  function lessonMap(L, s) {
    const cs = lessonCtxStart(L), ahead = lessonAhead(L), fs = Math.min(L.start, PH.starts[PH.at(L.start)]);
    if (L.editing) {
      const to = ahead.length ? ahead[ahead.length - 1][1] : L.end;
      const cls = (i) => (i < L.start ? 'e-ctx' : i < L.end ? 'e-new' : 'e-ahead');
      return `<div class="card ped-card"><p class="small muted ped-help">Tap a digit to <b>start a new phrase</b> there. Tap <span class="brk-key">×</span> to <b>remove a break</b>.</p>
        ${phraseEditor(cs <= 1 ? 0 : cs, to, cls, cs > 1)}
        <p class="small muted ped-key"><span class="e-ctx">grey</span>: you know · <span class="e-new">orange</span>: new · <span class="e-ahead">faded</span>: after</p></div>`;
    }
    let h = '<div class="card poem">';
    if (L.start > 1 && fs > cs) h += `<div class="lctx"><span class="llab">Before</span><div class="pdig">${cs <= 1 ? digitsHTML(0, fs) : '<span class="dg muted">…</span>' + digitsHTML(cs, fs)}</div></div>`;
    h += `<div class="lnew">${L.start > 1 ? '<span class="llab new">New</span>' : ''}${phraseLines(s.a, s.b)}</div>`;
    if (ahead.length) {
      h += `<div class="lahead"><span class="llab">Coming next</span><div class="lahead-row">${ahead.map(([p, q]) =>
        `<button class="ahead" data-act="lsize-to" data-end="${q}" aria-label="Learn up to digit #${num(q - 1)} as well"><span class="pdig">${digitsHTML(p, q)}</span><span class="plus">＋</span></button>`).join('')}</div></div>`;
    }
    return h + '</div>';
  }
  function lessonSize(L) {
    const n = L.end - L.start, k1 = PH.at(L.end - 1), canLess = PH.starts[k1] > L.start, canMore = L.end < PI.length;
    return `<div class="lsize"><button class="btn small-btn" data-act="lsize" data-d="-1"${canLess ? '' : ' disabled'} aria-label="Learn fewer digits">− Fewer</button>
      <span><b>${plural(n, 'new digit')}</b></span><button class="btn small-btn" data-act="lsize" data-d="1"${canMore ? '' : ' disabled'} aria-label="Learn more digits">＋ More</button></div>`;
  }
  /** Change how much this lesson covers (whole phrases); the size is remembered for the next lessons too. */
  function setLessonEnd(L, end) {
    end = Math.max(L.start + 1, Math.min(PI.length, end));
    L.end = end; L.steps = C.lessonSteps(L.start, end, joinFrom(L.start)); L.si = 0; enterStep();
    st.perDay = Math.max(1, Math.min(60, end - L.start)); save();
  }
  /** After a phrasing change, a lesson still ends where a phrase ends. */
  function refitLesson(L) {
    if (L.end < PI.length && !PH.isStart(L.end)) setLessonEnd(L, PH.bounds(PH.at(L.end - 1))[1]);
  }
  function afterCut() {
    if (route() === 'digits') renderRefInPlace();
    else { if (session && session.type === 'learn') refitLesson(session); render(); }
  }
  function lessonKey(ch) {
    const L = session, s = L.steps[L.si];
    if (s.kind === 'look' || L.locked) return;
    if (ch === PI[L.pos]) {
      L.pos++; L.wrong = null; L.msg = ''; L.msgCls = ''; L.hint = '';
      if (st.tick) S.tick();
      if (L.pos >= s.b) stepDone();
    } else {
      L.errs++; L.wrong = { pos: L.pos, ch }; S.error();
      L.msg = `Not ${ch}. It's ${PI[L.pos]}: type it to go on.`; L.msgCls = 'bad'; L.hint = hintLine(L.pos);
    }
    updateLesson();
  }
  function nextStep() {
    const L = session; L.si++; L.msg = ''; L.msgCls = '';
    if (L.si >= L.steps.length) finishLesson(); else { enterStep(); render(); }
  }
  function stepDone() {
    const L = session, s = L.steps[L.si];
    L.locked = true;
    if (s.strict && L.errs > 0) {
      L.msg = `${plural(L.errs, 'slip')}. Once more, from memory.`; L.msgCls = 'bad';
      setTimeout(() => { if (session !== L) return; L.locked = false; L.msg = ''; L.msgCls = ''; enterStep(); updateLesson(); }, 1300);
      return;
    }
    S.good(); L.msg = s.strict ? 'Perfect.' : 'Good.'; L.msgCls = 'good';
    setTimeout(() => { if (session !== L) return; L.locked = false; nextStep(); }, 650);
  }
  function finishLesson() {
    const L = session, before = st.learned, n = L.end - 1 - before;
    st.learned = Math.max(st.learned, L.end - 1);
    if (n > 0) day().learned = (day().learned || 0) + n;
    save(); S.done();
    session = { type: 'result', kind: 'lesson', before, learned: st.learned, n };
    go('result');
  }

  /* ---------- Runs: recitals, checks and challenges (voice or keypad) ---------- */
  // A segment is a stretch [start, end) of π to say in order, or, with `blanks`, only the hidden digits of that stretch.
  // The matcher works in its own positions: π positions for a stretch, the index among the blanks for a puzzle.
  function startRun(segs, o) {
    if (!segs.length) return;
    session = { type: 'run', segs, si: 0, purpose: o.purpose, input: o.input, title: o.title, open: !!o.open,
      t0: Date.now(), mistakes: [], covered: [], locked: false, msg: '', msgCls: '', heard: '', vstate: 'off', verr: '', reveal: null, flash: null };
    newMatcher();
    go('run');
    if (o.input === 'voice') startVoice();
  }
  function newMatcher() {
    const R = session, sg = R.segs[R.si], voice = R.input === 'voice';
    R.m = sg.blanks ? new C.Matcher(sg.blanks.map((p) => PI[p]).join(''), 0, { dropAfterError: voice })
      : new C.Matcher(PI, sg.start, { end: sg.end, lookback: voice ? 14 : 0, resync: voice });
    R.vSnaps = []; R.vSnapBase = (R.vFed || '').length;
  }
  const segLen = (s) => (s.blanks ? s.blanks.length : s.end - s.start);
  const runTotal = () => session.segs.reduce((n, s) => n + segLen(s), 0);
  function runDone() { const R = session, sg = R.segs[R.si]; return R.segs.slice(0, R.si).reduce((n, s) => n + segLen(s), 0) + (sg.blanks ? R.m.pos : R.m.pos - sg.start); }
  function where(sg, i) { return sg.blanks ? (sg.blanks.length > 1 ? 'blank ' + (i + 1) : 'the blank') : posLabel(i); }
  /** What a segment covered and its mistakes, in π positions. */
  function segResult(sg, m) {
    if (sg.blanks) return { covered: sg.blanks.slice(0, m.pos).map((p) => [p, p + 1]), mistakes: m.mistakes.map((x) => Object.assign({}, x, { pos: sg.blanks[x.pos] })) };
    return { covered: [[sg.start, m.pos]], mistakes: m.mistakes };
  }
  function cursorHTML(R, i, digit) {
    let cls = 'cursor', ch = '';
    if (R.reveal === i) { cls += ' reveal'; ch = digit; }
    else if (R.flash && R.flash.pos === i) { cls += ' wrong'; ch = R.flash.ch === '?' ? '' : R.flash.ch; }
    return `<span class="${cls}">${ch}</span>`;
  }
  function blanksHTML() {
    const R = session, sg = R.segs[R.si], m = R.m, at = new Map(sg.blanks.map((p, k) => [p, k]));
    let h = sg.start > 1 ? '<span class="dg muted">…</span>' : '';
    for (let i = sg.start; i < sg.end; i++) {
      if (gapBefore(i, sg.start)) h += '<span class="gap"> </span>';
      if (!at.has(i)) h += dg(i);
      else {
        const k = at.get(i);
        if (k < m.pos) h += `<span class="blank done${m.errorsAt.has(k) ? ' slipped' : ''}" data-p="${i}">${PI[i]}</span>`;
        else if (k === m.pos) h += cursorHTML(R, k, PI[i]).replace('class="cursor', `data-p="${i}" class="blank cur cursor`);
        else h += `<span class="blank" data-p="${i}"></span>`;
      }
      if (i === 0) h += '<span class="dot">.</span>';
    }
    return h + (sg.end <= st.learned ? '<span class="dg muted">…</span>' : '');
  }
  function tapeHTML() {
    const R = session, sg = R.segs[R.si], m = R.m, pos = m.pos;
    if (sg.blanks) return blanksHTML();
    let h = '';
    const from = Math.max(sg.start, pos - 150);
    if (from > sg.start) h += '<span class="dg muted">…</span>';
    else if (sg.start > 0) h += `<span class="ctx">${sg.start > 6 ? '…' : ''}${digitsHTML(Math.max(0, sg.start - 6), sg.start)}</span>`;
    if (from < pos && groupStart(from)) h += '<span class="gap"> </span>';
    h += digitsHTML(from, pos, (i) => (m.errorsAt.has(i) ? 'slipped' : m.slipsAt.has(i) ? 'slip' : '') + (R.open && sg.start === 0 && i > st.known ? ' past' : ''));
    if (pos < m.end) {
      if (gapBefore(pos, from - 1)) h += '<span class="gap"> </span>';
      h += cursorHTML(R, pos, PI[pos]);
      if (pos === 0) h += '<span class="dot">.</span>';
      // A digit didn't fit: show what is being heard while waiting to see whether it lines up again.
      if (m.recovering && m.silent && m.buf) h += `<span class="pending" title="Checking…">${esc(m.buf)}</span>`;
    }
    return h;
  }
  function runStatus() {
    const R = session, sg = R.segs[R.si], pos = R.m.pos, all = R.mistakes.concat(R.m.mistakes);
    const slips = all.filter((x) => x.slip).length, mis = all.length - slips;
    const prog = R.open ? (sg.start === 0 ? `<span>PR <b>${num(st.known)}</b></span>` : '') : `<span>${num(runDone())} / ${num(runTotal())}</span>`;
    return `<span>Next: <b>${R.m.done() ? '—' : where(sg, pos)}</b></span><span class="${mis ? 'badn' : ''}">${plural(mis, 'mistake')}${slips ? ` · ${plural(slips, 'slip')}` : ''}</span>${prog}`;
  }
  function voicePanel() {
    const R = session;
    if (R.input !== 'voice') return '';
    const on = R.vstate === 'on', sg = R.segs[R.si];
    const tip = sg.blanks ? 'Say only the missing digits, left to right.' : 'Say the digits one by one: “three, point, one, four, one…”';
    return `<div class="voice${on ? ' on' : ''}" id="voice"><div class="mic" aria-hidden="true">🎤</div>
      <div class="vtext"><b>${R.verr ? 'Microphone off' : on ? 'Listening…' : R.vstate === 'paused' ? 'Paused' : 'Starting…'}</b>
      <span class="small muted">${esc(R.verr || (R.heard ? '“' + R.heard + '”' : tip))}</span></div>
      <button class="btn small-btn" data-act="${on || R.vstate === 'starting' ? 'pause' : 'resume'}">${on ? 'Pause' : 'Resume'}</button></div>`;
  }
  function runIntro(R, sg) {
    const say = R.input === 'voice' ? 'Say' : 'Type';
    if (sg.blanks) return `${say} the ${plural(sg.blanks.length, 'missing digit')}, left to right. <span class="muted small">(digits #${num(sg.start)}–${num(sg.end - 1)})</span>`;
    if (sg.start === 0) return R.open ? `From 3.14… as far as you can.${st.known ? ` Beat <b>${num(st.known)}</b> for a new PR.` : ''}` : `From 3.14… up to digit #${num(sg.end - 1)}.`;
    if (sg.carry) return `Carry on from here for ${plural(sg.end - sg.start, 'digit')}. <span class="muted small">(next is #${num(sg.start)})</span>`;
    return `${esc(sg.label || '')}: go on from ${posLabel(sg.start)}${R.open ? '' : ` to #${num(sg.end - 1)}`}.`;
  }
  function VIEWS_run() {
    const R = session, sg = R.segs[R.si];
    const segInfo = R.segs.length > 1 ? `<span class="pill">${R.si + 1}/${R.segs.length}</span>` : '';
    let body = `<p class="instr">${runIntro(R, sg)}</p>
      <div class="runstat" id="runstat">${runStatus()}</div>
      <div class="card tape-card"><div class="tape${sg.blanks ? ' blanks' : ''}" id="tape">${tapeHTML()}</div></div>
      <p class="msg" id="msg" aria-live="assertive">${esc(R.msg)}</p><p class="hintline" id="hint">${esc(R.hint || '')}</p>
      ${voicePanel()}`;
    const finishBtn = R.open ? '<button class="key fn" data-act="finish">Finish</button>' : '';
    if (R.input === 'keys') body += keypad({ hint: true, right: finishBtn });
    else body += `<div class="stack">${R.open ? '<button class="btn primary" data-act="finish">Finish</button>' : '<button class="btn ghost" data-act="hint">Hint: show the next digit</button>'}</div>
      <details class="padbox"><summary>Use the keypad</summary>${keypad({ hint: true })}</details>`;
    return focusPage(esc(R.title), body, segInfo);
  }
  function updateRun() {
    const R = session; if (!R || R.type !== 'run') return;
    const t = $('tape'); if (t) { t.innerHTML = tapeHTML(); t.scrollTop = t.scrollHeight; }
    const s = $('runstat'); if (s) s.innerHTML = runStatus();
    const m = $('msg'); if (m) { m.innerHTML = esc(R.msg); m.className = 'msg' + (R.msgCls ? ' ' + R.msgCls : ''); }
    const h = $('hint'); if (h) h.textContent = R.hint || '';
  }
  const gpos = (sg, i) => (sg.blanks ? sg.blanks[i] : i);
  function updateVoice() { const v = $('voice'); if (v && session && session.type === 'run') v.outerHTML = voicePanel(); }
  function shouldReveal(tries) { return st.reveal === 'now' || (st.reveal === 'two' && tries >= 2); }
  function say(R, msg, cls, hold) { R.msg = msg; R.msgCls = cls; R.msgAt = Date.now() + (hold || 0); }
  function runFeed(str, fromVoice) {
    const R = session;
    if (!R || R.type !== 'run' || R.locked) return;
    if (!fromVoice) { R.vSnaps = []; R.vSnapBase = (R.vFed || '').length; }
    const sg = R.segs[R.si], evs = R.m.feed(str);
    let err = null, ok = false, resumed = null;
    evs.forEach((e) => { if (e.t === 'err') err = e; else if (e.t === 'ok') ok = true; else if (e.t === 'resume') resumed = e; });
    if (err) {
      S.error();
      R.flash = { pos: err.pos, ch: err.heard };
      R.reveal = shouldReveal(err.tries) ? err.pos : (R.reveal === err.pos ? err.pos : null);
      R.hint = R.reveal === err.pos ? hintLine(gpos(sg, err.pos)) : '';
      say(R, `✗ ${where(sg, err.pos)} isn't ${err.heard}.` + (R.reveal === err.pos ? ` It's ${err.expected}.` : (fromVoice && !sg.blanks ? ' That doesn\'t fit: go back a little and try again.' : ' Try again.')), 'bad');
    } else if (ok) {
      if (st.tick) S.tick();
      if (resumed && resumed.silent) {
        const marked = resumed.slips.length ? ` ${resumed.slips.map((q) => '#' + num(gpos(sg, q))).join(', ')} marked.` : '';
        say(R, (resumed.skipped ? '↷ Carried on.' : resumed.from < resumed.pos ? '↺ Back on track.' : '✓ Corrected.') + marked, marked ? 'hint' : 'good', 1200);
      } else if (R.flash || R.reveal != null) say(R, resumed && resumed.skipped ? '↷ Carried on.' : resumed && resumed.from < resumed.pos ? '↺ Back on track.' : '✓', 'good');
      else if (!R.msgAt || Date.now() - R.msgAt > 1500) say(R, '', '');
      R.flash = null; R.reveal = null; R.hint = '';
      if (R.open && sg.start === 0) {
        const reached = R.m.pos - 1;
        if (!R.prSaid && st.known > 0 && reached > st.known && R.m.mistakes.length === 0) { R.prSaid = true; S.good(); say(R, '🏆 New PR! Keep going.', 'good', 2500); }
        else if (!R.lSaid && st.learned > st.known && reached === st.learned) { R.lSaid = true; say(R, `You've reached your learning mark (#${num(st.learned)}). Keep going, or tap Finish.`, 'good', 3000); }
      }
    }
    if (R.m.done()) segDone();
    updateRun();
  }
  /** Voice: everything heard in this recognition session; only the first `stable` digits are judged. If the
      recogniser revises digits already judged, rewind the matcher to just before them and judge again. */
  function voiceStream(D, stable) {
    const R = session;
    if (!R || R.type !== 'run') return;
    const S_ = D.slice(0, stable), F = R.vFed || '';
    let c = 0; while (c < F.length && c < S_.length && F[c] === S_[c]) c++;
    if (c < F.length) {
      const i = c - R.vSnapBase;
      if (!R.locked && i >= 0 && i < R.vSnaps.length) {
        R.m.restore(R.vSnaps[i]); R.vSnaps.length = i;
        if (R.flash || R.reveal != null) { R.flash = null; R.reveal = null; R.hint = ''; say(R, '', ''); }
        R.vFed = F.slice(0, c);
        updateRun();
      } else { R.vFed = S_.slice(0, Math.min(F.length, S_.length)); R.vSnaps = []; R.vSnapBase = R.vFed.length; }
    }
    for (const ch of S_.slice(R.vFed.length)) {
      if (session !== R) return;
      const m = R.m;
      if (!R.locked && !m.done()) R.vSnaps.push(m.snapshot());
      R.vFed += ch;
      runFeed(ch, true);
      if (R.locked || R.m !== m) { R.vSnaps = []; R.vSnapBase = R.vFed.length; }
    }
    if (R.vSnaps.length > 80) { R.vSnaps.splice(0, 40); R.vSnapBase += 40; }
  }
  function hint() {
    const R = session; if (!R || R.type !== 'run' || R.locked || R.m.done()) return;
    const sg = R.segs[R.si];
    if (!R.m.recovering) R.m.giveUp();
    R.vSnaps = []; R.vSnapBase = (R.vFed || '').length; // no rewinding past what the person did by hand
    R.reveal = R.m.pos; R.flash = null; R.hint = hintLine(gpos(sg, R.m.pos));
    say(R, `${where(sg, R.m.pos)} is ${R.m.d[R.m.pos]}.`, 'hint');
    updateRun();
  }
  function segDone() {
    const R = session, sg = R.segs[R.si], r = segResult(sg, R.m);
    R.covered.push(...r.covered); R.mistakes.push(...r.mistakes);
    if (R.si + 1 < R.segs.length) {
      R.locked = true; S.good(); say(R, R.m.mistakes.length ? '✓ Next one…' : '✓ Spot on. Next one…', 'good');
      setTimeout(() => { if (session !== R) return; R.si++; R.locked = false; R.msg = ''; R.msgCls = ''; R.reveal = null; R.flash = null; R.hint = ''; newMatcher(); render(); }, 1000);
    } else finishRun(true);
  }
  function finishRun(complete) {
    const R = session;
    V.stop(); releaseWake();
    if (!complete) { const r = segResult(R.segs[R.si], R.m); R.covered.push(...r.covered); R.mistakes.push(...r.mistakes); }
    const digits = R.covered.reduce((n, [a, b]) => n + b - a, 0), ms = Date.now() - R.t0;
    const L = st.learned;
    const inLearned = (p) => p <= L;
    st.weak = C.updateWeak(st.weak, R.covered.map(([a, b]) => [a, Math.min(b, L + 1)]), R.mistakes.map((m) => m.pos).filter(inLearned));
    const res = { type: 'result', kind: 'run', purpose: R.purpose, title: R.title, complete, digits, ms, mistakes: R.mistakes, covered: R.covered, input: R.input };
    const sg0 = R.segs[0], fromStart = R.segs.length === 1 && sg0.start === 0 && !sg0.blanks;
    if (fromStart) {
      const firstMiss = R.mistakes.length ? Math.min(...R.mistakes.map((m) => m.pos)) : R.m.pos;
      res.reached = Math.max(0, R.m.pos - 1); res.clean = Math.max(0, firstMiss - 1); res.prevPR = st.known;
      if (res.clean > st.known) {
        res.newPR = true; st.known = res.clean;
        if (st.known > st.learned) { res.raised = true; st.learned = st.known; }
      }
    }
    const countsAsCheck = L > 0 && complete && R.purpose === 'check' || (fromStart && L > 0 && R.m.pos > L && R.purpose !== 'check');
    if (countsAsCheck) day().check = { digits: R.purpose === 'check' ? digits : L + 1, mistakes: R.mistakes.filter((m) => inLearned(m.pos)).length, ms };
    res.countedCheck = countsAsCheck && R.purpose !== 'check';
    if (R.purpose === 'practice') day().practice = (day().practice || 0) + 1;
    save();
    if (res.newPR) S.done(); else if (complete || digits > 0) S.good();
    session = res;
    go('result');
  }

  /* ---------- Results ---------- */
  function mistakeList(ms) {
    if (!ms.length) return '';
    return `<ul class="mlist">${ms.slice(0, 30).map((m) => `<li><span class="mpos">${posLabel(m.pos)}</span>
      <span class="mctx">${m.pos > 0 ? digitsHTML(Math.max(0, m.pos - 5), m.pos) : ''}<span class="dg hl">${PI[m.pos]}</span>${digitsHTML(m.pos + 1, Math.min(PI.length, m.pos + 4))}</span>
      <span class="muted small">${m.heard === '?' ? 'hint' : 'not ' + m.heard}</span></li>`).join('')}</ul>`;
  }
  function VIEWS_result() {
    const R = session;
    let h = '';
    if (R.kind === 'lesson') {
      const ch = nextLesson();
      const crossed = C.MILESTONES.filter((m) => m > R.before && m <= R.learned);
      h += `<section class="card hero center"><div class="emoji">🎉</div><div class="pr-label">Learning to</div><div class="big">#${num(R.learned)}</div>
        ${levelStrip(st.known, R.learned)}
        ${crossed.length ? `<p class="milestone">${num(crossed[crossed.length - 1])} digits learned!${crossed.includes(762) ? ' You reached the Feynman point: six 9s in a row.' : ''}</p>` : ''}
        <p class="muted">Your PR is ${num(st.known)}. Recite past #${num(R.learned)} without a mistake to lock these in.</p></section>
        <div class="stack">${reciteButton('Recite now')}
        <button class="btn ghost" data-act="home">Later</button>
        ${ch.start < PI.length ? `<button class="link center" data-act="learn">Learn ${ch.end - ch.start} more first</button>` : ''}</div>`;
      return focusPage('Learned!', h);
    }
    const acc = R.digits ? Math.max(0, Math.round(100 * (R.digits - R.mistakes.length) / R.digits)) : 0;
    const perMin = R.ms > 3000 && !R.covered.some(([a, b]) => b - a === 1) ? Math.round(R.digits / (R.ms / 60000)) : null;
    const headline = R.newPR ? 'New PR!' : !R.complete && R.purpose !== 'recite' ? 'Stopped early' : R.mistakes.length === 0 ? 'Flawless!' : R.mistakes.length <= 2 ? 'Nicely done' : 'Keep at it';
    h += `<section class="card hero center"><div class="emoji">${R.newPR ? '🏆' : R.mistakes.length === 0 && R.digits ? '🌟' : '✅'}</div><div class="title">${headline}</div>
      ${R.newPR ? `<div class="pr-up"><span class="muted">${num(R.prevPR)}</span> → <b>${num(st.known)}</b> <span class="small muted">digits</span></div>` : ''}
      <div class="stats center"><span><b>${num(R.digits)}</b> digits</span><span><b>${R.mistakes.length}</b> ${R.mistakes.length === 1 ? 'mistake' : 'mistakes'}</span><span><b>${acc}%</b></span><span>${fmtTime(R.ms)}${perMin ? ` · ${perMin}/min` : ''}</span></div>
      ${R.reached != null ? `<p>You got to ${posLabel(R.reached)}${R.clean < R.reached ? `; the first ${plural(R.clean, 'digit')} without a slip` : ' without a slip'}.${!R.newPR && st.known ? ` Your PR is ${num(st.known)}.` : ''}</p>` : ''}
      ${R.raised ? `<p class="ok">You know more than you'd learned here: your learning mark moved to #${num(st.learned)}, and new lessons start after it.</p>` : ''}
      ${R.countedCheck ? '<p class="ok">Today\'s recital is done.</p>' : ''}
      ${R.purpose === 'check' && R.complete ? '<p class="ok">Today\'s check is done.</p>' : ''}</section>`;
    if (R.mistakes.length) h += `<section class="card"><h2>Mistakes</h2>${mistakeList(R.mistakes)}
      ${R.mistakes.some((m) => m.pos <= st.learned) ? `<button class="btn ghost" data-act="drill-mistakes" data-input="${prefInput()}">Practise these</button>` : ''}</section>`;
    h += `<div class="stack"><button class="btn primary" data-act="home">Done</button>${R.reached != null ? `<button class="btn ghost" data-act="recite-start" data-input="${R.input}">Go again</button>` : ''}</div>`;
    return focusPage(esc(R.title), h);
  }

  /* ---------- Challenges ---------- */
  function VIEWS_challenges() {
    const L = st.learned;
    let h = '<header class="top"><div><div class="title">Challenges</div><div class="lead">Test yourself anywhere in what you\'ve learned.</div></div></header>';
    if (L < 5) return page('challenges', h + '<section class="card"><p>Learn a few digits first (or recite to set your PR), then come back for challenges.</p><button class="btn primary" data-act="learn">Learn digits</button></section>');
    const weak = C.weakList(st.weak, L);
    h += `<section class="card"><h2>↪ Carry on from here</h2><p class="muted">You see a few digits from somewhere up to #${num(L)}. Carry on for the next ${Math.min(10, L)}. Five rounds.</p>${voiceButtons('c-carry')}</section>
      <section class="card"><h2>▢ Fill in the blanks</h2><p class="muted">A stretch of digits with a few missing. Say the missing ones, left to right. Five rounds.</p>${voiceButtons('c-blanks')}</section>
      <section class="card"><h2>From the start</h2><p class="muted">All ${plural(L, 'digit')} you've learned, from 3.14…, stopping at #${num(L)}.</p>${voiceButtons('p-full')}</section>
      <section class="card"><h2>Latest digits</h2><p class="muted">The last ${Math.min(20, L)} you learned (#${num(Math.max(1, L - 19))}–${num(L)}).</p>${voiceButtons('p-latest')}</section>
      <section class="card"><h2>Weak spots</h2>${weak.length ? `<p class="muted">Places you slipped recently: ${weak.slice(0, 8).map((p) => '#' + num(p)).join(', ')}${weak.length > 8 ? '…' : ''}</p>${voiceButtons('weak')}`
        : '<p class="muted">None right now. Mistakes show up here until you get them right again.</p>'}</section>
      <section class="card"><h2>Relearn a stretch</h2><p class="muted">Go through the learning steps again for any stretch.</p>
      <form class="inline" data-form="relearn"><label>From #<input type="number" inputmode="numeric" name="a" min="1" max="${L}" value="${Math.max(1, L - 9)}"></label>
      <label>to #<input type="number" inputmode="numeric" name="b" min="1" max="${L}" value="${L}"></label><button class="btn ghost">Go</button></form></section>`;
    return page('challenges', h);
  }

  /* ---------- Recite ---------- */
  function VIEWS_recite() {
    const L = st.learned;
    let h = `<header class="top"><div><div class="title">Recite</div><div class="lead">Say π out loud. I'll listen and buzz at the first wrong digit.</div></div></header>
      ${levelHero()}
      <section class="card"><h2>Start from</h2><form class="inline" data-form="recite-from">
        <label class="radio"><input type="radio" name="from" value="0" checked> The beginning (counts for your PR)</label>
        <label class="radio"><input type="radio" name="from" value="n"> Digit #<input type="number" inputmode="numeric" name="n" min="1" max="${PI.length - 1}" value="${Math.max(1, L - 9)}"></label></form>
        <div class="stack">${V.supported ? '<button class="btn primary mic-btn" data-act="recite" data-input="voice">🎤 Start reciting</button>' : ''}
        <button class="btn${V.supported ? ' ghost' : ' primary'}" data-act="recite" data-input="keys">⌨️ Use the keypad instead</button></div>
        <p class="small muted" id="voice-note">${voiceNote()}</p></section>
      <section class="card"><h2>How it works</h2><ul class="bullets">
        <li>Say the digits one at a time: “three, point, one, four, one, five…”</li>
        <li>A wrong digit gets a buzz. Carry on from the digit you missed, or go back a few digits (or to the start) and run up to it again.</li>
        <li>Your <b>PR</b> is how far you get from 3.14… before the first mistake. Digits you've learned but not yet said cleanly are your <b>learning</b> zone.</li>
        <li>Keep going past what you've learned if you can: it's all checked.</li></ul></section>`;
    return page('recite', h);
  }
  function voiceNote() {
    if (!V.supported) return 'Voice recognition isn\'t available in this browser. Chrome, Edge and Safari support it.';
    if (st.voiceLocal) return 'Voice recognition runs on this device, so it works offline.';
    return 'Voice recognition is done by your browser; many browsers need an internet connection for it. The keypad always works offline.';
  }

  /* ---------- Digits (reference) ---------- */
  let refShown = 0, refFind = null;
  const REF_BLOCK = 500;
  function refRowLen() { const w = Math.min(window.innerWidth, 560) - 90; return refEdit ? (w >= 470 ? 18 : 8) : w >= 470 ? 30 : w >= 300 ? 20 : 10; }
  /** Where reference rows start from `a` until `target`: every n digits, or (in phrase mode) whole phrases up to about n digits. */
  function refRowStarts(a, target) {
    const n = refRowLen(), out = [];
    let s = a;
    while (s < PI.length && (s < target || !out.length)) {
      out.push(s);
      const wall = st.break50 ? Math.floor((s - 1) / 50 + 1) * 50 + 1 : Infinity; // rows restart at #51, #101…
      let k = PH.at(s), e = PH.bounds(k)[1];
      while (k + 1 < PH.count && PH.bounds(k + 1)[1] - s <= n && PH.bounds(k + 1)[1] <= wall) { k++; e = PH.bounds(k)[1]; }
      s = Math.min(PI.length, e);
    }
    out.push(s);
    return out;
  }
  function refRows(starts) {
    let h = '';
    for (let r = 0; r + 1 < starts.length; r++) {
      const s = starts[r], e = starts[r + 1];
      if (refEdit) { h += `<div class="rrow"><span class="rlab">${num(s)}</span>${phraseEditor(s, e, (i) => (i > st.known && i <= st.learned ? 'ln' : ''), true)}</div>`; continue; }
      h += `<div class="rrow"><span class="rlab">${num(s)}</span><span class="rdig">`;
      for (let i = s; i < e; i++) {
        if (i > s && groupStart(i)) h += '<span class="gap"> </span>';
        let cls = 'dg' + (st.colors ? ' c' + PI[i] : '') + (i <= st.known ? ' kn' : i <= st.learned ? ' ln' : '');
        if (refFind && refFind.at.length && i >= refFind.at[refFind.k] && i < refFind.at[refFind.k] + refFind.len) cls += ' found';
        h += `<span class="${cls}" data-i="${i}">${PI[i]}</span>`;
      }
      h += '</span></div>';
    }
    return h;
  }
  function refMore(upTo) {
    const g = $('ref'); if (!g) return;
    const starts = refRowStarts(refShown, Math.min(PI.length, Math.max(refShown + REF_BLOCK, upTo || 0)));
    g.insertAdjacentHTML('beforeend', refRows(starts)); refShown = starts[starts.length - 1];
    const more = $('ref-more'); if (more) more.hidden = refShown >= PI.length;
  }
  function VIEWS_digits() {
    const L = st.learned;
    const h = `<header class="top"><div><div class="title">The digits</div><div class="lead">The first ${num(PI.length - 1)} digits of π, for reference.</div></div></header>
      <section class="card"><form class="find" data-form="find" role="search"><input id="find-q" name="q" inputmode="numeric" autocomplete="off" placeholder="Find digits (e.g. your birthday) or #position" aria-label="Find digits or a position" value="${refFind ? esc(refFind.q) : ''}"><button class="btn small-btn">Find</button></form>
      <div class="find-res" id="find-res" aria-live="polite">${findText()}</div>
      <div class="chips"><button class="chip${st.colors ? ' on' : ''}" data-act="toggle-colors" aria-pressed="${st.colors}">Colour digits</button>
      <button class="chip${refEdit ? ' on' : ''}" data-act="ref-edit" aria-pressed="${refEdit}">✂️ Edit phrasing</button>
      ${L ? `<button class="chip" data-act="jump" data-to="${L}">Your last digit (#${num(L)})</button>` : ''}<button class="chip" data-act="jump" data-to="762">Feynman point</button></div>
      ${L ? `<p class="small muted"><span class="kn-key"></span> known (your PR: ${num(st.known)}) &nbsp; <span class="kn-key l"></span> learning (to #${num(L)})</p>` : ''}</section>
      <section class="card ref-card"><p class="small edit-note" id="edit-note"${refEdit ? '' : ' hidden'}>✂️ Tap a digit to <b>start a new phrase</b> there. Tap <span class="brk-key">×</span> to <b>remove a break</b>. Your changes are remembered.</p>
      <div class="ref-head">${digitsHTML(0, 1)}</div><div class="ref${refEdit ? ' editing' : ''}" id="ref"></div>
      <button class="btn ghost" id="ref-more" data-act="ref-more">Show more</button></section>
      <div class="digit-info" id="digit-info" aria-live="polite" hidden></div>`;
    return page('digits', h);
  }
  let refEdit = false;
  /** Redraws the reference rows (after an edit) without losing the scroll position. */
  function renderRefInPlace() {
    const g = $('ref'); if (!g) return;
    const y = window.scrollY, upTo = refShown;
    g.className = 'ref' + (refEdit ? ' editing' : '');
    const chip = app.querySelector('[data-act="ref-edit"]'); if (chip) { chip.classList.toggle('on', refEdit); chip.setAttribute('aria-pressed', refEdit); }
    const note = $('edit-note'); if (note) note.hidden = !refEdit;
    g.innerHTML = ''; refShown = 1; refMore(upTo);
    window.scrollTo(0, y);
  }
  VIEWS_digits.after = function () {
    refShown = 1; refMore(refFind && refFind.at.length ? refFind.at[refFind.k] + 100 : Math.max(REF_BLOCK, st.learned + 200));
    if (refFind && refFind.at.length) scrollToDigit(refFind.at[refFind.k]);
    const more = $('ref-more');
    if ('IntersectionObserver' in window && more) {
      const io = new IntersectionObserver((es) => { if (es[0].isIntersecting && refShown < PI.length) refMore(); }, { rootMargin: '600px' });
      io.observe(more);
    }
  };
  function findText() {
    if (!refFind) return '';
    if (refFind.err) return esc(refFind.err);
    if (!refFind.at.length) return `“${esc(refFind.q)}” isn't in the first ${num(PI.length - 1)} digits.`;
    const p = refFind.at[refFind.k];
    const where = refFind.pos ? `${posLabel(p)} is <b>${PI[p]}</b>.` : `“${esc(refFind.q)}” starts at <b>${posLabel(p)}</b>.`;
    const nav = refFind.at.length > 1 ? ` <span class="muted">(${refFind.k + 1} of ${refFind.at.length >= 50 ? '50+' : refFind.at.length})</span> <button class="link" data-act="find-next">Next</button>` : '';
    return where + nav;
  }
  function doFind(q) {
    q = q.trim();
    if (!q) { refFind = null; render(); return; }
    const m = q.match(/^#\s*(\d+)$/);
    if (m) {
      const p = +m[1];
      refFind = p >= 1 && p < PI.length ? { q, at: [p], k: 0, len: 1, pos: true } : { q, at: [], k: 0, err: `Pick a position from 1 to ${num(PI.length - 1)}.` };
    } else {
      const d = q.replace(/\D/g, '');
      if (!d) { refFind = { q, at: [], k: 0, err: 'Type some digits, or # and a position (like #762).' }; render(); return; }
      // search in the decimals (skip the leading 3 unless the search starts with 31)
      const at = C.findAll(PI, d, 50).filter((p) => p > 0 || d.startsWith('31'));
      refFind = { q, at, k: 0, len: d.length };
    }
    render();
  }
  function scrollToDigit(p) {
    setTimeout(() => {
      const el = app.querySelector(`[data-i="${p}"]`);
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 30);
  }

  /* ---------- Settings ---------- */
  let installEvt = null, offlineVoice;
  function seg(name, val, opts) {
    return `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="${String(st[name]) === String(v) ? 'on' : ''}" data-set="${name}" data-val="${v}" aria-pressed="${String(st[name]) === String(v)}">${l}</button>`).join('')}</div>`;
  }
  function toggle(name, label, sub) {
    return `<label class="tog"><span><b>${label}</b>${sub ? `<span class="small muted">${sub}</span>` : ''}</span><input type="checkbox" data-tog="${name}"${st[name] ? ' checked' : ''}></label>`;
  }
  /* ---------- updates: ask the server for its build, and install it if newer ---------- */
  let updMsg = '';
  function setUpd(m) { updMsg = m; const el = $('upd'); if (el) el.textContent = m; }
  async function forceReload() {
    // The hard way: forget the stored copy entirely and load everything again from the server.
    try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); } catch (e) { /* none */ }
    try { const ks = await caches.keys(); await Promise.all(ks.filter((k) => k.startsWith('pi-')).map((k) => caches.delete(k))); } catch (e) { /* none */ }
    location.reload();
  }
  async function checkUpdate() {
    if (navigator.onLine === false) { setUpd('You seem to be offline. Try again when you are connected.'); return; }
    setUpd('Checking…');
    const cur = window.PI_VERSION ? window.PI_VERSION.build : 0;
    let latest = null;
    try {
      const r = await fetch('js/version.js?check=' + Date.now(), { cache: 'no-store' });
      const m = r.ok && (await r.text()).match(/build:\s*(\d+)/);
      latest = m ? +m[1] : null;
    } catch (e) { /* unreachable */ }
    if (latest == null) { setUpd('Could not reach the server. Try again later.'); return; }
    if (latest <= cur) { setUpd(`✓ You have the latest version (build ${cur}).`); return; }
    setUpd(`Updating to build ${latest}…`);
    // The usual way: the new service worker installs and takes over, and the page reloads (see below).
    try { const reg = 'serviceWorker' in navigator && (await navigator.serviceWorker.getRegistration()); if (reg) await reg.update(); } catch (e) { /* fall through */ }
    setTimeout(forceReload, 8000);
  }
  function VIEWS_settings() {
    const ver = window.PI_VERSION ? `Build ${window.PI_VERSION.build} · ${window.PI_VERSION.builtAt.slice(0, 10)}` : '';
    const h = `<header class="top"><div><div class="title">Settings</div></div></header>
      <section class="card"><h2>Learning</h2>
        <div class="field"><span>New digits each day <span class="small muted">(about; lessons take whole phrases)</span></span><div class="stepper"><button data-act="per-day" data-d="-1" aria-label="Fewer">−</button><b>${st.perDay}</b><button data-act="per-day" data-d="1" aria-label="More">+</button></div></div>
        <div class="field col"><span>Split the digits into</span>
          <div class="seg" role="group">${[['p', 'Phrases'], ['f', 'Fixed groups']].map(([m, l]) => `<button class="${st.phrasing[0] === m ? 'on' : ''}" data-act="phr-mode" data-m="${m}" aria-pressed="${st.phrasing[0] === m}">${l}</button>`).join('')}</div>
          <div class="seg" role="group">${(st.phrasing[0] === 'p' ? [4, 5, 6] : [3, 4, 5, 6]).map((n) => `<button class="${+st.phrasing.slice(1) === n ? 'on' : ''}" data-act="phr-len" data-n="${n}" aria-pressed="${+st.phrasing.slice(1) === n}">${st.phrasing[0] === 'p' ? 'about ' : ''}${n}</button>`).join('')}</div>
          <span class="small muted">${st.phrasing[0] === 'p' ? 'Phrases follow the patterns in the digits: a little longer or shorter to keep a pattern whole or end on a 0.' : 'Every group has the same length.'}</span>
          <div class="preview">${digitsHTML(0, 61)}…</div></div>
        <label class="tog"><span><b>Break at every 50th digit</b><span class="small muted">A phrase always ends at #50, #100, #150… so milestones are easy to find.</span></span><input type="checkbox" data-act="phr-50"${st.break50 ? ' checked' : ''}></label>
        <div class="field"><span>Your own phrase breaks: <b>${Object.keys(st.cutsBy[st.phrasing] || {}).length}</b> <span class="small muted">(for this style)</span></span>
          ${Object.keys(st.cutsBy[st.phrasing] || {}).length ? '<button class="btn small-btn ghost" data-act="phr-reset">Undo all</button>' : ''}</div>
        <p class="small muted">Change breaks in the Digits tab (✂️ Edit phrasing) or while learning.</p>
        ${V.supported ? `<div class="field col"><span>Challenges and buttons start with</span>${seg('input', st.input, [['', '🎤 Voice'], ['keys', '⌨️ Keypad']])}</div>` : ''}
        <div class="field col"><span>After a mistake, show the right digit</span>${seg('reveal', st.reveal, [['now', 'At once'], ['two', 'After 2 tries'], ['ask', 'When I ask']])}</div>
        ${toggle('colors', 'Colour digits', 'Each digit gets its own colour. Some people remember colours well.')}</section>
      <section class="card"><h2>Sound and feel</h2>
        ${toggle('sound', 'Sounds', 'A buzz for a mistake, a chime when you finish.')}
        ${toggle('tick', 'Click on every right digit')}
        ${toggle('vibrate', 'Vibrate on a mistake', 'On phones that support it.')}
        <div class="field col"><span>Theme</span>${seg('theme', st.theme, [['', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}</div></section>
      <section class="card"><h2>Voice</h2>
        ${V.supported ? `<div class="field col"><span>Language you recite in</span><select data-sel="voiceLang">${LANGS.map(([v, l]) => `<option value="${v}"${st.voiceLang === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <p class="small muted" id="offline-voice">${offlineVoiceText()}</p>` : `<p class="muted">${voiceNote()}</p>`}</section>
      <section class="card"><h2>Progress</h2>
        <div class="field"><span>Your PR: <b>${num(st.known)}</b> <span class="small muted">(set by reciting)</span></span></div>
        <div class="field"><span>Learning to: <b>#${num(st.learned)}</b></span><button class="btn small-btn ghost" data-act="set-learned">Change</button></div>
        <div class="row2"><button class="btn ghost" data-act="export">Save a backup</button><label class="btn ghost filebtn">Restore backup<input type="file" accept="application/json,.json" data-file="import" hidden></label></div>
        <button class="btn danger" data-act="reset">Start over</button></section>
      <section class="card"><h2>About</h2><p class="muted">Pi by Heart keeps everything on this device and works offline${installEvt ? '' : ' (on iPhone: Share → Add to Home Screen to install it)'}.</p>
        ${installEvt ? '<button class="btn" data-act="install">Install the app</button>' : ''}
        <div class="field"><span class="small muted">${ver}</span><button class="btn small-btn ghost" data-act="check-update">Check for updates</button></div>
        <p class="small muted" id="upd" aria-live="polite">${esc(updMsg)}</p></section>`;
    return page('settings', h);
  }
  // Asking the browser about on-device recognition only when the person taps: some browsers crash the tab on it.
  function checkOfflineVoice() {
    if (!V.supported) return;
    V.offlineStatus(st.voiceLang).then((s) => {
      offlineVoice = s;
      const local = s === 'available';
      if (local !== st.voiceLocal) { st.voiceLocal = local; save(); }
      const el = $('offline-voice'); if (el) el.innerHTML = offlineVoiceText();
    });
  }
  function offlineVoiceText() {
    if (offlineVoice === 'available') return '✓ Recognition for this language runs on your device, so voice works offline.';
    if (offlineVoice === 'downloadable') return 'Your browser can download offline speech recognition for this language. <button class="link" data-act="voice-dl">Download it</button>';
    if (offlineVoice === 'downloading') return 'Downloading offline speech recognition…';
    if (offlineVoice === undefined) return 'Voice recognition is done by your browser and may need an internet connection. The keypad always works offline. <button class="link" data-act="voice-check">Check if voice can work offline here</button>';
    return 'Voice recognition is done by your browser and may need an internet connection. The keypad always works offline.';
  }

  /* ---------- wake lock (keep the screen on while reciting) ---------- */
  let wake = null;
  async function keepAwake() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { wake = null; } }
  function releaseWake() { if (wake) { wake.release().catch(() => {}); wake = null; } }

  function startVoice() {
    const R = session;
    R.vstate = 'starting'; R.verr = '';
    if (!navigator.onLine && !st.voiceLocal) R.verr = 'You seem to be offline; voice may not work. The keypad below always does.';
    const ok = V.start({
      lang: st.voiceLang, local: st.voiceLocal,
      onStream: (d, stable) => { if (session === R) voiceStream(d, stable); },
      // Each recognition session starts where the person is now; guesses are matched against what comes next.
      onSession: () => { if (session === R) { R.vStart = R.m.pos; R.vFed = ''; R.vSnaps = []; R.vSnapBase = 0; } },
      pick: (alts, before) => (session === R ? C.pickAlternative(alts, R.m.d, (R.vStart || 0) + before) : 0),
      onText: (t) => { if (session === R) { R.heard = t; updateVoice(); } },
      onState: (s) => { if (session === R) { R.vstate = s === 'off' && R.vstate === 'paused' ? 'paused' : s; if (s === 'on') R.verr = ''; updateVoice(); } },
      onError: (e) => { if (session === R) { R.verr = VOICE_ERR[e] || 'Voice recognition stopped (' + e + ').'; R.vstate = 'off'; updateVoice(); } },
    });
    if (!ok) { R.verr = 'Could not start the microphone.'; R.vstate = 'off'; }
    keepAwake(); updateVoice();
  }
  const VOICE_ERR = {
    'not-allowed': 'Microphone access is blocked. Allow it in the browser\'s site settings, or use the keypad.',
    'service-not-allowed': 'Voice recognition isn\'t allowed here. Use the keypad instead.',
    network: 'Voice recognition needs an internet connection in this browser. Use the keypad while offline.',
    'audio-capture': 'No microphone was found.',
    'language-not-supported': 'This language isn\'t supported for voice. Pick another in Settings.',
  };

  /* ---------- actions ---------- */
  function segsFor(kind) {
    const L = st.learned;
    if (kind === 'full') return [{ start: 0, end: L + 1, label: 'From the start' }];
    if (kind === 'latest') { const a = Math.max(1, L - 19); return [{ start: a, end: L + 1, label: 'Latest digits' }]; }
    if (kind === 'weak') return C.weakSegments(st.weak, L, 6);
    return [];
  }
  const ACTIONS = {
    close() {
      if (session && session.type === 'run') {
        const R = session;
        if (R.open && R.m.pos > R.segs[0].start) { finishRun(false); return; }
        if (runDone() > 0 && !confirm('Stop now? This round won\'t count as finished.')) return;
        if (runDone() > 0) { finishRun(false); return; }
      }
      if (session && session.type === 'learn' && session.si > 0 && !confirm('Stop this lesson? You can start it again any time.')) return;
      endSession(); session = null; go('today');
    },
    home() { session = null; go('today'); },
    learn() { startLesson(); },
    'next-step': nextStep,
    'edit-cuts'() { session.editing = !session.editing; render(); },
    cut(b) { toggleCut(+b.dataset.p); afterCut(); },
    split(b) { const i = +b.dataset.p; if (!PH.isStart(i)) toggleCut(i); afterCut(); },
    lsize(b) {
      const L = session; if (!L || L.type !== 'learn') return;
      if (+b.dataset.d > 0) { if (L.end < PI.length) setLessonEnd(L, PH.bounds(PH.at(L.end))[1]); }
      else { const p = PH.starts[PH.at(L.end - 1)]; if (p > L.start) setLessonEnd(L, p); }
      render();
    },
    'lsize-to'(b) { const L = session; if (L && L.type === 'learn') { setLessonEnd(L, +b.dataset.end); render(); } },
    'ref-edit'() { refEdit = !refEdit; const info = $('digit-info'); if (info) info.hidden = true; renderRefInPlace(); },
    'phr-mode'(b) { const n = +st.phrasing.slice(1); st.phrasing = b.dataset.m + (b.dataset.m === 'p' ? Math.max(4, n) : n); rebuildPhrases(); save(); render(); },
    'phr-len'(b) { st.phrasing = st.phrasing[0] + b.dataset.n; rebuildPhrases(); save(); render(); },
    'phr-50'() { st.break50 = !st.break50; rebuildPhrases(); save(); render(); },
    'phr-reset'() {
      if (!confirm('Forget your own phrase breaks for this style?')) return;
      delete st.cutsBy[st.phrasing]; rebuildPhrases(); save(); render();
    },
    note(b) {
      const p = +b.dataset.p, q = +b.dataset.q;
      const v = prompt(`Your own way to remember ${PI.slice(p, q)} (leave empty to remove):`, st.notes[p] || '');
      if (v == null) return;
      if (v.trim()) st.notes[p] = v.trim().slice(0, 200); else delete st.notes[p];
      save();
      if (route() === 'digits') { const info = $('digit-info'); if (info) info.hidden = true; toast('Hint saved.'); } else render();
    },
    'voice-check'(b) { b.textContent = 'Checking…'; checkOfflineVoice(); },
    'info-close'() { const info = $('digit-info'); if (info) info.hidden = true; },
    listen() { const s = session.steps[session.si]; S.say(PI.slice(s.a, s.b).replace(/^3/, '3.'), st.voiceLang); },
    check(b) { startRun(C.checkPlan(st.learned, st.weak), { purpose: 'check', input: b.dataset.input, title: 'Daily check' }); },
    'recite-start'(b) { startRun([{ start: 0, end: PI.length, label: '' }], { purpose: 'recite', input: b.dataset.input, title: 'Recite π', open: true }); },
    'c-carry'(b) { startRun(C.spotSegments(st.learned, 5, 10).map((g) => Object.assign(g, { carry: true, label: 'Carry on' })), { purpose: 'practice', input: b.dataset.input, title: 'Carry on from here' }); },
    'c-blanks'(b) { startRun(C.blankSegments(st.learned, 5), { purpose: 'practice', input: b.dataset.input, title: 'Fill in the blanks' }); },
    weak(b) { startRun(segsFor('weak'), { purpose: 'practice', input: b.dataset.input, title: 'Weak spots' }); },
    'p-full'(b) { startRun(segsFor('full'), { purpose: 'practice', input: b.dataset.input, title: 'From the start' }); },
    'p-latest'(b) { startRun(segsFor('latest'), { purpose: 'practice', input: b.dataset.input, title: 'Latest digits' }); },
    'drill-mistakes'(b) {
      const L = st.learned, ps = [...new Set(session.mistakes.map((m) => m.pos))].filter((p) => p <= L).slice(0, 8);
      const segs = ps.map((p) => ({ start: Math.max(0, p - 3), end: Math.min(L + 1, p + 5), label: 'Mistake at ' + posLabel(p) }));
      startRun(segs, { purpose: 'practice', input: b.dataset.input || prefInput(), title: 'Your mistakes' });
    },
    recite(b) {
      const f = app.querySelector('[data-form="recite-from"]');
      let start = 0;
      if (f && f.elements.from.value === 'n') start = Math.max(1, Math.min(PI.length - 1, parseInt(f.elements.n.value, 10) || 1));
      startRun([{ start, end: PI.length, label: start ? 'Recite' : '' }], { purpose: 'recite', input: b.dataset.input, title: 'Recite π', open: true });
    },
    hint,
    finish() { finishRun(false); },
    pause() { const R = session; V.stop(); R.vstate = 'paused'; releaseWake(); updateVoice(); },
    resume() { startVoice(); },
    'toggle-colors'() { st.colors = !st.colors; save(); render(); },
    jump(b) { refFind = { q: '#' + b.dataset.to, at: [+b.dataset.to], k: 0, len: 1, pos: true }; render(); },
    'find-next'() { if (!refFind) return; refFind.k = (refFind.k + 1) % refFind.at.length; render(); },
    'ref-more'() { refMore(); },
    'per-day'(b) { st.perDay = Math.max(1, Math.min(60, st.perDay + +b.dataset.d)); save(); render(); },
    'set-learned'() {
      const v = prompt('Learning mark: how many digits after the point have you been taught? (Your PR only changes by reciting.)', st.learned);
      if (v == null) return;
      const n = parseInt(v, 10);
      if (!(n >= 0 && n < PI.length)) { toast('Enter a number from 0 to ' + num(PI.length - 1) + '.'); return; }
      st.learned = n; st.known = Math.min(st.known, n); save(); render();
    },
    reset() {
      if (!confirm('Erase all progress and settings on this device?')) return;
      const theme = st.theme; st = Object.assign({}, DEFAULTS, { created: Date.now(), theme }); save(); applySettings(); go('today');
    },
    export() {
      const blob = new Blob([JSON.stringify(st, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'pi-by-heart-' + todayKey() + '.json';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    async install() { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; render(); },
    async 'voice-dl'() { offlineVoice = 'downloading'; const el = $('offline-voice'); if (el) el.innerHTML = offlineVoiceText(); await V.installOffline(st.voiceLang); checkOfflineVoice(); },
    reload() { location.reload(); },
    'check-update'() { checkUpdate(); },
  };

  /* ---------- events ---------- */
  function onDigit(ch) {
    if (!session) return;
    if (session.type === 'learn') lessonKey(ch);
    else if (session.type === 'run') runFeed(ch, false);
  }
  document.addEventListener('pointerdown', () => S.unlock(), { once: true });
  app.addEventListener('click', (e) => {
    const k = e.target.closest('[data-key]');
    if (k) { e.preventDefault(); S.unlock(); onDigit(k.dataset.key); k.classList.remove('press'); void k.offsetWidth; k.classList.add('press'); return; }
    const b = e.target.closest('[data-act]');
    if (b && ACTIONS[b.dataset.act]) { e.preventDefault(); S.unlock(); ACTIONS[b.dataset.act](b); return; }
    const sb = e.target.closest('[data-set]');
    if (sb) { const n = sb.dataset.set, v = sb.dataset.val; st[n] = typeof DEFAULTS[n] === 'number' ? +v : v; save(); applySettings(); render(); return; }
    const d = e.target.closest('[data-i]');
    if (d && refEdit) return;
    if (d) {
      const i = +d.dataset.i, info = $('digit-info');
      if (info && i >= 1) {
        const [p, q] = PH.bounds(PH.at(i)), ht = hintTexts(p, q);
        info.hidden = false;
        info.innerHTML = `<button class="icon-btn x" data-act="info-close" aria-label="Close">✕</button><b>${posLabel(i)} is ${PI[i]}</b>${i <= st.known ? ' · known' : i <= st.learned ? ' · learning' : ''}
          <div class="pdig">${digitsHTML(p, q)}</div><ul class="phints">${ht.note ? `<li class="mine">✏️ ${esc(ht.note)}</li>` : ''}${ht.auto.map((t) => `<li>💡 ${esc(t)}</li>`).join('')}</ul>
          <button class="link small" data-act="note" data-p="${p}" data-q="${q}">${ht.note ? 'Edit your hint' : '✏️ Add your own hint'}</button>`;
      }
    }
  });
  document.body.addEventListener('click', (e) => { const b = e.target.closest('#toast [data-act]'); if (b && ACTIONS[b.dataset.act]) ACTIONS[b.dataset.act](b); });
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.tog) { st[t.dataset.tog] = t.checked; save(); applySettings(); if (t.dataset.tog === 'colors') render(); return; }
    if (t.dataset.sel) { st[t.dataset.sel] = t.value; if (t.dataset.sel === 'voiceLang') { st.voiceLocal = false; offlineVoice = undefined; } save(); render(); return; }
    if (t.dataset.file === 'import' && t.files[0]) {
      t.files[0].text().then((txt) => {
        const o = JSON.parse(txt);
        if (typeof o !== 'object' || typeof o.learned !== 'number') throw new Error('bad');
        if (!confirm(`Replace your progress with this backup (${num(o.learned)} digits learned)?`)) return;
        st = Object.assign({}, DEFAULTS, o); save(); applySettings(); toast('Backup restored.'); go('today');
      }).catch(() => toast('That file isn\'t a Pi by Heart backup.'));
    }
    if (t.name === 'n' && t.form && t.form.dataset.form === 'recite-from') t.form.elements.from.value = 'n';
  });
  app.addEventListener('focusin', (e) => { const t = e.target; if (t.name === 'n' && t.form && t.form.dataset.form === 'recite-from') t.form.elements.from.value = 'n'; });
  app.addEventListener('submit', (e) => {
    const f = e.target; e.preventDefault();
    if (f.dataset.form === 'find') doFind(f.elements.q.value);
    if (f.dataset.form === 'relearn') {
      const L = st.learned, a = Math.max(1, Math.min(L, +f.elements.a.value || 1)), b = Math.max(a, Math.min(L, +f.elements.b.value || L));
      session = { type: 'learn', start: a, end: b + 1, steps: C.lessonSteps(a, b + 1, joinFrom(a)), si: 0, locked: false, msg: '', relearn: true };
      enterStep(); go('learn');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key) && session && (session.type === 'learn' || session.type === 'run')) { e.preventDefault(); S.unlock(); onDigit(e.key); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !(e.target.closest && e.target.closest('button')) && session && session.type === 'learn' && session.steps[session.si].kind === 'look') { e.preventDefault(); nextStep(); return; }
    if (e.key === 'Escape' && session && session.type !== 'result') ACTIONS.close();
  });
  window.addEventListener('hashchange', render);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (route() === 'today' || route() === 'settings') render(); });
  window.addEventListener('appinstalled', () => { installEvt = null; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && session && session.type === 'run' && session.input === 'voice' && session.vstate === 'on') keepAwake(); });
  let rowLen = refRowLen();
  window.addEventListener('resize', () => { const n = refRowLen(); if (n !== rowLen) { rowLen = n; if (route() === 'digits') render(); } });

  // finishing a lesson that was a relearn must not add new digits: handled by Math.max in finishLesson
  const VIEWS = { today: VIEWS_today, learn: VIEWS_learn, run: VIEWS_run, result: VIEWS_result, challenges: VIEWS_challenges, practice: VIEWS_challenges, recite: VIEWS_recite, digits: VIEWS_digits, settings: VIEWS_settings };

  /* ---------- offline: service worker ---------- */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return;
      if (session && session.type !== 'result') toast('A new version is ready.', { act: 'reload', label: 'Reload' });
      else location.reload();
    });
  }
  render();
})();
