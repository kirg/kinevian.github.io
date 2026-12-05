/* Pi by Heart: screens and flow. State lives in localStorage; everything works offline. */
(function () {
  'use strict';
  const PI = window.PI_DIGITS, C = window.PiCore, S = window.PiSound, V = window.PiVoice;
  const KEY = 'pi-by-heart-v1';
  const DEFAULTS = {
    v: 1, learned: 0, perDay: 5, group: 5, sound: true, tick: false, vibrate: true, colors: false,
    reveal: 'two', voiceLang: 'en-US', voiceLocal: false, theme: '', best: 0, days: {}, weak: {}, created: 0,
  };
  const LANGS = [['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-IN', 'English (India)'], ['en-AU', 'English (Australia)'],
    ['en-CA', 'English (Canada)'], ['en-IE', 'English (Ireland)'], ['en-NZ', 'English (New Zealand)'], ['en-ZA', 'English (South Africa)']];

  /* ---------- state ---------- */
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
    s = Object.assign({}, DEFAULTS, s);
    if (!s.created) s.created = Date.now();
    return s;
  }
  let st = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { toast('Could not save progress on this device.'); } }
  function applySettings() {
    S.enabled = st.sound; S.vibrate = st.vibrate;
    if (st.theme) document.documentElement.dataset.theme = st.theme; else delete document.documentElement.dataset.theme;
  }
  applySettings();
  const todayKey = () => C.dayKey();
  function day() { const k = todayKey(); return st.days[k] || (st.days[k] = {}); }

  /* ---------- small helpers ---------- */
  const app = document.getElementById('app');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, w, ws) => n + ' ' + (n === 1 ? w : (ws || w + 's'));
  const num = (n) => n.toLocaleString('en-US');
  const $ = (id) => document.getElementById(id);
  function gapBefore(i, a) { return i > a && i > 1 && (i - 1) % st.group === 0; }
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
    practice: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    recite: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    digits: '<path d="M5 7h14M9 7v11M15 7v8.5c0 1.5.8 2.5 2.5 2.5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
  const TABS = [['today', 'Today'], ['practice', 'Practice'], ['recite', 'Recite'], ['digits', 'Digits'], ['settings', 'Settings']];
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
  function voiceButtons(act, label) {
    return `<div class="row2"><button class="btn primary" data-act="${act}" data-input="keys">⌨️ Type ${label || 'it'}</button>
      ${V.supported ? `<button class="btn" data-act="${act}" data-input="voice">🎤 Say ${label || 'it'}</button>` : ''}</div>`;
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
  function learnedStrip(n) {
    if (n === 0) return `<div class="strip">${digitsHTML(0, 1)}</div>`;
    if (n <= 60) return `<div class="strip">${digitsHTML(0, n + 1)}</div>`;
    return `<div class="strip">${digitsHTML(0, 1)}<span class="dg muted">…</span>${digitsHTML(n - 39, n + 1)}</div>`;
  }
  function VIEWS_today() {
    const L = st.learned, d = st.days[todayKey()] || {}, streak = C.streak(st.days, todayKey());
    const nextM = C.nextMilestone(L), prevM = C.prevMilestone(L);
    const pct = nextM ? Math.round(100 * (L - prevM) / (nextM - prevM)) : 100;
    const ch = C.nextChunk(L, st.perDay, PI.length);
    let h = `<header class="top"><div><div class="title">Pi by Heart</div><div class="lead">${L ? 'A few digits of π a day.' : 'Learn π, a few digits a day.'}</div></div>
      <div class="pi-badge" aria-hidden="true">π</div></header>`;
    h += `<section class="card hero"><div class="big">${num(L)}</div><div class="muted">${L === 1 ? 'digit' : 'digits'} after the point${L ? ' you know' : ''}</div>
      ${learnedStrip(L)}
      <div class="stats"><span>🔥 ${plural(streak, 'day')} streak</span>${nextM ? `<span>Next: ${num(nextM)}${nextM === 762 ? ' (Feynman point)' : ''}</span>` : ''}</div>
      ${nextM ? `<div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>` : ''}</section>`;
    if (L === 0) {
      h += `<section class="card"><h2>Start here</h2><p>Each day you learn a small chunk of new digits (${st.perDay} by default) and check that you still know the earlier ones.
        Your first chunk is <b>3.14159</b>.</p><button class="btn primary" data-act="learn">Learn the first ${st.perDay} digits</button></section>
        <section class="card"><h2>Already know some?</h2><p>Recite as far as you can. If you get further than ${plural(st.perDay, 'digit')}, you can start from there.</p>
        ${voiceButtons('placement')}</section>`;
      return page('today', h);
    }
    // 1. daily check
    const full = L <= C.FULL_CHECK_MAX;
    h += `<section class="card"><div class="step-h"><span class="stepn${d.check ? ' done' : ''}">${d.check ? '✓' : '1'}</span><h2>Daily check</h2></div>`;
    if (d.check) {
      h += `<p>Done: ${plural(d.check.digits, 'digit')}, ${d.check.mistakes ? plural(d.check.mistakes, 'mistake') : 'no mistakes'} (${fmtTime(d.check.ms)}).</p>
        <button class="btn ghost" data-act="check" data-input="keys">Check again</button>`;
    } else {
      h += `<p class="muted">${full ? `Recite all ${plural(L, 'digit')} from 3.14… The moment one is wrong you'll hear a buzz; fix it and carry on.`
        : 'A few spot checks across what you know, your weak spots and your latest 30 digits.'}</p>${voiceButtons('check')}`;
    }
    h += '</section>';
    // 2. learn
    h += `<section class="card"><div class="step-h"><span class="stepn${d.learned ? ' done' : ''}">${d.learned ? '✓' : '2'}</span><h2>New digits</h2></div>`;
    if (ch.start >= PI.length) h += '<p>You have learned every digit in this app. Remarkable.</p>';
    else if (d.learned) {
      h += `<p>You learned ${plural(d.learned, 'new digit')} today. Feeling strong?</p>
        <button class="btn ghost" data-act="learn">Learn ${ch.end - ch.start} more (#${num(ch.start)}–${num(ch.end - 1)})</button>`;
    } else {
      h += `<p class="muted">Digits #${num(ch.start)}–${num(ch.end - 1)}: <span class="hidden-digits">${'•'.repeat(ch.end - ch.start)}</span></p>
        ${!d.check ? '<p class="small muted">Tip: do the check first, then learn.</p>' : ''}
        <button class="btn primary" data-act="learn">Learn today's ${ch.end - ch.start}</button>`;
    }
    h += '</section>';
    const weak = C.weakList(st.weak, L);
    if (weak.length) h += `<section class="card slim"><p>${plural(weak.length, 'weak spot')} to polish.</p><button class="btn ghost" data-act="weak" data-input="keys">Practise them</button></section>`;
    if (installEvt) h += `<section class="card slim"><p>Install the app to use it offline, like any other app.</p><button class="btn ghost" data-act="install">Install</button></section>`;
    return page('today', h);
  }

  /* ---------- Lessons ---------- */
  const STEP_TEXT = {
    look: (s) => s.a === 0 ? 'Here is how π begins. Read the digits out loud a few times.' : `New digits #${num(session.start)}–${num(s.b - 1)}. Read them out loud a few times, as a little rhythm.`,
    copy: () => 'Type them while you can still see them.',
    fade: () => 'Some are hidden now. Type all of them.',
    recall: (s) => s.a === 0 ? 'Now from memory, starting with the 3.' : 'Now from memory.',
    join: (s) => s.a === 0 ? 'Join them on: type π from the beginning.' : `Join them on: type from digit #${num(s.a)} to #${num(s.b - 1)}.`,
  };
  function startLesson() {
    const ch = C.nextChunk(st.learned, st.perDay, PI.length);
    if (ch.start >= PI.length) return;
    session = { type: 'learn', start: ch.start, end: ch.end, steps: C.lessonSteps(ch.start, ch.end), si: 0, locked: false, msg: '' };
    enterStep(); go('learn');
  }
  function enterStep() { const L = session, s = L.steps[L.si]; L.pos = s.a; L.errs = 0; L.wrong = null; }
  function slotsHTML() {
    const L = session, s = L.steps[L.si];
    let h = '';
    const ctxFrom = Math.max(0, s.a - 6);
    if (s.a > 0) h += `<span class="ctx">${s.a - 6 > 0 ? '…' : ''}${digitsHTML(ctxFrom, s.a)}</span>`;
    for (let i = s.a; i < s.b; i++) {
      if (gapBefore(i, s.a) || (i === s.a && s.a > 1 && (i - 1) % st.group === 0)) h += '<span class="gap"> </span>';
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
      <p class="instr">${STEP_TEXT[s.kind](s)}</p>
      <div class="card slots-card"><div class="slots" id="slots">${slotsHTML()}</div></div>
      <p class="msg" id="msg" aria-live="polite">${esc(L.msg)}</p>`;
    if (s.kind === 'look') {
      body += `<div class="stack">${S.canSpeak ? '<button class="btn" data-act="listen">🔊 Listen</button>' : ''}
        <button class="btn primary" data-act="next-step">I've read them →</button></div>`;
    } else body += keypad();
    return focusPage(`Learn #${num(L.start)}–${num(L.end - 1)}`, body);
  }
  function updateLesson() { const el = $('slots'); if (el) el.innerHTML = slotsHTML(); const m = $('msg'); if (m) { m.textContent = session.msg; m.className = 'msg' + (session.msgCls ? ' ' + session.msgCls : ''); } }
  function lessonKey(ch) {
    const L = session, s = L.steps[L.si];
    if (s.kind === 'look' || L.locked) return;
    if (ch === PI[L.pos]) {
      L.pos++; L.wrong = null; L.msg = ''; L.msgCls = '';
      if (st.tick) S.tick();
      if (L.pos >= s.b) stepDone();
    } else {
      L.errs++; L.wrong = { pos: L.pos, ch }; S.error();
      L.msg = `Not ${ch}. It's ${PI[L.pos]}: type it to go on.`; L.msgCls = 'bad';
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

  /* ---------- Runs: checks, practice and recitals (keypad or voice) ---------- */
  function startRun(segs, o) {
    if (!segs.length) return;
    session = { type: 'run', segs, si: 0, purpose: o.purpose, input: o.input, title: o.title, open: !!o.open,
      t0: Date.now(), mistakes: [], covered: [], locked: false, msg: '', msgCls: '', heard: '', vstate: 'off', verr: '', lastErrAt: 0, reveal: null, flash: null };
    newMatcher();
    go('run');
    if (o.input === 'voice') startVoice();
  }
  function newMatcher() {
    const R = session, sg = R.segs[R.si];
    R.m = new C.Matcher(PI, sg.start, { end: sg.end, lookback: R.input === 'voice' ? 14 : 0, dropAfterError: R.input === 'voice' });
  }
  const runTotal = () => session.segs.reduce((n, s) => n + s.end - s.start, 0);
  function runDone() { const R = session; return R.segs.slice(0, R.si).reduce((n, s) => n + s.end - s.start, 0) + (R.m.pos - R.segs[R.si].start); }
  function tapeHTML() {
    const R = session, sg = R.segs[R.si], m = R.m, pos = m.pos;
    let h = '';
    const from = Math.max(sg.start, pos - 150);
    if (from > sg.start) h += '<span class="dg muted">…</span>';
    else if (sg.start > 0) h += `<span class="ctx">${sg.start > 6 ? '…' : ''}${digitsHTML(Math.max(0, sg.start - 6), sg.start)}</span>`;
    if (from > 1 && from < pos && (from - 1) % st.group === 0) h += '<span class="gap"> </span>';
    h += digitsHTML(from, pos, (i) => m.errorsAt.has(i) ? 'slipped' : '');
    if (pos < m.end) {
      if (gapBefore(pos, from - 1)) h += '<span class="gap"> </span>';
      let cls = 'cursor', ch = '';
      if (R.reveal === pos) { cls += ' reveal'; ch = PI[pos]; }
      else if (R.flash && R.flash.pos === pos) { cls += ' wrong'; ch = R.flash.ch === '?' ? '' : R.flash.ch; }
      h += `<span class="${cls}">${ch}</span>`;
      if (pos === 0) h += '<span class="dot">.</span>';
    }
    return h;
  }
  function runStatus() {
    const R = session, pos = R.m.pos, mis = R.mistakes.length + R.m.mistakes.length;
    const prog = R.open ? '' : `<span>${num(runDone())} / ${num(runTotal())}</span>`;
    return `<span>Next: <b>${pos >= R.m.end ? '—' : posLabel(pos)}</b></span><span class="${mis ? 'badn' : ''}">${plural(mis, 'mistake')}</span>${prog}`;
  }
  function voicePanel() {
    const R = session;
    if (R.input !== 'voice') return '';
    const on = R.vstate === 'on';
    return `<div class="voice${on ? ' on' : ''}" id="voice"><div class="mic" aria-hidden="true">🎤</div>
      <div class="vtext"><b>${R.verr ? 'Microphone off' : on ? 'Listening…' : R.vstate === 'paused' ? 'Paused' : 'Starting…'}</b>
      <span class="small muted">${esc(R.verr || (R.heard ? '“' + R.heard + '”' : 'Say the digits one by one: “one, four, one, five…”'))}</span></div>
      <button class="btn small-btn" data-act="${on || R.vstate === 'starting' ? 'pause' : 'resume'}">${on ? 'Pause' : 'Resume'}</button></div>`;
  }
  function VIEWS_run() {
    const R = session, sg = R.segs[R.si];
    const segInfo = R.segs.length > 1 ? `<span class="pill">${R.si + 1}/${R.segs.length}</span>` : '';
    const intro = sg.start === 0 && !R.open ? `<p class="instr">From 3.14… up to digit #${num(sg.end - 1)}.</p>` : R.open && sg.start === 0 ? '<p class="instr">From 3.14… as far as you can.</p>' : '';
    let body = `${intro}${R.segs.length > 1 || sg.start > 0 ? `<p class="instr">${esc(sg.label || '')}${sg.start > 0 ? ` — go on from ${posLabel(sg.start)}${R.open ? '' : ` to #${num(sg.end - 1)}`}` : ''}</p>` : ''}
      <div class="runstat" id="runstat">${runStatus()}</div>
      <div class="card tape-card"><div class="tape" id="tape">${tapeHTML()}</div></div>
      <p class="msg" id="msg" aria-live="assertive">${esc(R.msg)}</p>
      ${voicePanel()}`;
    const finishBtn = R.open ? '<button class="key fn" data-act="finish">Finish</button>' : '';
    if (R.input === 'keys') body += keypad({ hint: true, right: finishBtn });
    else body += `<details class="padbox"><summary>Use the keypad</summary>${keypad({ hint: true })}</details>
      <div class="stack">${!R.open ? '<button class="btn ghost" data-act="hint">Hint: show the next digit</button>' : ''}${R.open ? '<button class="btn primary" data-act="finish">Finish</button>' : ''}</div>`;
    return focusPage(esc(R.title), body, segInfo);
  }
  function updateRun() {
    const R = session; if (!R || R.type !== 'run') return;
    const t = $('tape'); if (t) { t.innerHTML = tapeHTML(); t.scrollTop = t.scrollHeight; }
    const s = $('runstat'); if (s) s.innerHTML = runStatus();
    const m = $('msg'); if (m) { m.textContent = R.msg; m.className = 'msg' + (R.msgCls ? ' ' + R.msgCls : ''); }
  }
  function updateVoice() { const v = $('voice'); if (v && session && session.type === 'run') v.outerHTML = voicePanel(); }
  function shouldReveal(tries) { return st.reveal === 'now' || (st.reveal === 'two' && tries >= 2); }
  function runFeed(str, fromVoice) {
    const R = session;
    if (!R || R.type !== 'run' || R.locked) return;
    // Digits heard right after a buzz were mostly said before it: let the person react first.
    if (fromVoice && Date.now() - R.lastErrAt < 900) return;
    const evs = R.m.feed(str);
    let err = null, ok = false, resumed = null;
    evs.forEach((e) => { if (e.t === 'err') err = e; else if (e.t === 'ok') ok = true; else if (e.t === 'resume') resumed = e; });
    if (err) {
      R.lastErrAt = Date.now(); S.error();
      R.flash = { pos: err.pos, ch: err.heard };
      R.reveal = shouldReveal(err.tries) ? err.pos : (R.reveal === err.pos ? err.pos : null);
      R.msg = `✗ ${posLabel(err.pos)} isn't ${err.heard}.` + (R.reveal === err.pos ? ` It's ${err.expected}.` : ' Try again' + (fromVoice ? ', or go back a few digits.' : '.'));
      R.msgCls = 'bad';
    } else if (ok) {
      if (st.tick) S.tick();
      if (R.flash || R.reveal != null) { R.msg = resumed && resumed.from < resumed.pos ? '↺ Back on track.' : '✓'; R.msgCls = 'good'; R.msgAt = Date.now(); }
      else if (!R.msgAt || Date.now() - R.msgAt > 1500) { R.msg = ''; R.msgCls = ''; }
      R.flash = null; R.reveal = null;
    }
    if (R.m.done()) segDone();
    updateRun();
  }
  function hint() {
    const R = session; if (!R || R.type !== 'run' || R.locked || R.m.done()) return;
    if (!R.m.recovering) R.m.giveUp();
    R.reveal = R.m.pos; R.flash = null;
    R.msg = `${posLabel(R.m.pos)} is ${PI[R.m.pos]}.`; R.msgCls = 'hint';
    updateRun();
  }
  function segDone() {
    const R = session, sg = R.segs[R.si];
    R.covered.push([sg.start, R.m.pos]); R.mistakes.push(...R.m.mistakes);
    if (R.si + 1 < R.segs.length) {
      R.locked = true; S.good(); R.msg = '✓ Next one…'; R.msgCls = 'good';
      setTimeout(() => { if (session !== R) return; R.si++; R.locked = false; R.msg = ''; R.msgCls = ''; R.reveal = null; R.flash = null; newMatcher(); render(); }, 900);
    } else finishRun(true);
  }
  function finishRun(complete) {
    const R = session;
    V.stop(); releaseWake();
    if (!complete) { const sg = R.segs[R.si]; R.covered.push([sg.start, R.m.pos]); R.mistakes.push(...R.m.mistakes); }
    const digits = R.covered.reduce((n, [a, b]) => n + b - a, 0), ms = Date.now() - R.t0;
    const L = st.learned;
    const known = (p) => p <= L;
    st.weak = C.updateWeak(st.weak, R.covered.map(([a, b]) => [a, Math.min(b, L + 1)]), R.mistakes.map((m) => m.pos).filter(known));
    const res = { type: 'result', kind: 'run', purpose: R.purpose, title: R.title, complete, digits, ms, mistakes: R.mistakes, covered: R.covered, input: R.input };
    const fromStart = R.segs[0].start === 0 && R.segs.length === 1;
    if (fromStart) {
      const reached = R.m.pos - 1; // decimals reached
      const firstMiss = R.mistakes.length ? Math.min(...R.mistakes.map((m) => m.pos)) : R.m.pos;
      res.reached = Math.max(0, reached); res.clean = Math.max(0, firstMiss - 1);
      if (res.clean > st.best) { res.newBest = true; st.best = res.clean; }
      if (res.clean > L) res.offer = res.clean;
    }
    const countsAsCheck = L > 0 && complete && R.purpose === 'check' || (fromStart && L > 0 && R.m.pos > L && R.purpose !== 'check');
    if (countsAsCheck) day().check = { digits: R.purpose === 'check' ? digits : L + 1, mistakes: R.mistakes.filter((m) => known(m.pos)).length, ms };
    res.countedCheck = countsAsCheck && R.purpose !== 'check';
    if (R.purpose === 'practice') day().practice = (day().practice || 0) + 1;
    save();
    if (complete || digits > 0) S.done();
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
      const ch = C.nextChunk(st.learned, st.perDay, PI.length);
      const crossed = C.MILESTONES.filter((m) => m > R.before && m <= R.learned);
      h += `<section class="card hero center"><div class="emoji">🎉</div><div class="big">${num(R.learned)}</div><div class="muted">digits of π you know</div>
        ${learnedStrip(R.learned)}
        ${crossed.length ? `<p class="milestone">Milestone: ${num(crossed[crossed.length - 1])} digits!${crossed.includes(762) ? ' You reached the Feynman point: six 9s in a row.' : ''}</p>` : ''}</section>
        <p class="center muted">Come back tomorrow: the daily check makes it stick.</p>
        <div class="stack"><button class="btn primary" data-act="home">Done</button>
        ${ch.start < PI.length ? `<button class="btn ghost" data-act="learn">Learn ${ch.end - ch.start} more</button>` : ''}</div>`;
      return focusPage('Learned!', h);
    }
    const acc = R.digits ? Math.max(0, Math.round(100 * (R.digits - R.mistakes.length) / R.digits)) : 0;
    const perMin = R.ms > 3000 ? Math.round(R.digits / (R.ms / 60000)) : null;
    const headline = !R.complete && R.purpose !== 'recite' ? 'Stopped early' : R.mistakes.length === 0 ? 'Flawless!' : R.mistakes.length <= 2 ? 'Nicely done' : 'Keep at it';
    h += `<section class="card hero center"><div class="emoji">${R.mistakes.length === 0 && R.digits ? '🌟' : '✅'}</div><div class="title">${headline}</div>
      <div class="stats center"><span><b>${num(R.digits)}</b> digits</span><span><b>${R.mistakes.length}</b> ${R.mistakes.length === 1 ? 'mistake' : 'mistakes'}</span><span><b>${acc}%</b></span><span>${fmtTime(R.ms)}${perMin ? ` · ${perMin}/min` : ''}</span></div>
      ${R.reached != null ? `<p>You got to ${posLabel(R.reached)}${R.clean < R.reached ? `, and the first ${plural(R.clean, 'digit')} without a slip` : ' without a slip'}.${R.newBest ? ' <b>New personal best!</b>' : ''}</p>` : ''}
      ${R.countedCheck ? '<p class="ok">That counts as today\'s daily check.</p>' : ''}
      ${R.purpose === 'check' && R.complete ? '<p class="ok">Daily check done.</p>' : ''}</section>`;
    if (R.offer && R.offer > st.learned) {
      h += `<section class="card"><h2>You know more than the app thinks</h2><p>Count the first ${plural(R.offer, 'digit')} as learned? New lessons will start after them.</p>
        <button class="btn primary" data-act="accept-offer" data-n="${R.offer}">Yes, I know ${num(R.offer)}</button></section>`;
    }
    if (R.mistakes.length) h += `<section class="card"><h2>Mistakes</h2>${mistakeList(R.mistakes)}
      ${R.mistakes.some((m) => m.pos <= st.learned) ? '<button class="btn ghost" data-act="drill-mistakes">Practise these</button>' : ''}</section>`;
    h += '<div class="stack"><button class="btn primary" data-act="home">Done</button></div>';
    return focusPage(esc(R.title), h);
  }

  /* ---------- Practice ---------- */
  function VIEWS_practice() {
    const L = st.learned;
    let h = '<header class="top"><div><div class="title">Practice</div><div class="lead">Extra rounds whenever you like.</div></div></header>';
    if (L < 5) return page('practice', h + '<section class="card"><p>Learn a few digits first, then come back here to practise them.</p><button class="btn primary" data-act="learn">Learn digits</button></section>');
    const weak = C.weakList(st.weak, L);
    h += `<section class="card"><h2>From the start</h2><p class="muted">All ${plural(L, 'digit')}, from 3.14…</p>${voiceButtons('p-full')}</section>
      <section class="card"><h2>Spot checks</h2><p class="muted">Five random places: you see a few digits, then carry on for 10.</p>${voiceButtons('p-spot')}</section>
      <section class="card"><h2>Latest digits</h2><p class="muted">The last ${Math.min(20, L)} you learned (#${num(Math.max(1, L - 19))}–${num(L)}).</p>${voiceButtons('p-latest')}</section>
      <section class="card"><h2>Weak spots</h2>${weak.length ? `<p class="muted">Places you slipped recently: ${weak.slice(0, 8).map((p) => '#' + num(p)).join(', ')}${weak.length > 8 ? '…' : ''}</p>${voiceButtons('weak')}`
        : '<p class="muted">None right now. Mistakes in checks and practice show up here until you get them right again.</p>'}</section>
      <section class="card"><h2>Relearn a stretch</h2><p class="muted">Go through the learning steps again for any stretch you know.</p>
      <form class="inline" data-form="relearn"><label>From #<input type="number" inputmode="numeric" name="a" min="1" max="${L}" value="${Math.max(1, L - 9)}"></label>
      <label>to #<input type="number" inputmode="numeric" name="b" min="1" max="${L}" value="${L}"></label><button class="btn ghost">Go</button></form></section>`;
    return page('practice', h);
  }

  /* ---------- Recite ---------- */
  function VIEWS_recite() {
    const L = st.learned;
    let h = `<header class="top"><div><div class="title">Recite</div><div class="lead">Say π out loud. I'll listen and buzz at the first wrong digit.</div></div></header>
      <section class="card"><h2>How it works</h2><ul class="bullets">
        <li>Say the digits one at a time: “three, point, one, four, one, five…”</li>
        <li>A wrong digit gets a buzz. Carry on from the digit you missed, or go back a few digits and run up to it again.</li>
        <li>Keep going past what you've learned if you can: it's all checked.</li></ul></section>
      <section class="card"><h2>Start from</h2><form class="inline" data-form="recite-from">
        <label class="radio"><input type="radio" name="from" value="0" checked> The beginning</label>
        <label class="radio"><input type="radio" name="from" value="n"> Digit #<input type="number" inputmode="numeric" name="n" min="1" max="${PI.length - 1}" value="${Math.max(1, L - 9)}"></label></form>
        <div class="stack">${V.supported ? '<button class="btn primary big-btn" data-act="recite" data-input="voice">🎤 Start reciting</button>' : ''}
        <button class="btn${V.supported ? ' ghost' : ' primary'}" data-act="recite" data-input="keys">⌨️ Use the keypad instead</button></div>
        <p class="small muted" id="voice-note">${voiceNote()}</p></section>
      <section class="card slim"><p>Longest clean recital from the start: <b>${plural(st.best, 'digit')}</b>.</p></section>`;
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
  function refRowLen() { const w = Math.min(window.innerWidth, 560) - 90; return w >= 470 ? 30 : w >= 300 ? 20 : 10; }
  function refRows(a, b) {
    const n = refRowLen(); let h = '';
    for (let s = a; s < b; s += n) {
      const e = Math.min(b, s + n);
      h += `<div class="rrow"><span class="rlab">${num(s)}</span><span class="rdig">`;
      for (let i = s; i < e; i++) {
        if (i > s && (i - 1) % st.group === 0) h += '<span class="gap"> </span>';
        let cls = 'dg' + (st.colors ? ' c' + PI[i] : '') + (i <= st.learned ? ' kn' : '');
        if (refFind && refFind.at.length && i >= refFind.at[refFind.k] && i < refFind.at[refFind.k] + refFind.len) cls += ' found';
        h += `<span class="${cls}" data-i="${i}">${PI[i]}</span>`;
      }
      h += '</span></div>';
    }
    return h;
  }
  function refMore(upTo) {
    const g = $('ref'); if (!g) return;
    const target = Math.min(PI.length, Math.max(refShown + REF_BLOCK, upTo || 0));
    const n = refRowLen(), end = Math.min(PI.length, 1 + Math.ceil((target - 1) / n) * n);
    g.insertAdjacentHTML('beforeend', refRows(refShown, end)); refShown = end;
    const more = $('ref-more'); if (more) more.hidden = refShown >= PI.length;
  }
  function VIEWS_digits() {
    const L = st.learned;
    const h = `<header class="top"><div><div class="title">The digits</div><div class="lead">The first ${num(PI.length - 1)} digits of π, for reference.</div></div></header>
      <section class="card"><form class="find" data-form="find" role="search"><input id="find-q" name="q" inputmode="numeric" autocomplete="off" placeholder="Find digits (e.g. your birthday) or #position" aria-label="Find digits or a position" value="${refFind ? esc(refFind.q) : ''}"><button class="btn small-btn">Find</button></form>
      <div class="find-res" id="find-res" aria-live="polite">${findText()}</div>
      <div class="chips"><button class="chip${st.colors ? ' on' : ''}" data-act="toggle-colors" aria-pressed="${st.colors}">Colour digits</button>
      ${L ? `<button class="chip" data-act="jump" data-to="${L}">Your last digit (#${num(L)})</button>` : ''}<button class="chip" data-act="jump" data-to="762">Feynman point</button></div>
      ${L ? '<p class="small muted"><span class="kn-key"></span> digits you have learned</p>' : ''}</section>
      <section class="card ref-card"><div class="ref-head">${digitsHTML(0, 1)}</div><div class="ref" id="ref"></div>
      <button class="btn ghost" id="ref-more" data-act="ref-more">Show more</button></section>
      <p class="digit-info" id="digit-info" aria-live="polite" hidden></p>`;
    return page('digits', h);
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
  let installEvt = null, offlineVoice = null;
  function seg(name, val, opts) {
    return `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="${String(st[name]) === String(v) ? 'on' : ''}" data-set="${name}" data-val="${v}" aria-pressed="${String(st[name]) === String(v)}">${l}</button>`).join('')}</div>`;
  }
  function toggle(name, label, sub) {
    return `<label class="tog"><span><b>${label}</b>${sub ? `<span class="small muted">${sub}</span>` : ''}</span><input type="checkbox" data-tog="${name}"${st[name] ? ' checked' : ''}></label>`;
  }
  function VIEWS_settings() {
    const ver = window.PI_VERSION ? `Build ${window.PI_VERSION.build} · ${window.PI_VERSION.builtAt.slice(0, 10)}` : '';
    const h = `<header class="top"><div><div class="title">Settings</div></div></header>
      <section class="card"><h2>Learning</h2>
        <div class="field"><span>New digits each day</span><div class="stepper"><button data-act="per-day" data-d="-1" aria-label="Fewer">−</button><b>${st.perDay}</b><button data-act="per-day" data-d="1" aria-label="More">+</button></div></div>
        <div class="field col"><span>Group digits in</span>${seg('group', st.group, [[3, '3s'], [4, '4s'], [5, '5s']])}</div>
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
        <div class="field"><span>Digits learned: <b>${num(st.learned)}</b></span><button class="btn small-btn ghost" data-act="set-learned">Change</button></div>
        <div class="row2"><button class="btn ghost" data-act="export">Save a backup</button><label class="btn ghost filebtn">Restore backup<input type="file" accept="application/json,.json" data-file="import" hidden></label></div>
        <button class="btn danger" data-act="reset">Start over</button></section>
      <section class="card"><h2>About</h2><p class="muted">Pi by Heart keeps everything on this device and works offline${installEvt ? '' : ' (on iPhone: Share → Add to Home Screen to install it)'}.</p>
        ${installEvt ? '<button class="btn" data-act="install">Install the app</button>' : ''}
        <p class="small muted">${ver}</p></section>`;
    return page('settings', h);
  }
  VIEWS_settings.after = function () {
    if (!V.supported) return;
    V.offlineStatus(st.voiceLang).then((s) => {
      offlineVoice = s;
      const local = s === 'available';
      if (local !== st.voiceLocal) { st.voiceLocal = local; save(); }
      const el = $('offline-voice'); if (el) el.innerHTML = offlineVoiceText();
    });
  };
  function offlineVoiceText() {
    if (offlineVoice === 'available') return '✓ Recognition for this language runs on your device, so voice works offline.';
    if (offlineVoice === 'downloadable') return 'Your browser can download offline speech recognition for this language. <button class="link" data-act="voice-dl">Download it</button>';
    if (offlineVoice === 'downloading') return 'Downloading offline speech recognition…';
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
      onDigits: (s) => runFeed(s, true),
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
    if (kind === 'spot') return C.spotSegments(L, 5, 10);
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
    listen() { const s = session.steps[session.si]; S.say(PI.slice(s.a, s.b).replace(/^3/, '3.'), st.voiceLang); },
    check(b) { startRun(C.checkPlan(st.learned, st.weak), { purpose: 'check', input: b.dataset.input, title: 'Daily check' }); },
    placement(b) { startRun([{ start: 0, end: PI.length, label: '' }], { purpose: 'recite', input: b.dataset.input, title: 'How far can you go?', open: true }); },
    weak(b) { startRun(segsFor('weak'), { purpose: 'practice', input: b.dataset.input, title: 'Weak spots' }); },
    'p-full'(b) { startRun(segsFor('full'), { purpose: 'practice', input: b.dataset.input, title: 'From the start' }); },
    'p-spot'(b) { startRun(segsFor('spot'), { purpose: 'practice', input: b.dataset.input, title: 'Spot checks' }); },
    'p-latest'(b) { startRun(segsFor('latest'), { purpose: 'practice', input: b.dataset.input, title: 'Latest digits' }); },
    'drill-mistakes'() {
      const L = st.learned, ps = [...new Set(session.mistakes.map((m) => m.pos))].filter((p) => p <= L).slice(0, 8);
      const segs = ps.map((p) => ({ start: Math.max(0, p - 3), end: Math.min(L + 1, p + 5), label: 'Mistake at ' + posLabel(p) }));
      startRun(segs, { purpose: 'practice', input: 'keys', title: 'Your mistakes' });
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
    'accept-offer'(b) {
      const n = +b.dataset.n; st.learned = Math.max(st.learned, n); save(); toast(`Great: you know ${num(n)} digits. New lessons start at #${num(n + 1)}.`); session = null; go('today');
    },
    'toggle-colors'() { st.colors = !st.colors; save(); render(); },
    jump(b) { refFind = { q: '#' + b.dataset.to, at: [+b.dataset.to], k: 0, len: 1, pos: true }; render(); },
    'find-next'() { if (!refFind) return; refFind.k = (refFind.k + 1) % refFind.at.length; render(); },
    'ref-more'() { refMore(); },
    'per-day'(b) { st.perDay = Math.max(1, Math.min(20, st.perDay + +b.dataset.d)); save(); render(); },
    'set-learned'() {
      const v = prompt('How many digits after the point do you know?', st.learned);
      if (v == null) return;
      const n = parseInt(v, 10);
      if (!(n >= 0 && n < PI.length)) { toast('Enter a number from 0 to ' + num(PI.length - 1) + '.'); return; }
      st.learned = n; save(); render();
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
    async 'voice-dl'() { offlineVoice = 'downloading'; const el = $('offline-voice'); if (el) el.innerHTML = offlineVoiceText(); await V.installOffline(st.voiceLang); VIEWS_settings.after(); },
    reload() { location.reload(); },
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
    if (d) {
      const i = +d.dataset.i, info = $('digit-info');
      if (info) { info.hidden = false; info.textContent = `${posLabel(i)} is ${PI[i]}${i <= st.learned ? ' — you know this one' : ''}.`; clearTimeout(info._t); info._t = setTimeout(() => { info.hidden = true; }, 3000); }
    }
  });
  document.body.addEventListener('click', (e) => { const b = e.target.closest('#toast [data-act]'); if (b && ACTIONS[b.dataset.act]) ACTIONS[b.dataset.act](b); });
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.tog) { st[t.dataset.tog] = t.checked; save(); applySettings(); if (t.dataset.tog === 'colors') render(); return; }
    if (t.dataset.sel) { st[t.dataset.sel] = t.value; if (t.dataset.sel === 'voiceLang') st.voiceLocal = false; save(); render(); return; }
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
      session = { type: 'learn', start: a, end: b + 1, steps: C.lessonSteps(a, b + 1), si: 0, locked: false, msg: '', relearn: true };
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
  const VIEWS = { today: VIEWS_today, learn: VIEWS_learn, run: VIEWS_run, result: VIEWS_result, practice: VIEWS_practice, recite: VIEWS_recite, digits: VIEWS_digits, settings: VIEWS_settings };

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
