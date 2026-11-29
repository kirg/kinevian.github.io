/* WordWise core: helpers, content loading, German spelling (Swiss/ß), search. Classic script, namespace WW. */
(function (root) {
  'use strict';
  var WW = root.WW = root.WW || {};

  /* ---------- small helpers ---------- */
  WW.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  WW.todayStr = function (now) {
    var d = new Date(now == null ? Date.now() : now);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  WW.startOfDay = function (now) {
    var d = new Date(now == null ? Date.now() : now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  WW.DAY = 86400000;
  WW.weekIndex = function (now) { return Math.floor(WW.startOfDay(now) / WW.DAY / 7); };
  WW.rng = function (seed) {           // small seeded random generator (mulberry32)
    var h = 1779033703 ^ seed.length;
    for (var i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    var a = h >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  WW.shuffle = function (arr, rnd) {
    rnd = rnd || Math.random;
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };

  /* ---------- German spelling: stored with ß, shown as Swiss "ss" when chosen ---------- */
  WW.spelling = 'ch';
  WW.setSpelling = function (s) { WW.spelling = s === 'de' ? 'de' : 'ch'; };
  WW.sp = function (text) {
    if (text == null) return text;
    return WW.spelling === 'ch' ? String(text).replace(/ß/g, 'ss').replace(/ẞ/g, 'SS') : String(text);
  };
  /* German text -> safe HTML, with the spelling choice applied */
  WW.T = function (text) { return WW.esc(WW.sp(text)); };
  /* text with [[marked]] words -> HTML with highlighted words */
  WW.hl = function (text) {
    return WW.T(text).replace(/\[\[([^\]]+)\]\]/g, '<b class="hl">$1</b>');
  };
  WW.plainMarks = function (text) { return String(text).replace(/\[\[([^\]]+)\]\]/g, '$1'); };

  /* matching: ignore case, ß/ss, umlauts (ä/ae), accents */
  WW.norm = function (s) {
    return String(s == null ? '' : s).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
      .replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  };

  WW.wordWithArticle = function (c) {
    return (c.pos === 'noun' && c.grammar && c.grammar.article) ? c.grammar.article + ' ' + c.lemma : c.lemma;
  };
  WW.ARTICLE_CLASS = { der: 'art-m', die: 'art-f', das: 'art-n' };
  WW.POS_LABEL = { noun: 'noun', verb: 'verb', adjective: 'adjective', adverb: 'adverb', preposition: 'preposition',
                   conjunction: 'conjunction', pronoun: 'pronoun', interjection: 'interjection', phrase: 'phrase' };

  /* ---------- content ---------- */
  WW.content = { cards: [], byId: new Map(), themes: [], loaded: false };

  var ARTICLES = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines)\s+/i;
  function addForms(c) {
    var map = new Map();                       // normalized form -> surface form
    function add(x) { if (!x) return; var n = WW.norm(x); if (n && !map.has(n)) map.set(n, String(x)); }
    function addTokens(x) {
      if (!x) return;
      String(x).split(/[ ,\/]+/).forEach(function (p) {
        if (p && !/^(der|die|das|den|dem|des|ich|du|er|sie|wir|ihr|es|am|haben|sein)$/i.test(p)) add(p);
      });
    }
    var g = c.grammar || {};
    add(c.lemma);
    if (c.pos === 'noun') {
      addTokens(g.plural); addTokens(g.genitive_sg);
      Object.keys(g.cases || {}).forEach(function (k) {
        var row = g.cases[k] || {};
        ['sg', 'pl'].forEach(function (n) { if (row[n]) add(String(row[n]).replace(ARTICLES, '')); });
      });
    } else if (c.pos === 'verb') {
      [g.present_3sg, g.preterite_3sg].forEach(function (x) { if (x) add(String(x).split(' ')[0]); });
      add(g.participle);
      Object.keys(g.present || {}).forEach(function (p) { if (g.present[p]) add(String(g.present[p]).split(' ')[0]); });
    } else if (c.pos === 'adjective') {
      addTokens(g.comparative); addTokens(g.superlative);
    }
    c._formMap = map;
    c._lemmaN = WW.norm(c.lemma);
    var en = [];
    (c.senses || []).forEach(function (s) { var t = (s.translations && s.translations.en) || ''; t.split(/[;,\/]/).forEach(function (p) { en.push(WW.norm(p.replace(/^to /, ''))); }); });
    c._en = en.filter(Boolean);
  }

  WW.setCards = function (text) {
    var cards = [];
    String(text).split('\n').forEach(function (line) {
      line = line.trim();
      if (!line) return;
      try { var c = JSON.parse(line); if (c && c.id && c.lemma) cards.push(c); } catch (e) { /* skip a broken line */ }
    });
    WW.content.cards = cards;
    WW.content.byId = new Map(cards.map(function (c) { return [c.id, c]; }));
    var themes = {};
    cards.forEach(function (c) { addForms(c); (c.themes || []).forEach(function (t) { themes[t] = (themes[t] || 0) + 1; }); });
    WW.content.themes = Object.keys(themes).sort();
    WW.content.loaded = true;
    return cards.length;
  };

  WW.loadContent = function () {
    if (root.WORDWISE_DATA && root.WORDWISE_DATA.de) {          // single-file preview build
      WW.setCards(root.WORDWISE_DATA.de);
      return Promise.resolve(WW.content.cards.length);
    }
    return fetch('data/de.jsonl', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('data/de.jsonl: ' + r.status);
      return r.text();
    }).then(function (t) { return WW.setCards(t); });
  };

  WW.card = function (id) { return WW.content.byId.get(id); };

  /* word levels (wl) as school grades, with the word counts in the loaded pack */
  var GRADE = { 1: 'Grade 2', 2: 'Grade 3', 3: 'Grade 4', 4: 'Grade 5', 5: 'Grade 6', 6: 'Grade 7', 7: 'Grade 8', 8: 'Grades 9-10', 9: 'Grades 11-12', 10: 'College', 11: 'Advanced', 12: 'Expert' };
  var AGE = { 1: '7-8', 2: '8-9', 3: '9-10', 4: '10-11', 5: '11-12', 6: '12-13', 7: '13-14', 8: '14-16', 9: '16-18' };
  WW.levelLabel = function (wl) { return (GRADE[wl] || 'Level ' + wl) + ' words' + (AGE[wl] ? ' (age ' + AGE[wl] + ')' : ''); };
  WW.levelsAvailable = function () {
    var n = {};
    WW.content.cards.forEach(function (c) { n[c.wl] = (n[c.wl] || 0) + 1; });
    return Object.keys(n).map(Number).sort(function (a, b) { return a - b; }).map(function (wl) { return { wl: wl, label: WW.levelLabel(wl), count: n[wl] }; });
  };
  /* a profile sees the levels it chose (none chosen = all levels) */
  WW.inLevels = function (p, c) { return !p.levels || !p.levels.length || p.levels.indexOf(c.wl) >= 0; };

  /* search by lemma, any inflected form, or English meaning. Returns [{card, via, score}] */
  WW.search = function (q) {
    var n = WW.norm(q);
    if (!n) return [];
    var out = [];
    WW.content.cards.forEach(function (c) {
      var score = 0, via = null;
      if (c._lemmaN === n) score = 100;
      else if (c._formMap.has(n)) { score = 90; via = c._formMap.get(n); }
      else if (c._lemmaN.indexOf(n) === 0) score = 70;
      else {
        if (c._en.indexOf(n) >= 0) score = 60;
        else {
          var starts = false;
          c._formMap.forEach(function (surface, key) { if (!starts && key.indexOf(n) === 0) { starts = true; via = surface; } });
          if (starts) score = 50;
          else if (n.length >= 3 && c._lemmaN.indexOf(n) > 0) score = 30;
          else if (n.length >= 4 && c._en.some(function (e) { return e.indexOf(n) === 0; })) score = 25;
        }
      }
      if (score) out.push({ card: c, via: via && WW.norm(via) !== c._lemmaN ? via : null, score: score });
    });
    out.sort(function (a, b) { return b.score - a.score || a.card.lemma.localeCompare(b.card.lemma, 'de'); });
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WW;
})(typeof window !== 'undefined' ? window : globalThis);
