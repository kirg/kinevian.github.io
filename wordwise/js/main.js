/* WordWise app: routing, sessions (learn, review, test) and event handling. */
(function () {
  'use strict';
  var WW = window.WW, V = WW.views, S = WW.store, srs = WW.srs, quiz = WW.quiz;
  var app = document.getElementById('app');
  var ui = { query: '', filter: 'all', session: null, lastKey: '', summary: null, langBy: {} };
  var REVIEW_MAX = { kid: 10, adult: 20 };

  function P() { return S.active(); }
  /* the language stream in use on this device (kept per profile in the browser, not synced) */
  function curLang() {
    var p = P(); if (!p) return 'de';
    var l = ui.langBy && ui.langBy[p.id];
    if (!l) { try { l = localStorage.getItem('wordwise.lang.' + p.id); } catch (e) { l = null; } }
    return (l && p.langs.indexOf(l) >= 0) ? l : p.langs[0];
  }
  function setLang(l) {
    var p = P(); if (!p || p.langs.indexOf(l) < 0) return;
    (ui.langBy = ui.langBy || {})[p.id] = l;
    try { localStorage.setItem('wordwise.lang.' + p.id, l); } catch (e) { /* optional */ }
    ui.query = ''; ui.filter = 'all'; render();
  }
  /* which version of the app this is: build number and the time it was built, in the device's own time */
  function versionText() {
    var v = window.WW_VERSION; if (!v) return 'Version unknown';
    var d = new Date(v.builtAt), when = isNaN(d) ? v.builtAt : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    var man = WW.content.manifest && WW.content.manifest.built ? ' · word data of ' + WW.content.manifest.built : '';
    return 'Build ' + v.build + ' · ' + when + man;
  }
  function refreshApp() {
    var done = function () { location.reload(); };
    var jobs = [];
    try { if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); })); } catch (e) { /* ignore */ }
    try { if (window.caches) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); })); } catch (e) { /* ignore */ }
    Promise.all(jobs).then(done, done);
  }
  /* settings: Save is only available when something changed; the line below it says where things stand */
  function formState(f) {
    var o = []; new FormData(f).forEach(function (v, k) { o.push(k + '=' + v); });
    return o.sort().join('&');
  }
  function syncSave(f) {
    if (!f) return;
    if (f.getAttribute('data-initial') == null) f.setAttribute('data-initial', formState(f));
    var dirty = formState(f) !== f.getAttribute('data-initial'), btn = f.querySelector('button[type=submit]'), st = f.querySelector('.save-state');
    ui.settingsDirty = dirty;
    if (btn) btn.disabled = !dirty;
    if (st) { st.textContent = dirty ? 'You have changes that are not saved yet' : 'All changes saved'; st.classList.toggle('unsaved', dirty); }
  }
  /* a short confirmation at the bottom of the screen */
  var flashTimer = null;
  function flash(text) {
    ui.toast = text; render();
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { ui.toast = ''; var t = document.querySelector('.toast'); if (t) t.remove(); }, 2600);
  }
  /* small sound effects made with the browser's audio (no files): a chime, a buzz and a fanfare */
  var sfx = {
    ctx: null,
    tone: function (freq, start, dur, type, vol) {
      try {
        var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        if (!sfx.ctx) sfx.ctx = new C();
        var ctx = sfx.ctx; if (ctx.state === 'suspended') ctx.resume();
        var o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + start;
        o.type = type || 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.05);
      } catch (e) { /* sound is optional */ }
    },
    play: function (kind) {
      var p = P(); if (!p || p.sfx === false) return;
      if (kind === 'ok') { sfx.tone(660, 0, 0.14); sfx.tone(880, 0.12, 0.2); }
      else if (kind === 'bad') { sfx.tone(196, 0, 0.28, 'square', 0.08); sfx.tone(147, 0.14, 0.3, 'square', 0.08); }
      else if (kind === 'done') { [523, 659, 784].forEach(function (f, i) { sfx.tone(f, i * 0.13, 0.22); }); }
      else if (kind === 'perfect') { [523, 659, 784, 1047].forEach(function (f, i) { sfx.tone(f, i * 0.12, 0.28); }); }
    }
  };
  function idLang(id) { return String(id).split(':')[0]; }
  function now() { return Date.now(); }
  function cardOpts() { var p = P(); return { mode: p.mode, full: p.grammar === 'full', trl: p.trLangs || [], native: p.native || 'de', expl: p.expl || 'both' }; }
  function qOpts(extra) { return Object.assign({ mode: P().mode, native: P().native || 'de', choices: P().choices || 0, rnd: Math.random }, extra || {}); }

  /* ---------- speech ---------- */
  var VOICE = { de: ['de-ch', 'de-de'], fr: ['fr-fr', 'fr-ch', 'fr-ca'], en: ['en-gb', 'en-us'], la: ['it-it'] };
  var PREFIX = { la: 'it' };                   // there is no Latin voice: Italian reads Latin acceptably
  var speech = {
    voices: [],
    init: function () {
      if (!window.speechSynthesis) return;
      var load = function () { speech.voices = window.speechSynthesis.getVoices() || []; };
      load(); window.speechSynthesis.onvoiceschanged = load;
    },
    pick: function (lang) {
      var vs = speech.voices.filter(function (v) { return v.lang.toLowerCase().indexOf(PREFIX[lang] || lang) === 0; });
      var want = (VOICE[lang] || []).slice();
      if (lang === 'de' && P() && P().spelling === 'de') want = ['de-de', 'de-at', 'de-ch'];
      for (var i = 0; i < want.length; i++) {
        var hit = vs.filter(function (v) { return v.lang.toLowerCase().replace('_', '-') === want[i]; })[0];
        if (hit) return hit;
      }
      return vs[0] || null;
    },
    speak: function (text, rate, lang) {
      if (!window.speechSynthesis) return;
      lang = lang || (P() && curLang()) || 'de';
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text), v = speech.pick(lang);
      u.lang = WW.speechLang({ lang: lang }, P());
      if (v) { u.voice = v; u.lang = v.lang; }
      u.rate = rate || 0.95;
      window.speechSynthesis.speak(u);
    },
    info: function () {
      if (!window.speechSynthesis) return 'This browser has no speech voices.';
      var p = P(), out = [];
      (p && p.langs || ['de']).forEach(function (l) {
        var n = speech.voices.filter(function (v) { return v.lang.toLowerCase().indexOf(PREFIX[l] || l) === 0; }).length, nm = l === 'la' ? 'Italian (for Latin)' : WW.LANG_NAME[l];
        out.push(n ? n + ' ' + nm + ' voice' + (n > 1 ? 's' : '') + ' found.' : 'No ' + nm + ' voice found on this device; sound buttons may stay silent.');
      });
      return out.join(' ');
    }
  };

  /* ---------- plan and progress logic ---------- */
  function weekTheme(t, lang) {
    var seen = {}, th = [];
    (WW.content.themesBy[lang || curLang()] || []).forEach(function (x) { if (!seen[x]) { seen[x] = 1; th.push(x); } });
    th.sort();
    return th.length ? th[WW.weekIndex(t) % th.length] : '';
  }
  function pickNew(p, n, t, exclude, lang) {
    lang = lang || curLang();
    var ex = {}; (exclude || []).forEach(function (id) { ex[id] = 1; });
    var unseen = WW.content.cards.filter(function (c) { return c.lang === lang && !p.introduced[c.id] && !ex[c.id] && WW.inLevels(p, c); });
    if (!unseen.length) return [];
    var theme = weekTheme(t, lang), rnd = WW.rng(p.id + lang + WW.todayStr(t) + unseen.length + (exclude || []).length);
    var inTheme = unseen.filter(function (c) { return (c.themes || []).indexOf(theme) >= 0; });
    var rest = unseen.filter(function (c) { return (c.themes || []).indexOf(theme) < 0; });
    var ordered = WW.shuffle(inTheme, rnd).concat(WW.shuffle(rest, rnd)), out = [];
    while (out.length < n && ordered.length) {
      var last = out.slice(-2).map(function (c) { return c.pos; });
      var i = ordered.findIndex(function (c) { return !(last.length === 2 && last[0] === c.pos && last[1] === c.pos); });
      out.push(ordered.splice(i < 0 ? 0 : i, 1)[0]);
    }
    return out.map(function (c) { return c.id; });
  }
  function ensurePlan(p) {
    var l = curLang(), d = WW.todayStr(now()) + '|' + l;
    if (!p.plan[d]) {
      p.plan[d] = pickNew(p, p.perDay, now());
      Object.keys(p.plan).forEach(function (k) { if (k < WW.todayStr(now() - 30 * WW.DAY)) delete p.plan[k]; });
      S.save();
    }
    return p.plan[d].filter(function (id) { var c = WW.card(id); return c && c.lang === l; });
  }
  /* after a change of levels or words per day: rebuild today's list of every language right away,
     dropping words (not yet started) that are no longer at the chosen levels and filling up with the new ones */
  function refreshPlans(p) {
    var today = WW.todayStr(now());
    p.langs.forEach(function (l) {
      var key = today + '|' + l;
      if (!p.plan[key]) return;
      var kept = p.plan[key].filter(function (id) { var c = WW.card(id); return c && (p.introduced[id] || WW.inLevels(p, c)); });
      var open = kept.filter(function (id) { return !p.introduced[id]; });
      if (open.length > p.perDay) { var drop = open.slice(p.perDay); kept = kept.filter(function (id) { return drop.indexOf(id) < 0; }); }
      var missing = p.perDay - kept.filter(function (id) { return !p.introduced[id]; }).length;
      p.plan[key] = kept.concat(missing > 0 ? pickNew(p, missing, now(), kept, l) : []);
    });
  }
  function introduce(p, id, known) {
    if (p.introduced[id]) return;
    var c = WW.card(id), t = now();
    p.introduced[id] = { date: WW.todayStr(t), known: !!known };
    var hasArticle = c.pos === 'noun' && /^(der|die|das)$/.test((c.grammar || {}).article || '');
    if (known) {
      S.setCard(p, id, 'meaning', srs.knownState(t, 14));
      if (hasArticle) S.setCard(p, id, 'article', srs.knownState(t, 7));
      if (c.cloze && c.cloze.length) S.setCard(p, id, 'cloze', srs.knownState(t, 7));
    } else {
      S.setCard(p, id, 'meaning', srs.newState(t, 0));
      if (hasArticle) S.setCard(p, id, 'article', srs.newState(t, 1));
    }
    S.logDay(p, { learned: 1 }, t, c.lang);
  }
  function rateCard(p, id, type, correct) {
    var t = now(), st = S.getCard(p, id, type) || srs.newState(t, 0);
    S.setCard(p, id, type, srs.rate(st, correct ? 'good' : 'again', t));
    var c = WW.card(id);
    if (type === 'meaning' && correct && !S.hasCard(p, id, 'cloze') && c.cloze && c.cloze.length) S.setCard(p, id, 'cloze', srs.newState(t, 1));
    S.logDay(p, { answered: 1, correct: correct ? 1 : 0 }, t, c.lang);
  }
  function validDue(p) {
    return S.dueCards(p, now()).filter(function (d) {
      var c = WW.card(d.id);
      return c && c.lang === curLang() && p.introduced[d.id] && quiz.typesFor(c, qOpts()).indexOf(d.type) >= 0;
    });
  }
  function counts(p) {
    var by = { learning: 0, familiar: 0, strong: 0, mastered: 0 }, n = 0;
    S.introducedIds(p).forEach(function (id) { if (idLang(id) !== curLang()) return; var st = S.status(p, id); by[st] = (by[st] || 0) + 1; n++; });
    return { by: by, learned: n, mastered: by.mastered + by.strong };
  }

  /* ---------- sessions ---------- */
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

  function startLearn(ids) {
    if (!ids.length) return;
    ui.session = { kind: 'learn', phase: 'cards', ids: ids, i: 0, learned: [], known: [] };
    go('#session');
  }
  function buildQueue(entries) {
    return entries.map(function (e) { return { q: e.q, tries: 0, first: true }; });
  }
  function runnerInit(s, entries) {
    s.queue = buildQueue(entries); s.pos = 0; s.done = 0; s.total = entries.length; s.answered = null; s.results = [];
  }
  function startReview() {
    var p = P(), mode = p.mode, entries = validDue(p).slice(0, REVIEW_MAX[mode]).map(function (d) {
      var c = WW.card(d.id), type = d.type;
      if (type === 'meaning') {
        var pool = quiz.typesFor(c, qOpts()).filter(function (t) { return t === 'meaning' || t === 'reverse' || t === 'recall'; });
        type = pool[Math.floor(Math.random() * pool.length)];
      }
      return { q: quiz.make(c, type, qOpts()), srsType: d.type };
    });
    if (!entries.length) return;
    var s = ui.session = { kind: 'review', phase: 'quiz' };
    runnerInit(s, entries.map(function (e) { var x = { q: e.q }; x.q.srsType = e.srsType; return x; }));
    go('#session');
  }
  /* ---------- level test: a short adaptive test that finds the right starting level of a language ---------- */
  var PLACEMENT_QUESTIONS = 12;
  function startPlacement() {
    var p = P(), lang = curLang();
    var levels = WW.levelsAvailable(lang, p.native || 'de').filter(function (l) { return l.count >= 8; });
    if (levels.length < 2) { flash('There is only one level in this language'); return; }
    ui.session = { kind: 'placement', lang: lang, levels: levels, idx: Math.floor((levels.length - 1) * 0.4), asked: 0, max: PLACEMENT_QUESTIONS, seen: {}, stats: {}, here: [], q: null };
    nextPlacementQuestion(); go('#session');
  }
  function nextPlacementQuestion() {
    var s = ui.session, p = P(), lv = s.levels[s.idx].wl, tries = 0, card = null;
    var pool = WW.content.cards.filter(function (c) { return c.lang === s.lang && c.wl === lv && c.pos !== 'phrase' && (c.distractors || {}).meanings && !s.seen[c.id]; });
    if (!pool.length) pool = WW.content.cards.filter(function (c) { return c.lang === s.lang && c.wl === lv && !s.seen[c.id]; });
    card = pool[Math.floor(Math.random() * pool.length)];
    if (!card) { finishPlacement(); return; }
    s.seen[card.id] = 1;
    var types = quiz.typesFor(card, qOpts()), type = types.indexOf('translate') >= 0 ? 'translate' : 'meaning';
    s.q = quiz.make(card, type, qOpts({ choices: 4 }));
    s.q.wl = lv;
  }
  function answerPlacement(value) {
    var s = ui.session, q = s.q, res = value == null ? { correct: false } : quiz.check(q, value);
    var st = s.stats[q.wl] || (s.stats[q.wl] = { ok: 0, n: 0 }); st.n++; if (res.correct) st.ok++;
    s.here.push(res.correct ? 1 : 0); s.asked++;
    var h = s.here, up = false, down = false;                      // two answers at a level decide; a split needs a third
    if (h.length >= 2) {
      var sum = h.reduce(function (a, b) { return a + b; }, 0);
      if (sum === h.length) up = true; else if (sum === 0) down = true; else if (h.length >= 3) { if (sum * 2 > h.length) up = true; else down = true; }
    }
    if (up && s.idx < s.levels.length - 1) { s.idx++; s.here = []; }
    else if (down && s.idx > 0) { s.idx--; s.here = []; }
    else if (up || down) s.here = [];                              // already at the end of the ladder
    if (s.asked >= s.max) { finishPlacement(); return; }
    nextPlacementQuestion(); render();
  }
  function finishPlacement() {
    var s = ui.session, p = P();
    var rows = s.levels.map(function (l) { var st = s.stats[l.wl] || { ok: 0, n: 0 }; return { wl: l.wl, label: l.label, ok: st.ok, n: st.n }; });
    var est = null;
    rows.forEach(function (r) { if (r.n >= 2 && r.ok / r.n >= 0.6) est = r; });          // the highest level answered mostly right
    if (!est) est = rows.filter(function (r) { return r.n > 0; })[0] || rows[0];
    ui.summary = { placement: { lang: s.lang, rows: rows, est: { wl: est.wl, label: est.label } } };
    sfx.play('done'); ui.session = null; go('#summary');
  }
  function applyLevel(wl) {
    var p = P(), lang = ui.summary && ui.summary.placement ? ui.summary.placement.lang : curLang();
    p.levelsBy = p.levelsBy || {}; p.levelsBy[lang] = [wl]; p.settingsAt = Date.now();
    refreshPlans(p); S.save(); ui.summary = null; go('#home'); flash('Level set: ' + WW.levelLabel(wl, lang, p.native));
  }
  function startTest(scope, n, kind) {
    var p = P(), ids = testPool(p, scope), qs;
    if (kind === 'spell') {
      var cards = WW.shuffle(ids.map(WW.card).filter(quiz.spellable), Math.random).slice(0, n);
      qs = cards.map(function (c) { return quiz.make(c, 'spell', qOpts()); });
    } else qs = quiz.plan(ids, n, qOpts({ style: p.mode === 'kid' ? 'choice' : 'input' }));
    if (!qs.length) return;
    var label = (kind === 'spell' ? 'Spelling: ' : '') + (scope === 'week' ? 'This week\'s words' : scope === 'weak' ? 'Words I miss often' : 'All learned words');
    ui.session = { kind: 'test', phase: 'run', questions: qs, i: 0, answers: [], label: label };
    go('#session');
  }
  function testPool(p, scope) {
    var ids = S.introducedIds(p).filter(function (id) { return idLang(id) === curLang(); }), cutoff = WW.todayStr(now() - 6 * WW.DAY);
    if (scope === 'week') return ids.filter(function (id) { return p.introduced[id].date >= cutoff; });
    if (scope === 'weak') return ids.filter(function (id) { return Object.keys(p.cards).some(function (k) { return k.indexOf(id + '|') === 0 && p.cards[k].lapses > 0; }); });
    return ids;
  }

  function answerQuestion(value, givenIndex) {
    var s = ui.session, p = P();
    if (s.kind === 'placement') { answerPlacement(value); return; }
    if (s.kind === 'test') {
      var q = s.questions[s.i], res = quiz.check(q, value);
      s.answers.push({ q: q, correct: res.correct, given: res.given });
      sfx.play(res.correct ? 'ok' : 'bad');
      s.i++;
      if (s.i >= s.questions.length) finishTest(); else render();
      return;
    }
    var e = s.queue[s.pos];
    if (s.answered) return;
    var r = quiz.check(e.q, value);
    s.answered = { correct: r.correct, given: r.given, givenIndex: givenIndex };
    sfx.play(r.correct ? 'ok' : 'bad');
    if (e.first) {
      var type = e.q.srsType || e.q.type;
      if (!S.hasCard(p, e.q.cardId, type)) type = 'meaning';
      rateCard(p, e.q.cardId, type, r.correct);
      s.results.push({ cardId: e.q.cardId, correct: r.correct });
      S.save();
    }
    render();
  }
  function runnerNext() {
    var s = ui.session, e = s.queue[s.pos];
    if (!s.answered) return;
    if (!s.answered.correct && e.tries < 1) {
      var c = WW.card(e.q.cardId), nq = quiz.make(c, e.q.type, qOpts());
      nq.srsType = e.q.srsType;
      s.queue.push({ q: nq, tries: e.tries + 1, first: false });
    } else s.done++;
    s.pos++; s.answered = null;
    if (s.pos >= s.queue.length) finishRunner(); else render();
  }
  function skipQuestion() {
    var s = ui.session;
    if (s.answered || s.kind !== 'review') return;
    s.queue.push(s.queue[s.pos]); s.pos++; render();
  }

  function stars(correct, total) { return Math.max(1, Math.round(correct / Math.max(1, total) * 5)); }

  function finishRunner() {
    var s = ui.session, p = P();
    var first = s.results, ok = first.filter(function (r) { return r.correct; }).length;
    sfx.play(ok === first.length ? 'perfect' : 'done');
    var list = first.map(function (r) { var c = WW.card(r.cardId); return { word: WW.wordWithArticle(c), correct: r.correct, detail: ((c.senses[0] || {}).kid_def) || '' }; });
    if (s.kind === 'learn') {
      ui.summary = { title: 'Well done, ' + p.name + '!', stars: stars(ok, first.length), text: 'You learned ' + (s.learned.length + s.known.length) + ' new word' + (s.learned.length + s.known.length === 1 ? '' : 's') + '. They will come back for review soon.', list: list, listTitle: 'Today\'s quiz' };
    } else {
      ui.summary = { title: 'Review done', stars: stars(ok, first.length), text: ok + ' of ' + first.length + ' right the first time. Words you missed come back soon.', list: list, listTitle: 'Your answers' };
    }
    ui.session = null; S.save(); go('#summary');
  }
  function finishTest() {
    var s = ui.session, p = P(), ok = s.answers.filter(function (a) { return a.correct; }).length, t = now();
    var wrong = [];
    s.answers.forEach(function (a) {
      if (!a.correct) {
        wrong.push(a.q.cardId);
        var type = S.hasCard(p, a.q.cardId, a.q.type) ? a.q.type : 'meaning';
        var st = S.getCard(p, a.q.cardId, type);
        if (st) S.setCard(p, a.q.cardId, type, srs.rate(st, 'again', t));
      }
    });
    S.logDay(p, { answered: s.answers.length, correct: ok }, t, curLang());
    p.tests.unshift({ id: WW.todayStr(t) + '-' + t.toString(36), date: WW.todayStr(t), lang: curLang(), label: s.label, total: s.answers.length, correct: ok, wrong: wrong });
    p.tests = p.tests.slice(0, 30);
    var list = s.answers.map(function (a) {
      var c = WW.card(a.q.cardId);
      return { word: WW.wordWithArticle(c), correct: a.correct, detail: a.correct ? '' : 'Answer: ' + (a.q.feedback.sentenceFilled ? a.q.feedback.answer : a.q.feedback.answer) + (a.given ? ' (you: ' + a.given + ')' : '') };
    });
    sfx.play(ok === s.answers.length ? 'perfect' : 'done');
    ui.summary = { title: 'Test finished', stars: stars(ok, s.answers.length), text: ok + ' of ' + s.answers.length + ' correct. Missed words are scheduled for extra practice.', list: list, listTitle: 'Your answers' };
    ui.session = null; S.save(); go('#summary');
  }

  /* take back a word that was marked as learned or known by mistake: it becomes a new word again */
  function unlearn(p, id) {
    var info = p.introduced[id]; if (!info) return;
    delete p.introduced[id];
    Object.keys(p.cards).forEach(function (k) { if (k.indexOf(id + '|') === 0) delete p.cards[k]; });
    [info.date, info.date + '|' + idLang(id)].forEach(function (k) { var d = p.days[k]; if (d && d.learned > 0) d.learned--; });
  }
  function learnBack() {
    var s = ui.session, p = P();
    if (!s || s.kind !== 'learn' || s.phase !== 'cards' || s.i === 0) return;
    s.i--;
    var id = s.ids[s.i];
    s.learned = s.learned.filter(function (x) { return x !== id; }); s.known = s.known.filter(function (x) { return x !== id; });
    unlearn(p, id); S.save(); render();
  }
  function learnAdvance(known) {
    var s = ui.session, p = P(), id = s.ids[s.i];
    introduce(p, id, known);
    (known ? s.known : s.learned).push(id);
    S.save();
    if (s.i + 1 < s.ids.length) { s.i++; render(); return; }
    if (s.learned.length) {
      s.phase = 'quiz';
      runnerInit(s, s.learned.map(function (lid) { return { q: quiz.make(WW.card(lid), 'meaning', qOpts()) }; }));
      render();
    } else {
      ui.summary = { title: 'Nice!', stars: null, text: 'You marked these words as known. They will be checked again in a couple of weeks.', redoIds: s.known.slice() };
      ui.session = null; go('#summary');
    }
  }

  /* ---------- views per route ---------- */
  function parseRoute() {
    var h = location.hash.replace(/^#\/?/, ''), w = h.match(/^word-(.+)$/);
    if (w) return { name: 'word', arg: decodeURIComponent(w[1]) };
    return { name: h || 'home', arg: '' };
  }

  /* options for the language and level pickers (setup and settings) */
  function langOpts() {
    var av = WW.content.available, by = {}, nat = (P() && P().native) || 'de';
    av.forEach(function (l) { by[l] = WW.levelsAvailable(l, nat); });
    return { languages: av, levelsBy: by };
  }
  function levelsFrom(d, langs) {
    var out = {};
    langs.forEach(function (l) { var v = asList(d['levels_' + l]); if (v.length) out[l] = v; });
    return out;
  }

  function homeHTML() {
    var p = P(), t = now(), plan = ensurePlan(p), hr = new Date().getHours();
    var c = counts(p), due = validDue(p).length;
    return V.home({
      p: p, greeting: hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening', streak: S.streak(p, t), theme: weekTheme(t),
      levelText: ((p.levelsBy[curLang()] || []).length === 1) ? WW.levelLabel(p.levelsBy[curLang()][0], curLang(), p.native) : '',
      today: plan.map(function (id) { return { card: WW.card(id), done: !!p.introduced[id] }; }),
      due: due, reviewMax: REVIEW_MAX[p.mode], learned: c.learned, mastered: c.mastered, offerPlacement: c.learned === 0 && WW.levelsAvailable(curLang(), p.native || 'de').length > 1
    });
  }
  function wordsHTML() {
    var p = P(), f = ui.filter, rows;
    var visible = WW.content.cards.filter(function (c) { return c.lang === curLang() && (WW.inLevels(p, c) || p.introduced[c.id]); });
    var counts = { all: visible.length, new: 0, learning: 0, familiar: 0, strong: 0, mastered: 0 };
    visible.forEach(function (c) { counts[S.status(p, c.id)]++; });
    if (ui.query.trim()) rows = WW.search(ui.query, [curLang()]); else rows = visible.slice().sort(function (a, b) { return a.lemma.localeCompare(b.lemma, a.lang); }).map(function (c) { return { card: c, via: null }; });
    rows = rows.map(function (r) { r.status = S.status(p, r.card.id); return r; }).filter(function (r) { return f === 'all' || r.status === f; });
    return V.words({ query: ui.query, filter: f, counts: counts, rows: rows.slice(0, 300) });
  }
  function testsHTML() {
    var p = P(), l = curLang(), ids = testPool(p, 'all');
    var hist = p.tests.filter(function (t) { return (t.lang || p.langs[0]) === l; });
    return V.tests({ langName: WW.LANG_NAME[l], learned: ids.length, counts: { week: testPool(p, 'week').length, all: ids.length, weak: testPool(p, 'weak').length }, history: hist.slice(0, 6) });
  }
  function dayStat(p, d) {
    var l = curLang(), x = p.days[d + '|' + l];
    return x || (p.langs.length === 1 ? p.days[d] : null);
  }
  function progressHTML() {
    var p = P(), c = counts(p), days = [], tot = 0, ok = 0;
    for (var i = 13; i >= 0; i--) {
      var ts = now() - i * WW.DAY, d = dayStat(p, WW.todayStr(ts));
      days.push({ n: d ? d.answered : 0, label: new Date(ts).toLocaleDateString('en', { weekday: 'narrow' }) });
    }
    var single = p.langs.length === 1, l = curLang();
    Object.keys(p.days).forEach(function (k) {
      var own = k.indexOf('|') > 0 ? k.split('|')[1] === l : single && !p.days[k + '|' + l];   // a single-language profile also counts days logged before streams existed
      if (!own) return;
      tot += p.days[k].answered || 0; ok += p.days[k].correct || 0;
    });
    return V.progress({ learned: c.learned, mastered: c.mastered, streak: S.streak(p, now()), by: c.by, days: days, accuracy: tot ? 'Overall ' + Math.round(ok / tot * 100) + '% correct in ' + tot + ' answers' : 'Your answers will show up here.' });
  }
  function nextText(p, id) {
    var st = S.getCard(p, id, 'meaning');
    return st ? srs.dueText(st, now()) : '';
  }

  function render() {
    if (!WW.content.loaded) { app.innerHTML = V.layout(V.loading('Loading words…')); return; }
    var p = P(), r = parseRoute(), html = '', nav = false, key;
    if (!p || ui.adding) { app.innerHTML = V.layout(V.setup(Object.assign({ canCancel: !!p }, langOpts())), {}); document.title = 'WordWise'; return; }
    var need = {}; p.langs.forEach(function (l) { need[l] = 1; });          // also languages with progress or a plan, even if no longer chosen
    Object.keys(p.introduced).concat([].concat.apply([], Object.keys(p.plan).map(function (k) { return p.plan[k]; }))).forEach(function (id) { need[String(id).split(':')[0]] = 1; });
    var missing = Object.keys(need).filter(function (l) { return !WW.content.loadedLangs[l] && WW.content.available.indexOf(l) >= 0; });
    if (missing.length) {
      app.innerHTML = V.layout(V.loading('Loading words…'));
      WW.ensureLanguages(missing).then(render).catch(function (e) { app.innerHTML = V.layout('<div class="center-msg"><h1 class="title">Could not load the words</h1><p>' + WW.esc(e.message || e) + '</p></div>'); });
      return;
    }
    WW.setSpelling(p.spelling);
    document.documentElement.setAttribute('data-bg', p.bg || 'cream');
    var s = ui.session;
    if (r.name === 'session') {
      if (!s) { go('#home'); return; }
      if (s.kind === 'learn' && s.phase === 'cards') {
        html = V.learnCard(Object.assign({ card: WW.card(s.ids[s.i]), i: s.i, total: s.ids.length, last: s.i === s.ids.length - 1 }, cardOpts()));
      } else if (s.kind === 'placement') {
        html = V.question({ q: s.q, idx: s.asked, total: s.max, answered: null, mode: p.mode, showFeedback: false, noSpeak: false, tag: 'Level test', idk: true });
      } else if (s.kind === 'test') {
        html = V.question({ q: s.questions[s.i], idx: s.i, total: s.questions.length, answered: null, mode: p.mode, showFeedback: false, noSpeak: false, tag: 'Test', score: { ok: s.answers.filter(function (a) { return a.correct; }).length, done: s.answers.length } });
      } else {
        var e = s.queue[s.pos];
        html = V.question({ q: e.q, idx: s.done, total: s.total, answered: s.answered, mode: p.mode, showFeedback: true, allowSkip: s.kind === 'review', tag: s.kind === 'learn' ? 'Quick quiz' : 'Review', score: { ok: s.results.filter(function (x) { return x.correct; }).length, done: s.results.length } });
      }
      key = 'session' + (s.i || s.pos || 0) + (s.phase || '');
    } else if (r.name === 'summary') {
      if (!ui.summary) { go('#home'); return; }
      html = ui.summary.placement ? V.placementResult(ui.summary.placement) : V.summary(ui.summary); key = 'summary';
    } else if (r.name === 'word') {
      var c = WW.card(r.arg);
      if (!c) { go('#words'); return; }
      html = V.wordDetail(Object.assign({ card: c, status: S.status(p, c.id), next: nextText(p, c.id), known: !!(p.introduced[c.id] && p.introduced[c.id].known) }, cardOpts())); key = 'word' + r.arg;
    } else {
      nav = true;
      if (r.name === 'words') html = wordsHTML();
      else if (r.name === 'tests') html = testsHTML();
      else if (r.name === 'progress') html = progressHTML();
      else if (r.name === 'options') html = V.settings(Object.assign({ p: p, sync: WW.sync.state, profiles: S.profiles(), voiceInfo: speech.info(), cardCount: WW.content.cards.length, versionText: versionText() }, langOpts()));
      else { r.name = 'home'; html = homeHTML(); }
      key = r.name;
    }
    if (nav && r.name !== 'options') html = V.langBar(p.langs, curLang()) + html;
    if (r.name === 'home' && window.WW_VERSION) html += '<p class="muted small center">Build ' + WW_VERSION.build + '</p>';
    var sheetHtml = '';
    if (ui.sheet && ui.sheet.key && ui.sheet.key !== key) ui.sheet = null;           // moving on to another page or word closes the sheet
    if (ui.sheet && ui.sheet.stack.length) {
      var sc = WW.card(ui.sheet.stack[ui.sheet.stack.length - 1]);
      if (sc) sheetHtml = V.sheet({ card: sc, mode: p.mode, native: p.native || 'de', expl: p.expl || 'both', canBack: ui.sheet.stack.length > 1, canOpen: r.name !== 'session' });
    }
    app.innerHTML = V.layout(html, { nav: nav, route: r.name, toast: ui.toast, sheet: sheetHtml });
    if (sheetHtml) { var sb = app.querySelector('.sheet [data-action=sheet-close]'); if (sb && !ui.sheetFocused) { sb.focus({ preventScroll: true }); ui.sheetFocused = true; } } else ui.sheetFocused = false;
    document.title = 'WordWise';
    if (key !== ui.lastKey) { window.scrollTo(0, 0); var m = document.getElementById('main'); if (m) m.focus({ preventScroll: true }); ui.lastKey = key; }
    var sf = document.querySelector('form[data-form="settings"]'); if (sf) syncSave(sf); else ui.settingsDirty = false;
    var inp = document.querySelector('form[data-form="answer"] input:not([disabled])');
    if (inp) inp.focus({ preventScroll: true });
  }

  /* ---------- events ---------- */
  function formData(form) { var o = {}; new FormData(form).forEach(function (v, k) { o[k] = (k in o) ? [].concat(o[k], v) : v; }); return o; }
  function asList(v) { return v == null ? [] : [].concat(v).map(Number).filter(function (n) { return n > 0; }); }

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-action]');
    if (!el || el.tagName === 'INPUT') return;
    var a = el.getAttribute('data-action'), p = P();
    switch (a) {
      case 'refresh-app': refreshApp(); break;
      case 'lookup': {
        var hit = WW.lookup(el.getAttribute('data-lang'), el.getAttribute('data-w'), null);
        if (hit) { ui.sheet = ui.sheet || { stack: [], key: ui.lastKey }; if (ui.sheet.stack[ui.sheet.stack.length - 1] !== hit.id) ui.sheet.stack.push(hit.id); render(); }
        break;
      }
      case 'sheet-close': ui.sheet = null; render(); break;
      case 'sheet-back': if (ui.sheet) { ui.sheet.stack.pop(); if (!ui.sheet.stack.length) ui.sheet = null; render(); } break;
      case 'sheet-open': { var oid = el.getAttribute('data-id'); ui.sheet = null; go('#word-' + encodeURIComponent(oid)); break; }
      case 'back-card': learnBack(); break;
      case 'unknow': { var uid = el.getAttribute('data-id'); unlearn(p, uid); S.save(); startLearn([uid]); break; }
      case 'redo-known': { var ids2 = (ui.summary && ui.summary.redoIds) || []; ids2.forEach(function (x) { unlearn(p, x); }); S.save(); ui.summary = null; startLearn(ids2); break; }
      case 'start-placement': startPlacement(); break;
      case 'idk': if (ui.session && ui.session.kind === 'placement') answerPlacement(null); break;
      case 'apply-level': applyLevel(parseInt(el.getAttribute('data-wl'), 10)); break;
      case 'set-lang': setLang(el.getAttribute('data-lang')); break;
      case 'speak': speech.speak(el.getAttribute('data-text'), parseFloat(el.getAttribute('data-rate')) || 0, el.getAttribute('data-lang') || null); break;
      case 'start-learn': startLearn(ensurePlan(p).filter(function (id) { return !p.introduced[id]; })); break;
      case 'more-words':
        var plan = ensurePlan(p), more = pickNew(p, Math.max(1, Math.min(20, parseInt(el.getAttribute('data-n'), 10) || 5)), now(), plan);
        if (more.length) { p.plan[WW.todayStr(now()) + '|' + curLang()] = plan.concat(more); S.save(); startLearn(more); }
        break;
      case 'start-review': startReview(); break;
      case 'choose': answerQuestion(el.getAttribute('data-i'), Number(el.getAttribute('data-i'))); break;
      case 'next':
        if (ui.session && ui.session.kind === 'learn' && ui.session.phase === 'cards') learnAdvance(false); else runnerNext();
        break;
      case 'knew': learnAdvance(true); break;
      case 'skip': skipQuestion(); break;
      case 'quit': ui.session = null; break;
      case 'home': go('#home'); break;
      case 'filter': ui.filter = el.getAttribute('data-f'); render(); break;
      case 'open-word': go('#word-' + encodeURIComponent(el.getAttribute('data-id'))); break;
      case 'introduce': introduce(p, el.getAttribute('data-id'), false); S.save(); render(); break;
      case 'switch-profile': S.setActive(el.getAttribute('data-id')); WW.setSpelling(P().spelling); go('#home'); break;
      case 'add-profile': ui.adding = true; render(); break;
      case 'cancel-add': ui.adding = false; render(); break;
      case 'export': exportBackup(); break;
      case 'sync-signin': WW.sync.signIn(); break;
      case 'sync-now': WW.sync.syncNow(); break;
      case 'sync-signout': WW.sync.signOut(); break;
      case 'delete-profile':
        if (window.confirm('Delete "' + p.name + '" and all progress on this device?')) { S.deleteProfile(p.id); go('#home'); }
        break;
    }
  });

  document.addEventListener('submit', function (ev) {
    var form = ev.target.closest('form[data-form]');
    if (!form) return;
    ev.preventDefault();
    var kind = form.getAttribute('data-form'), d = formData(form), p = P();
    if (kind === 'setup') {
      var av = WW.content.available, langs = [].concat(d.langs || []).filter(function (l) { return av.indexOf(l) >= 0; });
      if (!langs.length) langs = [av[0] || 'de'];
      var nat = d.native || 'de', lb = levelsFrom(d, langs);
      langs.forEach(function (l) { if (!lb[l]) { var all = WW.levelsAvailable(l, nat); if (all.length) lb[l] = [all[0].wl]; } });
      var np = S.createProfile({ name: d.name, mode: d.mode, spelling: d.spelling, perDay: parseInt(d.perDay, 10), native: nat, langs: langs, levelsBy: lb });
      ui.adding = false; WW.setSpelling(np.spelling); go('#home'); render();
    } else if (kind === 'answer') {
      answerQuestion(d.answer || '', null);
    } else if (kind === 'search') {
      ui.query = d.q || ''; render();
    } else if (kind === 'test') {
      startTest(d.scope || 'all', parseInt(d.n, 10) || 10, d.kind);
    } else if (kind === 'settings') {
      try {
      p.name = (d.name || p.name).trim() || p.name; p.mode = d.mode; p.spelling = d.spelling; p.perDay = Math.max(1, Math.min(20, parseInt(d.perDay, 10) || p.perDay || 5));
      p.trLangs = [].concat(d.trLangs || []).filter(function (l) { return ['de', 'en', 'fr'].indexOf(l) >= 0; }); p.translations = p.trLangs.length > 0;
      p.choices = Math.max(3, Math.min(6, parseInt(d.choices, 10) || p.choices || 0)) || null; p.sfx = d.sfx !== 'off';
      p.expl = ['both', 'own', 'original'].indexOf(d.expl) >= 0 ? d.expl : 'both'; p.bg = d.bg || 'cream'; p.grammar = d.grammar; p.settingsAt = Date.now();
      var av2 = WW.content.available, langs2 = [].concat(d.langs || p.langs).filter(function (l) { return av2.indexOf(l) >= 0; });
      if (langs2.length) { p.langs = langs2; if (d.native) p.native = d.native; }
      var lb2 = levelsFrom(d, p.langs);
      p.levelsBy = p.levelsBy || {}; Object.keys(lb2).forEach(function (l) { p.levelsBy[l] = lb2[l]; });
      refreshPlans(p);                             // today's words follow the new levels immediately
      S.save(); WW.setSpelling(p.spelling); flash('Settings saved');
      } catch (err) { flash('Could not save: ' + (err && err.message || err)); }
    }
  });

  document.addEventListener('input', function (ev) {
    if (ev.target && (ev.target.name === 'perDay' || ev.target.name === 'choices')) {
      var out = ev.target.closest('form') && ev.target.closest('form').querySelector(ev.target.name === 'perDay' ? '.perday-out' : '.choices-out');
      if (out) out.textContent = ev.target.value;
    }
    if (ev.target && ev.target.closest && ev.target.closest('form[data-form="settings"]')) { syncSave(ev.target.closest('form')); return; }
    if (ev.target && (ev.target.name === 'perDay' || ev.target.name === 'choices')) return;
    if (ev.target && ev.target.id === 'q') {
      ui.query = ev.target.value; var pos = ev.target.selectionStart; render();
      var el = document.getElementById('q'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } }
    }
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el && el.closest && el.closest('form[data-form="settings"]')) syncSave(el.closest('form'));
    if (el && el.name === 'langs') {
      var form = el.closest('form');
      if (form) Array.prototype.forEach.call(form.querySelectorAll('input[name="langs"]'), function (i) {
        var fs = form.querySelector('.lvl-' + i.value); if (fs) fs.hidden = !i.checked;
      });
    }
    if (el && el.getAttribute && el.getAttribute('data-action') === 'import' && el.files && el.files[0]) {
      var rd = new FileReader();
      rd.onload = function () { try { S.importJSON(String(rd.result)); window.alert('Backup restored.'); go('#home'); } catch (e) { window.alert(e.message || 'Could not read this file.'); } };
      rd.readAsText(el.files[0]);
    }
  });

  function exportBackup() {
    var blob = new Blob([S.exportJSON()], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'wordwise-backup-' + WW.todayStr(now()) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ui.sheet) { ui.sheet = null; render(); } });
  window.addEventListener('hashchange', function () { ui.sheet = null; if (parseRoute().name !== 'session' && ui.session && ui.session.kind) { /* leaving a session by navigation */ ui.session = null; } render(); });

  /* no pinch zoom (iOS Safari ignores the viewport setting, so its gesture events are stopped as well) */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false }); });
  document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });

  /* ---------- start ---------- */
  speech.init();
  S.onSave = WW.sync.schedule;
  WW.sync.init();
  WW.app = { render: function () { if (ui.settingsDirty && parseRoute().name === 'options') return; render(); }, ui: ui, speech: speech };
  WW.loadContent().then(function () {
    var p = P(); if (p) WW.setSpelling(p.spelling);
    render();
  }).catch(function (e) {
    app.innerHTML = V.layout('<div class="center-msg"><h1 class="title">Could not load the words</h1><p>' + WW.esc(e.message || e) + '</p></div>');
  });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.WORDWISE_DATA) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* offline support is optional */ });
  }
})();
