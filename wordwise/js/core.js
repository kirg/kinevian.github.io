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

  /* Latin keeps every ending: no German umlaut rules (ae must not become a); u/v and i/j are treated alike, macrons ignored */
  WW.normLatin = function (s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/j/g, 'i').replace(/v/g, 'u').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  };
  WW.normFor = function (lang) { return lang === 'la' ? WW.normLatin : WW.norm; };

  WW.wordWithArticle = function (c) {
    var g = c.grammar || {};
    if (c.pos !== 'noun' || !g.article) return c.lemma;
    return g.article === "l'" ? "l'" + c.lemma : g.article + ' ' + c.lemma;
  };
  WW.ARTICLE_CLASS = { der: 'art-m', die: 'art-f', das: 'art-n', le: 'art-m', la: 'art-f', un: 'art-m', une: 'art-f' };
  /* colour class of a noun's article: by gender (der/le blue, die/la red, das green) */
  WW.artClass = function (c) {
    var g = c.grammar || {};
    return { m: 'art-m', f: 'art-f', n: 'art-n' }[g.gender] || WW.ARTICLE_CLASS[g.article] || '';
  };
  WW.POS_LABEL = { noun: 'noun', verb: 'verb', adjective: 'adjective', adverb: 'adverb', preposition: 'preposition',
                   conjunction: 'conjunction', pronoun: 'pronoun', interjection: 'interjection', phrase: 'phrase' };

  /* ---------- content ---------- */
  WW.LANG_NAME = { de: 'German', fr: 'French', en: 'English', la: 'Latin' };
  WW.content = { cards: [], byId: new Map(), themesBy: {}, loadedLangs: {}, loaded: false, manifest: null, available: ['de'] };

  var ARTICLES = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|le|la|les|un|une|the|a|an)\s+/i;
  function addForms(c) {
    var map = new Map();                       // normalized form -> surface form
    var surfaces = [];                         // every written form (the search map above folds umlauts, so it can hide some)
    function add(x) { if (!x) return; surfaces.push(String(x)); var n = WW.norm(x); if (n && !map.has(n)) map.set(n, String(x)); }
    function addTokens(x) {
      if (!x) return;
      String(x).split(/[ ,\/]+/).forEach(function (p) {
        if (p && !/^(der|die|das|den|dem|des|ich|du|er|sie|wir|ihr|es|am|haben|sein|more|most|le|la|les|je|tu|il|nous|vous|ils)$/i.test(p)) add(p);
      });
    }
    var g = c.grammar || {};
    add(c.lemma);
    if (c.lang === 'la') {
      if (c.pos === 'noun') {
        add(g.genitive_sg);
        Object.keys(g.cases || {}).forEach(function (k) { var r = g.cases[k] || {}; add(r.sg); add(r.pl); });
      } else if (c.pos === 'verb') {
        (g.principal_parts || []).forEach(add);
        Object.keys(g.present || {}).forEach(function (k) { add(g.present[k]); });
      } else if (c.pos === 'adjective') {
        Object.keys(g.forms || {}).forEach(function (k) { add(g.forms[k]); });
        add(g.genitive_sg);
      }
    } else if (c.pos === 'noun') {
      addTokens(g.plural); addTokens(g.genitive_sg);
      Object.keys(g.cases || {}).forEach(function (k) {
        var row = g.cases[k] || {};
        ['sg', 'pl'].forEach(function (n) { if (row[n]) add(String(row[n]).replace(ARTICLES, '')); });
      });
    } else if (c.pos === 'verb') {
      [g.present_3sg, g.preterite_3sg, g.third_person, g.past].forEach(function (x) { if (x) add(String(x).split(' ')[0]); });
      add(g.participle); add(g.past_participle);
      Object.keys(g.present || {}).forEach(function (p) { if (g.present[p]) add(String(g.present[p]).split(' ')[0]); });
    } else if (c.pos === 'adjective') {
      addTokens(g.comparative); addTokens(g.superlative);
      [g.masc_sg, g.fem_sg, g.masc_pl, g.fem_pl, g.before_vowel].forEach(add);
    }
    c._formMap = map; c._surfaces = surfaces;
    c._lemmaN = WW.norm(c.lemma);
    var tr = [];                               // normalized translations in the other languages, for lookup by meaning
    (c.senses || []).forEach(function (s) {
      Object.keys(s.translations || {}).forEach(function (l) {
        if (l === c.lang) return;
        String(s.translations[l] || '').split(/[;,\/]/).forEach(function (p) { tr.push(WW.norm(p.replace(/^(to |der |die |das |le |la |l'|un |une )/i, ''))); });
      });
    });
    c._tr = tr.filter(Boolean);
    c._en = c._tr;
  }

  function reindex() {
    var cards = WW.content.cards;
    WW.content.byId = new Map(cards.map(function (c) { return [c.id, c]; }));
    var by = {};
    cards.forEach(function (c) { var t = by[c.lang] || (by[c.lang] = {}); (c.themes || []).forEach(function (x) { t[x] = 1; }); });
    WW.content.themesBy = {};
    Object.keys(by).forEach(function (l) { WW.content.themesBy[l] = Object.keys(by[l]).sort(); });
    WW.content.loaded = true;
  }

  /* add the cards of one pack file (replaces already loaded cards of the same language) */
  WW.addCards = function (text) {
    var cards = [], langs = {};
    String(text).split('\n').forEach(function (line) {
      line = line.trim();
      if (!line) return;
      try { var c = JSON.parse(line); if (c && c.id && c.lemma && c.lang) { cards.push(c); langs[c.lang] = 1; } } catch (e) { /* skip a broken line */ }
    });
    WW.content.cards = WW.content.cards.filter(function (c) { return !langs[c.lang]; });
    cards.forEach(function (c) { c.tr = (c.ext && c.ext.tr) || {}; addForms(c); WW.content.cards.push(c); });
    Object.keys(langs).forEach(function (l) { WW.content.loadedLangs[l] = true; });
    reindex();
    return cards.length;
  };
  WW.setCards = function (text) {              // replaces everything (used by tests)
    WW.content.cards = []; WW.content.loadedLangs = {};
    return WW.addCards(text);
  };

  /* the manifest says which languages and levels exist, without loading any cards */
  WW.loadManifest = function () {
    var done = function (m) {
      WW.content.manifest = m || null; WW.content.loaded = true;
      var langs = m && m.languages ? Object.keys(m.languages) : ['de'];
      var order = { de: 0, fr: 1, en: 2, la: 3 };
      WW.content.available = langs.sort(function (a, b) { return (order[a] == null ? 9 : order[a]) - (order[b] == null ? 9 : order[b]); });
      return WW.content.available;
    };
    if (root.WORDWISE_DATA) return Promise.resolve(done(root.WORDWISE_DATA.manifest || null));
    return fetch('data/manifest.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(done);
  };
  WW.loadLanguage = function (lang) {
    if (WW.content.loadedLangs[lang]) return Promise.resolve();
    if (root.WORDWISE_DATA && root.WORDWISE_DATA[lang]) { WW.addCards(root.WORDWISE_DATA[lang]); return Promise.resolve(); }
    return fetch('data/' + lang + '.jsonl', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('data/' + lang + '.jsonl: ' + r.status);
      return r.text();
    }).then(function (t) { WW.addCards(t); });
  };
  WW.ensureLanguages = function (langs) { return Promise.all((langs || []).map(WW.loadLanguage)); };
  WW.loadContent = WW.loadManifest;            // start-up step; the cards of a language load when a profile needs them

  WW.card = function (id) { return WW.content.byId.get(id); };

  /* words inside definitions and sentences that are themselves words in the collection: find the card for a word as written.
     Prefers a card whose spelling matches exactly (Essen the noun, essen the verb), then the base form over an inflected one. */
  var lookupIdx = {};
  /* spelling must match (an umlaut or accent makes another word: oder is not öde); only capitals are ignored, and Latin ignores macrons and u/v, i/j */
  function lookupKey(lang) { return lang === 'la' ? WW.normLatin : function (s) { return String(s == null ? '' : s).normalize('NFC').toLowerCase(); }; }
  function buildLookup(lang) {
    var cur = lookupIdx[lang];
    if (cur && cur.n === WW.content.cards.length) return cur.map;
    var nf = lookupKey(lang), map = {};
    WW.content.cards.forEach(function (card) {
      if (card.lang !== lang || !card._surfaces) return;
      card._surfaces.forEach(function (surface) {
        var k = nf(surface); if (!k) return;
        (map[k] || (map[k] = [])).push({ c: card, s: surface, lemma: surface === card.lemma });
      });
    });
    lookupIdx[lang] = { n: WW.content.cards.length, map: map };
    return map;
  }
  WW.lookup = function (lang, token, self) {
    var nf = lookupKey(lang), k = nf(token);
    if (!k || k.length < 3) return null;
    var arr = buildLookup(lang)[k];
    if (!arr) return null;
    if (self && self.lang === lang && self._surfaces && self._surfaces.some(function (surface) { return nf(surface) === k; })) return null;
    var best = null, score = -1;
    arr.forEach(function (e) {
      var sc = (e.s === token ? 2 : 0) + (e.lemma ? 1 : 0);
      if (sc > score) { score = sc; best = e.c; }
    });
    return best;
  };

  /* word levels (wl): school grades for the learner's own language, CEFR for foreign languages */
  var GRADE = { 1: 'Grade 2', 2: 'Grade 3', 3: 'Grade 4', 4: 'Grade 5', 5: 'Grade 6', 6: 'Grade 7', 7: 'Grade 8', 8: 'Grades 9-10', 9: 'Grades 11-12', 10: 'College', 11: 'Advanced', 12: 'Expert' };
  var AGE = { 1: '7-8', 2: '8-9', 3: '9-10', 4: '10-11', 5: '11-12', 6: '12-13', 7: '13-14', 8: '14-16', 9: '16-18' };
  var CEFR = { 1: 'Pre-A1 (first words)', 2: 'A1 (beginner)', 3: 'A1+', 4: 'A2 (elementary)', 5: 'A2+', 6: 'B1 (intermediate)', 7: 'B1+', 8: 'B2', 9: 'B2+', 10: 'C1', 11: 'C1+', 12: 'C2' };
  var LATIN = { 1: 'Year 1, first half', 2: 'Year 1, second half', 3: 'Year 2, first half', 4: 'Year 2, second half', 5: 'Year 3, first half', 6: 'Year 3, second half', 7: 'Year 4, first half (authors)', 8: 'Year 4, second half (authors)' };
  WW.levelLabel = function (wl, lang, native) {
    if (lang === 'la') return 'Latin ' + (LATIN[wl] || 'level ' + wl);
    if (lang === 'en' && native !== 'en' && wl >= 9) return ({ 9: 'Advanced (B2+)', 10: 'C1 (GRE basics)', 11: 'GRE core', 12: 'GRE advanced' }[wl]) || ('Level ' + wl);
    if (lang && native && lang !== native) return CEFR[wl] ? 'Level ' + CEFR[wl] : 'Level ' + wl;
    return (GRADE[wl] || 'Level ' + wl) + ' words' + (AGE[wl] ? ' (age ' + AGE[wl] + ')' : '');
  };
  /* levels of a language with word counts (from the manifest, else from the loaded cards) */
  WW.levelsAvailable = function (lang, native) {
    lang = lang || 'de';
    var n = {}, m = WW.content.manifest && WW.content.manifest.languages && WW.content.manifest.languages[lang];
    if (m && m.levels) Object.keys(m.levels).forEach(function (k) { n[k] = m.levels[k]; });
    else WW.content.cards.forEach(function (c) { if (c.lang === lang) n[c.wl] = (n[c.wl] || 0) + 1; });
    return Object.keys(n).map(Number).sort(function (a, b) { return a - b; }).map(function (wl) { return { wl: wl, label: WW.levelLabel(wl, lang, native || 'de'), count: n[wl] }; });
  };
  /* a profile sees the levels it chose for each language (none chosen = all levels of that language) */
  WW.inLevels = function (p, c) {
    if (p.langs && p.langs.indexOf(c.lang) < 0) return false;
    var lv = (p.levelsBy || {})[c.lang];
    return !lv || !lv.length || lv.indexOf(c.wl) >= 0;
  };
  /* learner = the word is in a foreign language for this profile */
  WW.isLearner = function (p, c) { return !!c && c.lang !== (p && p.native || 'de'); };
  /* the language shown as the main translation: the learner's own language; for native words English */
  WW.baseLang = function (p, c) { var nat = (p && p.native) || 'de'; return c.lang !== nat ? nat : (c.lang === 'en' ? 'de' : 'en'); };
  WW.speechLang = function (c, p) {
    if (c.lang === 'la') return 'it-IT';          // no Latin voice exists on phones: Italian is the closest
    if (c.lang === 'fr') return 'fr-FR';
    if (c.lang === 'en') return 'en-GB';
    return p && p.spelling === 'de' ? 'de-DE' : 'de-CH';
  };

  /* search by lemma, any inflected form, or English meaning. Returns [{card, via, score}] */
  WW.search = function (q, langs) {
    var n = WW.norm(q);
    if (!n) return [];
    var out = [];
    WW.content.cards.forEach(function (c) {
      if (langs && langs.indexOf(c.lang) < 0) return;
      var score = 0, via = null;
      if (c._lemmaN === n) score = 100;
      else if (c._formMap.has(n)) { score = 90; via = c._formMap.get(n); }
      else if (c._lemmaN.indexOf(n) === 0) score = 70;
      else {
        if (c._tr.indexOf(n) >= 0) score = 60;
        else {
          var starts = false;
          c._formMap.forEach(function (surface, key) { if (!starts && key.indexOf(n) === 0) { starts = true; via = surface; } });
          if (starts) score = 50;
          else if (n.length >= 3 && c._lemmaN.indexOf(n) > 0) score = 30;
          else if (n.length >= 4 && c._tr.some(function (e) { return e.indexOf(n) === 0; })) score = 25;
        }
      }
      if (score) out.push({ card: c, via: via && WW.norm(via) !== c._lemmaN ? via : null, score: score });
    });
    out.sort(function (a, b) { return b.score - a.score || a.card.lemma.localeCompare(b.card.lemma, 'de'); });
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WW;
})(typeof window !== 'undefined' ? window : globalThis);
