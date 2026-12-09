/* WordWise views: functions that return HTML strings. All German text goes through WW.T (applies Swiss/ß choice). */
(function (root) {
  'use strict';
  var WW = root.WW = root.WW || {};
  var E = WW.esc, T = function (s) { return WW.T(s); };
  var V = WW.views = {};

  var ICON = {
    sound: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>',
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    flame: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-7 1-10z"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    nav: {
      home: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
      words: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
      tests: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="m9 14 2 2 4-4"/></svg>',
      progress: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
      options: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
    }
  };
  V.ICON = ICON;

  function chip(text, cls) { return '<span class="chip ' + (cls || '') + '">' + text + '</span>'; }
  function btn(label, action, attrs, cls) {
    return '<button type="button" class="btn ' + (cls || '') + '" data-action="' + action + '"' + (attrs || '') + '>' + label + '</button>';
  }
  function speakBtn(text, label, rate, lang) {
    return '<button type="button" class="icon-btn" data-action="speak" data-text="' + E(text) + '"' + (rate ? ' data-rate="' + rate + '"' : '') + (lang ? ' data-lang="' + lang + '"' : '') +
      ' aria-label="' + E(label || 'Listen') + '">' + ICON.sound + '</button>';
  }
  function artSpan(c) {
    var a = c.grammar && c.grammar.article;
    if (c.pos !== 'noun' || !a) return '';
    return '<span class="art ' + WW.artClass(c) + '">' + E(a) + '</span>' + (a === "l'" ? '' : ' ');
  }
  V.wordHTML = function (c) { return artSpan(c) + T(c.lemma); };

  var STATUS_LABEL = { new: 'New', learning: 'Learning', familiar: 'Familiar', strong: 'Strong', mastered: 'Mastered' };
  V.STATUS_LABEL = STATUS_LABEL;
  function statusChip(st) { return '<span class="dot st-' + st + '" aria-hidden="true"></span><span class="sr-only">' + STATUS_LABEL[st] + '</span>'; }

  /* the language the learner is working on (each language is its own stream: plan, review, tests, progress) */
  V.langBar = function (langs, cur) {
    if (!langs || langs.length < 2) return '';
    return '<div class="langtabs" role="tablist" aria-label="Language">' + langs.map(function (l) {
      return '<button type="button" role="tab" class="langtab' + (l === cur ? ' on' : '') + '" data-action="set-lang" data-lang="' + l + '" aria-selected="' + (l === cur) + '">' + E(LN[l] || l) + '</button>';
    }).join('') + '</div>';
  };

  /* text in which every word that is itself a word in the collection can be tapped to see its meaning */
  V.linkify = function (text, lang, self, withMarks) {
    var fmt = lang === 'de' ? T : E, re = /[\p{L}][\p{L}'’\-]*/gu;
    var parts = String(text == null ? '' : text).split(/(\[\[[^\]]+\]\])/);
    return parts.map(function (seg) {
      var mk = seg.match(/^\[\[([^\]]+)\]\]$/);
      if (mk) return withMarks ? '<b class="hl">' + fmt(mk[1]) + '</b>' : fmt(mk[1]);
      var out = '', last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(seg))) {
        var card = WW.lookup(lang, m[0], self);
        out += fmt(seg.slice(last, m.index));
        out += card ? '<button type="button" class="xw" data-action="lookup" data-lang="' + lang + '" data-w="' + E(m[0]) + '">' + fmt(m[0]) + '</button>' : fmt(m[0]);
        last = m.index + m[0].length;
      }
      return out + fmt(seg.slice(last));
    }).join('');
  };
  /* the language a definition is written in (Latin cards are explained in German) */
  V.defLang = function (c) { return c.lang === 'la' ? 'de' : c.lang; };

  /* small sheet with a word's meaning: opens over the current page, so a learning session is not interrupted */
  V.sheet = function (o) {
    var c = o.card, s = (c.senses || [])[0] || {}, kid = o.mode === 'kid', dl = V.defLang(c);
    var nat = o.native || 'de', base = WW.baseLang({ native: nat }, c), tr = (s.translations || {})[base];
    var h = '<div class="sheet-back" data-action="sheet-close"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="Meaning of ' + E(c.lemma) + '">' +
      '<div class="row between"><h2 class="sheet-word" lang="' + c.lang + '">' + V.wordHTML(c) + '</h2><div class="row gap">' +
      speakBtn(c.lemma, 'Listen', 0, c.lang) + '<button type="button" class="icon-btn" data-action="sheet-close" aria-label="Close">' + ICON.close + '</button></div></div>' +
      '<p class="muted small">' + E(WW.POS_LABEL[c.pos] || c.pos) + (tr && c.lang !== nat ? ' · ' + E(tr) : '') + '</p>' +
      '<p class="def" lang="' + dl + '">' + V.linkify(kid ? s.kid_def : (s.adult_def || s.kid_def), dl, c) + '</p>' +
      (function () { var t = (c.tr || {})[nat], x = t && (kid ? t.kid_def : (t.adult_def || t.kid_def)); return x && dl !== nat && o.expl !== 'original' ? '<p class="def tl-only" lang="' + nat + '">' + (nat === 'de' ? T : E)(x) + '</p>' : ''; })();
    if ((s.examples || [])[0]) h += '<p class="muted small" lang="' + c.lang + '">' + V.linkify(s.examples[0].text, c.lang, c, true) + '</p>';
    h += '<div class="row gap wrap">' + (o.canBack ? btn('Back', 'sheet-back', '', 'small ghost') : '') + (o.canOpen ? btn('Open the full card', 'sheet-open', ' data-id="' + E(c.id) + '"', 'small') : '') + '</div></section>';
    return h;
  };

  /* ---------- layout ---------- */
  V.layout = function (inner, o) {
    o = o || {};
    var nav = '';
    if (o.nav) {
      var items = [['home', 'Today'], ['words', 'Words'], ['tests', 'Tests'], ['progress', 'Progress'], ['options', 'Settings']];
      nav = '<nav class="tabbar" aria-label="Main">' + items.map(function (it) {
        return '<a href="#' + it[0] + '" class="tab' + (o.route === it[0] ? ' on' : '') + '"' + (o.route === it[0] ? ' aria-current="page"' : '') + '>' + ICON.nav[it[0]] + '<span>' + it[1] + '</span></a>';
      }).join('') + '</nav>';
    }
    return '<div class="shell' + (o.nav ? ' has-nav' : '') + '"><main id="main" tabindex="-1">' + inner + '</main>' + nav + (o.toast ? '<div class="toast" role="status">' + E(o.toast) + '</div>' : '') + (o.sheet || '') + '</div>';
  };

  V.loading = function (msg) { return '<div class="center-msg"><p>' + E(msg || 'Loading…') + '</p></div>'; };

  /* ---------- setup ---------- */
  /* which word levels: checkboxes; `chosen` = array of wl numbers, null = first level only */
  V.levelField = function (levels, chosen, lang, legend, hidden) {
    if (levels.length < 2) return '';
    var name = lang ? 'levels_' + lang : 'levels';
    return '<fieldset class="field lvl lvl-' + (lang || '') + '"' + (hidden ? ' hidden' : '') + '><legend>' + E(legend || 'Which words?') + '</legend>' + levels.map(function (l, i) {
      var on = chosen && chosen.length ? chosen.indexOf(l.wl) >= 0 : (chosen === null ? i === 0 : true);
      return '<label class="radio"><input type="checkbox" name="' + name + '" value="' + l.wl + '"' + (on ? ' checked' : '') + '><span><b>' + E(l.label) + '</b><small>' + l.count + ' words</small></span></label>';
    }).join('') + '</fieldset>';
  };
  var LN = { de: 'German', fr: 'French', en: 'English', la: 'Latin' };
  /* language pickers: which languages to learn, own language */
  V.langFields = function (o, p) {
    var av = o.languages || ['de'], h = '';
    var on = function (l) { return p ? (p.langs || ['de']).indexOf(l) >= 0 : l === av[0]; };
    if (av.length > 1) {
      h += '<fieldset class="field"><legend>Languages to learn</legend>' + av.map(function (l) {
        return '<label class="radio"><input type="checkbox" name="langs" value="' + l + '"' + (on(l) ? ' checked' : '') + '><span><b>' + LN[l] + '</b></span></label>';
      }).join('') + '</fieldset>' +
      '<label class="field"><span>My own language</span><select name="native">' + ['de', 'fr', 'en'].map(function (l) {
        return '<option value="' + l + '"' + ((p ? p.native : 'de') === l ? ' selected' : '') + '>' + LN[l] + '</option>';
      }).join('') + '</select><small class="muted">Words in your own language come with school-level explanations; words in other languages are taught as a foreign language with translations.</small></label>';
    }
    av.forEach(function (l) {
      var lv = (o.levelsBy || {})[l] || [];
      h += V.levelField(lv, p ? (p.levelsBy || {})[l] || [] : null, l, LN[l] + ': which words?', !on(l));
    });
    return h;
  };
  /* new words per day: a slider from 1 to 20 */
  /* which languages translations are shown in: only the ones this learner works with or speaks */
  V.trField = function (p, available) {
    var opts = [p.native].concat(p.langs).filter(function (l, i, a) { return a.indexOf(l) === i; });
    if (opts.length < 2) return '';                 // only one language involved: nothing to translate
    return '<fieldset class="field"><legend>Show translations in</legend>' + opts.map(function (l) {
      var on = (p.trLangs || []).indexOf(l) >= 0;
      return '<label class="radio sm"><input type="checkbox" name="trLangs" value="' + l + '"' + (on ? ' checked' : '') + '><span>' + E(LN[l] || l) + (l === p.native ? ' <small>(own language)</small>' : '') + '</span></label>';
    }).join('') + '<small class="muted">Words in another language always show their meaning in your own language.</small></fieldset>';
  };
  var BGS = [['cream', 'Cream', '#F6F4EE'], ['white', 'White', '#FFFFFF'], ['sky', 'Sky', '#E8F1FB'], ['mint', 'Mint', '#E6F4EA'], ['rose', 'Rose', '#FBEAF0'], ['lilac', 'Lilac', '#EFEAFB'], ['sun', 'Sun', '#FFF6D6']];
  V.bgField = function (cur) {
    cur = cur || 'cream';
    return '<fieldset class="field"><legend>Background colour (light mode)</legend><div class="swatches">' + BGS.map(function (b) {
      return '<label class="swatch"><input type="radio" name="bg" value="' + b[0] + '"' + (cur === b[0] ? ' checked' : '') + '><span style="background:' + b[2] + '" title="' + b[1] + '"></span><small>' + b[1] + '</small></label>';
    }).join('') + '</div></fieldset>';
  };
  /* how the explanations (word story, memory tip, related words, notes) are shown when they are written in another language than the learner's own */
  V.explField = function (p) {
    var cur = p.expl || 'both', nm = LN[p.native || 'de'] || 'my language';
    var rad = function (val, label) { return '<label class="radio"><input type="radio" name="expl" value="' + val + '"' + (cur === val ? ' checked' : '') + '><span><b>' + label + '</b></span></label>'; };
    return '<fieldset class="field"><legend>Explanations in other languages</legend>' +
      '<small class="muted">Word story, memory tip, related words and notes can come with a translation into ' + E(nm) + ' (as far as translations exist).</small>' +
      rad('both', 'Original and ' + E(nm)) + rad('own', 'Only ' + E(nm) + ' (where there is a translation)') + rad('original', 'Only the original') + '</fieldset>';
  };
  V.perDayField = function (val) {
    val = Math.max(1, Math.min(20, parseInt(val, 10) || 5));
    return '<label class="field"><span>New words per day: <output class="perday-out" aria-live="polite">' + val + '</output></span>' +
      '<input type="range" name="perDay" min="1" max="20" step="1" value="' + val + '" aria-label="New words per day"></label>';
  };
  V.setup = function (o) {
    o = o || {};
    return '<section class="setup"><h1 class="title">WordWise</h1>' +
      '<p class="lead">A few new words a day, with flashcards and tests. Progress is saved on this device.</p>' +
      '<form data-form="setup" class="card stack" autocomplete="off">' +
      '<label class="field"><span>Name</span><input name="name" required maxlength="24" value="' + E(o.name || '') + '" placeholder="e.g. Mia"></label>' +
      '<fieldset class="field"><legend>Who is learning?</legend>' +
      '<label class="radio"><input type="radio" name="mode" value="kid" checked><span><b>Child</b><small>Bigger buttons, simple explanations, answers by tapping</small></span></label>' +
      '<label class="radio"><input type="radio" name="mode" value="adult"><span><b>Teen or adult</b><small>Full details, typed answers, case tables</small></span></label></fieldset>' +
      '<fieldset class="field"><legend>German spelling</legend>' +
      '<label class="radio"><input type="radio" name="spelling" value="ch" checked><span><b>Swiss</b><small>ss instead of ß (Strasse)</small></span></label>' +
      '<label class="radio"><input type="radio" name="spelling" value="de"><span><b>Standard (Germany, Austria)</b><small>with ß (Straße)</small></span></label></fieldset>' +
      V.langFields(o, null) +
      V.perDayField(5) +
      '<button class="btn primary big" type="submit">Start</button>' + (o.canCancel ? btn('Cancel', 'cancel-add', '', 'ghost') : '') + '</form></section>';
  };

  /* ---------- word card ---------- */
  function sec(title, body, cls) { return '<section class="sec ' + (cls || '') + '"><h2>' + title + '</h2>' + body + '</section>'; }

  var CASE_NAMES = [['nom', 'Nominativ', 'wer? was?'], ['acc', 'Akkusativ', 'wen? was?'], ['dat', 'Dativ', 'wem?'], ['gen', 'Genitiv', 'wessen?']];
  function boldArticle(form) {
    if (!form) return '<span class="muted">–</span>';
    var m = String(form).match(/^(der|die|das|den|dem|des)\s+(.*)$/);
    return m ? '<b>' + T(m[1]) + '</b> ' + T(m[2]) : T(form);
  }
  var CASE_LABEL = { acc: 'accusative', dat: 'dative', gen: 'genitive', 'two-way': 'accusative or dative' };

  var LA_CASE = [['nom', 'Nominative'], ['gen', 'Genitive'], ['dat', 'Dative'], ['acc', 'Accusative'], ['abl', 'Ablative']];
  var LA_GENDER = { m: 'masculine', f: 'feminine', n: 'neuter' };
  function grammarLa(c, o) {
    var g = c.grammar || {}, h = '', full = o.full;
    if (c.pos === 'noun') {
      h += '<p><b>' + T(c.lemma) + ', ' + T(g.genitive_sg || '') + '</b> <span class="art ' + WW.artClass(c) + '">' + E(LA_GENDER[g.gender] || '') + '</span> <span class="muted">· ' + E(g.declension || '') + (String(g.declension) === '1' ? 'st' : String(g.declension) === '2' ? 'nd' : String(g.declension) === '3' ? 'rd' : 'th') + ' declension</span></p>';
      if (full && g.cases) {
        h += '<table class="cases"><thead><tr><th scope="col">Case</th><th scope="col">Singular</th><th scope="col">Plural</th></tr></thead><tbody>';
        LA_CASE.forEach(function (k) {
          var r = g.cases[k[0]] || {};
          h += '<tr><th scope="row">' + k[1] + '</th><td lang="la">' + (r.sg ? '<b>' + T(r.sg) + '</b>' : '<span class="muted">–</span>') + '</td><td lang="la">' + (r.pl ? '<b>' + T(r.pl) + '</b>' : '<span class="muted">–</span>') + '</td></tr>';
        });
        h += '</tbody></table>';
      }
    } else if (c.pos === 'verb') {
      h += '<p><b>' + (g.principal_parts || []).map(T).join(', ') + '</b></p><p class="muted">' + E(g.conjugation === 'irregular' ? 'irregular verb' : g.conjugation === 'deponent' ? 'deponent verb' : 'conjugation ' + g.conjugation) + '</p>';
      if (full && g.present) {
        var rows = [['1sg', '1pl'], ['2sg', '2pl'], ['3sg', '3pl']], lab = { '1sg': 'ego', '2sg': 'tu', '3sg': 'is/ea/id', '1pl': 'nos', '2pl': 'vos', '3pl': 'ei/eae/ea' };
        h += '<table class="cases"><thead><tr><th colspan="2" scope="colgroup">Present tense, active</th></tr></thead><tbody>' +
          rows.map(function (r) { return '<tr><td lang="la"><span class="muted">' + lab[r[0]] + '</span> ' + T(g.present[r[0]] || '') + '</td><td lang="la"><span class="muted">' + lab[r[1]] + '</span> ' + T(g.present[r[1]] || '') + '</td></tr>'; }).join('') + '</tbody></table>';
      }
    } else if (c.pos === 'adjective') {
      var f = g.forms || {};
      h += '<p><b>' + T(f.m || '') + ', ' + T(f.f || '') + ', ' + T(f.n || '') + '</b></p><p class="muted">' + (g.declension === '3' ? 'third declension' : 'first and second declension') + (g.genitive_sg ? ' · genitive ' + T(g.genitive_sg) : '') + '</p>';
    } else if (c.pos === 'preposition') {
      h += '<p>Takes the <b>' + ({ acc: 'accusative', abl: 'ablative', 'acc/abl': 'accusative or ablative' }[g.governs] || E(g.governs || '')) + '</b>.</p>';
    }
    return h;
  }
  function grammarFr(c, o) {
    var g = c.grammar || {}, h = '', full = o.full;
    if (c.pos === 'noun') {
      var gt = { m: 'masculine', f: 'feminine' }[g.gender] || '';
      h += '<p>' + (g.article ? '<span class="art ' + WW.artClass(c) + '">' + E(g.article) + '</span>' + (g.article === "l'" ? '' : ' ') : '') + '<b>' + T(c.lemma) + '</b> <span class="muted">(' + gt + ')</span></p>';
      h += '<p>Plural: ' + (g.plural ? '<b>les ' + T(g.plural) + '</b>' : '<span class="muted">no plural</span>') + '</p>';
      if (g.article === "l'") h += '<p class="note">Before a vowel or a silent h, <b>le</b> and <b>la</b> both become <b>l\'</b>, so look at the colour or the gender above to know which it is.</p>';
      if (g.h_aspire) h += '<p class="note">Aspirated h: no elision (<b>le</b> ' + T(c.lemma) + ').</p>';
    } else if (c.pos === 'verb') {
      var aux = g.auxiliary === 'être' ? 'est' : 'a';
      h += '<p><b>' + T(c.lemma) + '</b>' + (g.group ? ' <span class="muted">(group ' + E(g.group) + ')</span>' : '') + (g.reflexive ? ' <span class="muted">(reflexive: se)</span>' : '') + '</p>';
      h += '<p>perfect: <b>il ' + aux + ' ' + T(g.participle || '') + '</b></p>';
      if (full && g.present) {
        var rows = [['je', 'nous'], ['tu', 'vous'], ['il', 'ils']];
        h += '<table class="cases"><thead><tr><th colspan="2" scope="colgroup">Présent</th></tr></thead><tbody>' +
          rows.map(function (r) { return '<tr><td lang="fr"><span class="muted">' + r[0] + '</span> ' + T(g.present[r[0]] || '') + '</td><td lang="fr"><span class="muted">' + r[1] + '</span> ' + T(g.present[r[1]] || '') + '</td></tr>'; }).join('') + '</tbody></table>';
      } else if (g.present) {
        h += '<p>je <b>' + T(g.present.je || '') + '</b> · nous <b>' + T(g.present.nous || '') + '</b></p>';
      }
    } else if (c.pos === 'adjective') {
      h += '<p>masc. <b>' + T(g.masc_sg || '') + '</b> · fém. <b>' + T(g.fem_sg || '') + '</b></p><p>pl. <b>' + T(g.masc_pl || '') + '</b> / <b>' + T(g.fem_pl || '') + '</b>' +
        (g.before_vowel ? ' · before a vowel: <b>' + T(g.before_vowel) + '</b>' : '') + '</p>';
    }
    return h;
  }
  function grammarEn(c, o) {
    var g = c.grammar || {}, h = '';
    if (c.pos === 'noun') {
      h += g.countable === false ? '<p class="muted">Uncountable: no plural.</p>' : '<p>Plural: <b>' + T(g.plural || '') + '</b></p>';
    } else if (c.pos === 'verb') {
      h += '<p>he/she: <b>' + T(g.third_person || '') + '</b> · past: <b>' + T(g.past || '') + '</b> · past participle: <b>' + T(g.past_participle || '') + '</b></p>';
    } else if (c.pos === 'adjective') {
      h += '<p>Comparative: <b>' + T(g.comparative || '–') + '</b> · Superlative: <b>' + T(g.superlative || '–') + '</b></p>';
    }
    return h;
  }

  function grammarHTML(c, o) {
    var g = c.grammar || {}, h = '', full = o.full;
    if (c.lang === 'la') return grammarLa(c, o);
    if (c.lang === 'fr') return grammarFr(c, o);
    if (c.lang === 'en') return grammarEn(c, o);
    if (c.pos === 'noun') {
      var genderTxt = { m: 'masculine', f: 'feminine', n: 'neuter' }[g.gender] || '';
      h += '<p>' + (g.article ? '<span class="art ' + WW.artClass(c) + '">' + E(g.article) + '</span> ' : '') + '<b>' + T(c.lemma) + '</b> <span class="muted">(' + genderTxt + ')</span></p>';
      h += '<p>Plural: ' + (g.plural ? '<b>die ' + T(g.plural) + '</b>' : '<span class="muted">no plural</span>') +
        (g.genitive_sg ? ' · Genitive: <b>' + T(g.genitive_sg) + '</b>' : '') + '</p>';
      if (g.n_declension) h += '<p class="note">This noun adds <b>-n / -en</b> in most cases (n-declension).</p>';
      if (full && g.cases) {
        h += '<table class="cases"><thead><tr><th scope="col">Case</th><th scope="col">Singular</th><th scope="col">Plural</th></tr></thead><tbody>';
        CASE_NAMES.forEach(function (k) {
          var r = g.cases[k[0]] || {};
          h += '<tr><th scope="row">' + k[1] + '<small>' + k[2] + '</small></th><td lang="de">' + boldArticle(r.sg) + '</td><td lang="de">' + boldArticle(r.pl) + '</td></tr>';
        });
        h += '</tbody></table>';
      }
    } else if (c.pos === 'verb') {
      var aux = g.auxiliary === 'sein' ? 'ist' : 'hat';
      h += '<p><b>' + T(c.lemma) + '</b>' + (g.reflexive ? ' <span class="muted">(reflexive: sich)</span>' : '') + '</p>';
      h += '<p>er/sie/es: <b>' + T(g.present_3sg || '') + '</b> · past: <b>' + T(g.preterite_3sg || '') + '</b> · perfect: <b>' + aux + ' ' + T(g.participle || '') + '</b></p>';
      if (g.separable_prefix) h += '<p class="note">Separable verb: the prefix <b>' + T(g.separable_prefix) + '</b> goes to the end of the clause (ich ' + T((g.present && g.present.ich) || '') + ').</p>';
      if (g.governs_case) h += '<p class="note">Takes the <b>' + CASE_LABEL[g.governs_case] + '</b>.</p>';
      if (full && g.present) {
        var P = [['ich', 'wir'], ['du', 'ihr'], ['er', 'sie']];
        h += '<table class="cases"><thead><tr><th colspan="2" scope="colgroup">Present tense</th></tr></thead><tbody>' +
          P.map(function (r) { return '<tr><td lang="de"><span class="muted">' + r[0] + '</span> ' + T(g.present[r[0]] || '') + '</td><td lang="de"><span class="muted">' + r[1] + '</span> ' + T(g.present[r[1]] || '') + '</td></tr>'; }).join('') + '</tbody></table>';
      }
    } else if (c.pos === 'adjective') {
      h += '<p>Comparative: <b>' + T(g.comparative || '–') + '</b> · Superlative: <b>' + T(g.superlative || '–') + '</b></p>';
    } else if (c.pos === 'preposition') {
      h += '<p>Takes the <b>' + (CASE_LABEL[g.case] || g.case || '') + '</b>.</p>';
    }
    return h;
  }

  var BRIDGE_LABEL = { cognate: 'same origin', shared_root: 'shared root', literal: 'literally', false_friend: 'false friend' };

  V.wordCard = function (c, o) {
    o = o || {};
    var g = c.grammar || {}, s = (c.senses || [])[0] || {}, kid = o.mode === 'kid', h = '';
    var more = '';                                   // details folded away for children

    /* header */
    var chips = chip(E(WW.POS_LABEL[c.pos] || c.pos), 'pos') + chip(E(c.cefr || ''), '');
    (c.themes || []).forEach(function (t) { chips += chip(E(t), 'theme'); });
    h += '<header class="wc-head"><div class="chips">' + chips + '</div>' +
      '<h1 class="wc-word" lang="de">' + V.wordHTML(c) + '</h1>' +
      '<p class="wc-sub">' + T((c.syllables || []).join(' · ')) + '  ·  ' + E(c.ipa || '') + '</p>' +
      '<div class="row gap"><button type="button" class="btn small" data-action="speak" data-lang="' + c.lang + '" data-text="' + E(c.lemma) + '">' + ICON.sound + ' Hear it</button>' +
      '<button type="button" class="btn small ghost" data-action="speak" data-lang="' + c.lang + '" data-text="' + E(c.lemma) + '" data-rate="0.6">Slow</button></div></header>';

    /* meaning */
    var dl = V.defLang(c), lk = o.links !== false;
    var L = function (text, lang, withMarks) { return lk ? V.linkify(text, lang, c, withMarks) : (lang === 'de' ? T : E)(text); };
    var nat0 = o.native || 'de', trs = (c.tr || {})[nat0] || null, expl = o.expl || 'both';
    var nl = (c.lang === 'en' && c.wl >= 9) ? 'en' : 'de';                    // language of the word story, tips and notes
    /* original text plus, below it, the translation into the learner's own language (when there is one and it is wanted) */
    var BI = function (origHtml, srcLang, tx) {
      if (!tx || srcLang === nat0 || expl === 'original') return origHtml;
      var t = '<span class="tl" lang="' + nat0 + '">' + (nat0 === 'de' ? T : E)(tx) + '</span>';
      return expl === 'own' ? t : origHtml + t;
    };
    var meaning = '<p class="def" lang="de">' + BI(L(kid ? s.kid_def : s.adult_def, dl), dl, trs && (kid ? trs.kid_def : trs.adult_def)) + '</p>';
    if (!kid && s.kid_def) meaning += '<p class="muted small" lang="de">' + BI(L(s.kid_def, dl), dl, trs && trs.kid_def) + '</p>';
    var nat = o.native || 'de', learner = c.lang !== nat, base = WW.baseLang({ native: nat }, c), trl = o.trl || [], showTr = trl.length > 0 || learner;
    var trLangs = function (tr) {                    // learners see their own language; others see every other language
      return Object.keys(tr || {}).filter(function (l) { return l !== c.lang && tr[l] && (trl.indexOf(l) >= 0 || (learner && l === base)); }).sort(function (x, y) { return (y === base) - (x === base); });
    };
    if (showTr && s.translations) {
      var trChips = trLangs(s.translations).map(function (l) { return LN[l] + ': <b>' + E(s.translations[l]) + '</b>'; });
      if (trChips.length) meaning += '<p class="tr">' + trChips.join(' · ') + '</p>';
    }
    h += sec('Meaning', meaning);
    if (kid && s.adult_def) more += sec('In more detail', '<p lang="de">' + BI(L(s.adult_def, dl), dl, trs && trs.adult_def) + '</p>');

    /* examples */
    h += sec('Examples', '<ul class="examples">' + (s.examples || []).map(function (e) {
      var tr = '';
      if (showTr && e.translations) tr = '<div class="tr">' + trLangs(e.translations).map(function (l) { return E(e.translations[l]); }).join(' · ') + '</div>';
      return '<li>' + speakBtn(WW.plainMarks(e.text), 'Listen to the sentence', 0, c.lang) + '<div><div lang="de">' + L(e.text, c.lang, true) + '</div>' + tr + '</div></li>';
    }).join('') + '</ul>');

    /* word story */
    var et = c.etymology || {}, story = kid ? (et.kid || '') : (et.adult || et.kid || '');
    if (story) {
      var roots = (et.roots || []).filter(function (r) { return r.form; }).map(function (r) {
        return chip('<b>' + T(r.form) + '</b> ' + T(r.lang || '') + (r.meaning ? ' · ' + T(r.meaning) : ''), 'root');
      }).join('');
      var sure = et.confidence === 'low' ? '<p class="note">Not certain: word histories like this can be disputed.</p>' : '';
      var storyTr = trs && (kid ? trs.etym_kid : (et.adult ? trs.etym_adult : trs.etym_kid));
      h += sec('Word story', '<p lang="' + nl + '">' + BI((nl === 'de' ? T : E)(story), nl, storyTr) + '</p>' + (roots ? '<div class="chips">' + roots + '</div>' : '') + sure, 'story');
    }

    /* memory tip */
    var tip = (c.mnemonics || []).filter(function (m) { return m.audience === (kid ? 'kid' : 'adult'); })[0] || (c.mnemonics || [])[0];
    if (tip) h += sec('Memory tip', '<p lang="' + nl + '">' + BI((nl === 'de' ? T : E)(tip.text), nl, trs && trs['mnemonic_' + (tip.audience === 'kid' ? 'kid' : 'adult')]) + '</p>', 'tip');

    /* grammar: always for nouns (article, plural), case tables when "full" */
    var gram = grammarHTML(c, o);
    if (gram) h += sec('Grammar', gram);

    /* related words */
    var rel = '', G = (trs && trs.gloss) || {}, fw = c.lang === 'de' ? T : E;
    var gl = function (w) { return G[w] ? ' <span class="gl">' + (nat0 === 'de' ? T : E)(G[w]) + '</span>' : ''; };
    if ((c.synonyms || []).length) rel += '<p><span class="muted">Similar:</span> ' + c.synonyms.map(function (x, i) { return '<b>' + fw(x.word) + '</b>' + gl(x.word) + (x.note ? ' <span class="muted">(' + BI((nl === 'de' ? T : E)(x.note), nl, trs && trs.synonym_notes && trs.synonym_notes[i]) + ')</span>' : ''); }).join(', ') + '</p>';
    if ((c.antonyms || []).length) rel += '<p><span class="muted">Opposite:</span> ' + c.antonyms.map(function (x) { return '<b>' + fw(x) + '</b>' + gl(x); }).join(', ') + '</p>';
    if ((c.family || []).length) rel += '<p><span class="muted">Word family:</span> ' + c.family.map(function (x) { return fw(x) + gl(x); }).join(', ') + '</p>';
    if ((c.collocations || []).length) rel += '<p><span class="muted">Often used:</span> ' + c.collocations.map(function (x, i) { return fw(x) + (trs && trs.collocations && trs.collocations[i] && expl !== 'original' ? ' <span class="gl">' + (nat0 === 'de' ? T : E)(trs.collocations[i]) + '</span>' : ''); }).join(' · ') + '</p>';
    if (rel) more += sec('Related words', rel);

    /* bridges to other languages */
    if ((c.bridges || []).length) {
      more += sec('Other languages', '<ul class="bridges">' + c.bridges.map(function (b, bi) {
        return '<li><span class="lang">' + E(String(b.lang).toUpperCase()) + '</span> <b>' + E(b.word) + '</b> ' +
          chip(E(BRIDGE_LABEL[b.type] || b.type), b.type === 'false_friend' ? 'warn' : '') + (b.note ? '<div class="muted small" lang="' + nl + '">' + BI((nl === 'de' ? T : E)(b.note), nl, trs && trs.bridge_notes && trs.bridge_notes[bi]) + '</div>' : '') + '</li>';
      }).join('') + '</ul>');
    }
    if ((c.watch_out || []).length) more += sec('Watch out', '<ul class="plain">' + c.watch_out.map(function (w, wi) { return '<li lang="' + nl + '">' + BI((nl === 'de' ? T : E)(w), nl, trs && trs.watch_out && trs.watch_out[wi]) + '</li>'; }).join('') + '</ul>', 'warnbox');

    if (kid && more) h += '<details class="more"><summary>More about this word</summary>' + more + '</details>';
    else h += more;
    return ('<article class="wordcard">' + h + '</article>').replace(/lang="de"/g, 'lang="' + c.lang + '"');
  };

  /* ---------- home ---------- */
  V.home = function (o) {
    var p = o.p, h = '';
    h += '<header class="top"><div><p class="muted small">' + E(o.greeting) + '</p><h1 class="title">' + E(p.name) + '</h1></div>' +
      '<div class="pill streak">' + ICON.flame + ' ' + o.streak + (o.streak === 1 ? ' day' : ' days') + '</div></header>';
    if (o.theme) h += '<p class="banner">This week\'s theme: <b>' + E(o.theme) + '</b>' + (o.levelText ? ' <span class="muted">· ' + E(o.levelText) + '</span>' : '') + '</p>';

    if (o.offerPlacement) h += '<section class="card"><h2>Not sure about the level?</h2><p class="muted">Take a short level test and the app picks the right words for you.</p>' + btn('Find my level', 'start-placement', '', 'ghost') + '</section>';
    var todays = '<div class="slots">' + o.today.map(function (w) {
      return '<div class="slot ' + (w.done ? 'done' : '') + '"><span class="n">' + (w.done ? ICON.check : '?') + '</span><span class="w" lang="de">' + (w.done ? V.wordHTML(w.card) : 'new word') + '</span></div>';
    }).join('') + '</div>';
    var pending = o.today.filter(function (w) { return !w.done; }).length;
    h += '<section class="card"><div class="row between"><h2>Today\'s words</h2><span class="muted small">' + o.today.length + ' words</span></div>' + todays +
      (pending ? btn('Let\'s go!', 'start-learn', '', 'primary big') + '<p class="muted small center">About ' + Math.max(2, pending * 2) + ' minutes</p>'
        : '<p class="center ok">All of today\'s words are done.</p>' + '<div class="row gap wrap">' + btn('Learn 5 more words', 'more-words', ' data-n="5"', 'ghost') + btn('10 more', 'more-words', ' data-n="10"', 'ghost') + '</div>') + '</section>';

    h += '<section class="card"><div class="row between"><h2>Review</h2><span class="muted small">' + (o.due ? o.due + ' due' : 'nothing due') + '</span></div>' +
      (o.due ? btn('Start review (' + Math.min(o.due, o.reviewMax) + ')', 'start-review', '', 'primary') : '<p class="muted">Come back later: the app brings words back just before you would forget them.</p>') + '</section>';

    h += '<div class="grid2"><div class="stat"><b>' + o.learned + '</b><span>words learned</span></div><div class="stat"><b>' + o.mastered + '</b><span>mastered</span></div></div>';
    h += '<p class="center"><a class="link" href="#tests">Take a test</a></p>';
    return h;
  };

  /* ---------- question (shared by learn quiz, review and tests) ---------- */
  V.progressBar = function (i, total) {
    return '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + i + '"><i style="width:' + Math.round(i / Math.max(1, total) * 100) + '%"></i></div>';
  };

  V.question = function (o) {
    var q = o.q, a = o.answered, kid = o.mode === 'kid', h = '';
    h += '<header class="sess-head">' + '<a class="icon-btn" href="#home" data-action="quit" aria-label="Leave">' + ICON.close + '</a>' + V.progressBar(o.idx, o.total) +
      (o.score ? '<span class="pill score" aria-label="Score">' + ICON.check + ' ' + o.score.ok + ' / ' + o.score.done + '</span>' : '') +
      '<span class="muted small">' + (o.idx + 1) + ' / ' + o.total + '</span></header>';
    h += '<section class="q' + (kid ? ' kid' : '') + '">';
    h += '<p class="q-tag">' + E(o.tag || WW.quiz.TYPE_LABEL[q.type] || '') + '</p>';
    h += '<p class="q-label">' + E(q.prompt.label) + '</p>';
    if (q.prompt.word) {
      h += '<h1 class="q-word" lang="de">' + (q.type === 'meaning' ? V.wordHTML(WW.card(q.cardId)) : T(q.prompt.word)) + '</h1>';
    }
    if (q.prompt.text) h += '<p class="q-text" lang="' + (q.type === 'recall' ? 'en' : 'de') + '">' + T(q.prompt.text) + '</p>';
    if (q.prompt.sentence) h += '<p class="q-text" lang="de">' + T(q.prompt.sentence).replace('___', '<span class="blank">' + (a ? E(WW.sp(q.feedback.answer)) : '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;') + '</span>') + '</p>';
    if (q.prompt.speak && !o.noSpeak) h += '<p>' + speakBtn(q.prompt.speak, 'Listen', 0, q.lang) + '</p>';

    if (q.kind === 'choice') {
      h += '<div class="opts" role="group" aria-label="Answers">' + q.options.map(function (op, i) {
        var cls = 'opt ' + (op.cls || '');
        if (a) { if (op.correct) cls += ' ok'; else if (a.givenIndex === i) cls += ' bad'; }
        return '<button type="button" class="' + cls + '" data-action="choose" data-i="' + i + '"' + (a ? ' disabled' : '') + '>' + T(op.label) + '</button>';
      }).join('') + '</div>';
    } else {
      h += '<form data-form="answer" class="inputrow" autocomplete="off"><label class="sr-only" for="ans">Your answer</label>' +
        '<input id="ans" name="answer" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ' + (a ? 'disabled value="' + E(a.given) + '"' : '') + '>' +
        (a ? '' : '<button class="btn primary" type="submit">Check</button>') + '</form>' +
        (q.prompt.hint && !a ? '<p class="muted small">Hint: ' + T(q.prompt.hint) + '</p>' : '');
    }

    if (!a && o.idk) h += '<p class="center"><button type="button" class="link" data-action="idk">I don\'t know this one</button></p>';
    if (a && o.showFeedback) {
      var fb = q.feedback || {}, filled = fb.sentenceFilled;
      h += '<div class="feedback ' + (a.correct ? 'good' : 'bad') + '" role="status"><p class="fb-head">' + (a.correct ? ({ de: 'Richtig! Correct.', fr: 'Correct !', en: 'Correct!' }[q.lang] || 'Correct!') : 'Not quite.') + '</p>' +
        '<p lang="de">' + (filled ? T(filled) : '<b>' + T(fb.answer) + '</b>') + '</p>' +
        (fb.extra ? '<p class="muted small" lang="de">' + T(fb.extra) + '</p>' : '') +
        btn('Continue', 'next', '', 'primary') + '</div>';
    }
    if (!a && o.allowSkip) h += '<p class="center"><button type="button" class="link" data-action="skip">Skip for now</button></p>';
    h += '</section>';
    return h.replace(/lang="de"/g, 'lang="' + (q.lang || 'de') + '"');
  };

  /* ---------- learn flow ---------- */
  V.learnCard = function (o) {
    var h = '<header class="sess-head"><a class="icon-btn" href="#home" data-action="quit" aria-label="Leave">' + ICON.close + '</a>' + V.progressBar(o.i, o.total) +
      '<span class="muted small">' + (o.i + 1) + ' of ' + o.total + '</span></header>';
    if (o.i > 0) h += '<p><button type="button" class="link" data-action="back-card">← Previous word (change my answer)</button></p>';
    h += V.wordCard(o.card, o);
    h += '<div class="bottom-actions">' + btn('I already knew this', 'knew', '', 'ghost') + btn(o.last ? 'Quiz me' : 'Next word', 'next', '', 'primary') + '</div>';
    return h;
  };

  V.summary = function (o) {
    var h = '<section class="summary"><h1 class="title">' + E(o.title) + '</h1>';
    if (o.stars != null) h += '<div class="stars" role="img" aria-label="' + o.stars + ' of 5 stars">' + [1, 2, 3, 4, 5].map(function (i) { return '<span class="star' + (i <= o.stars ? ' on' : '') + '">★</span>'; }).join('') + '</div>';
    h += '<p class="lead">' + E(o.text) + '</p>';
    if (o.list && o.list.length) {
      h += '<section class="card"><h2>' + E(o.listTitle || 'Words') + '</h2><ul class="results">' + o.list.map(function (r) {
        return '<li class="' + (r.correct ? 'ok' : 'bad') + '"><span class="mark" aria-hidden="true">' + (r.correct ? '✓' : '✗') + '</span><span class="sr-only">' + (r.correct ? 'Correct' : 'Wrong') + '</span>' +
          '<span lang="de"><b>' + T(r.word) + '</b>' + (r.detail ? '<small>' + T(r.detail) + '</small>' : '') + '</span></li>';
      }).join('') + '</ul></section>';
    }
    if (o.redoIds && o.redoIds.length) h += '<p class="center"><button type="button" class="link" data-action="redo-known">Oops, I did not know ' + (o.redoIds.length === 1 ? 'this word' : 'these words') + ' (learn ' + (o.redoIds.length === 1 ? 'it' : 'them') + ' now)</button></p>';
    h += '<div class="bottom-actions">' + (o.extra || '') + btn('Back home', 'home', '', 'primary') + '</div></section>';
    return h;
  };

  /* ---------- words list + lookup ---------- */
  V.words = function (o) {
    var h = '<header class="top"><h1 class="title">Words</h1></header>';
    h += '<form data-form="search" class="searchbox" role="search"><label class="sr-only" for="q">Look up a word</label>' +
      '<input id="q" type="search" name="q" value="' + E(o.query) + '" placeholder="Look up any word or form (gehst, Äpfel, apple)" autocomplete="off" autocapitalize="off" spellcheck="false"></form>';
    h += '<div class="filters" role="group" aria-label="Filter">' + ['all', 'new', 'learning', 'familiar', 'strong', 'mastered'].map(function (f) {
      return '<button type="button" class="fchip' + (o.filter === f ? ' on' : '') + '" data-action="filter" data-f="' + f + '" aria-pressed="' + (o.filter === f) + '">' +
        (f === 'all' ? 'All' : STATUS_LABEL[f]) + ' <span class="cnt">' + (o.counts[f] || 0) + '</span></button>';
    }).join('') + '</div>';
    if (!o.rows.length) h += '<p class="muted center">' + (o.query ? 'No word found for "' + E(o.query) + '".' : 'No words here yet.') + '</p>';
    h += '<ul class="wordlist">' + o.rows.map(function (r) {
      var c = r.card, s = (c.senses || [])[0] || {};
      return '<li><button type="button" class="row-btn" data-action="open-word" data-id="' + E(c.id) + '">' + statusChip(r.status) +
        '<span class="wl-main"><b lang="de">' + V.wordHTML(c) + '</b>' + (r.via ? ' <span class="muted small">(form: ' + T(r.via) + ')</span>' : '') +
        '<small lang="de">' + T(s.kid_def || '') + '</small></span><span class="muted small">' + STATUS_LABEL[r.status] + '</span></button></li>';
    }).join('') + '</ul>';
    return h;
  };

  V.wordDetail = function (o) {
    var h = '<header class="sess-head"><a class="icon-btn" href="#words" data-action="back" aria-label="Back">' + ICON.back + '</a><span class="muted small">' + STATUS_LABEL[o.status] +
      (o.next ? ' · next review ' + E(o.next) : '') + '</span></header>';
    h += V.wordCard(o.card, o);
    if (o.status === 'new') h += '<div class="bottom-actions">' + btn('Add to my words', 'introduce', ' data-id="' + E(o.card.id) + '"', 'primary') + '</div>';
    else if (o.known) h += '<div class="bottom-actions">' + btn('I did not know this word', 'unknow', ' data-id="' + E(o.card.id) + '"', 'ghost') + '</div>';
    return h;
  };

  /* ---------- tests ---------- */
  /* result of the level test: a ladder of levels with the share answered right, and a recommendation */
  V.placementResult = function (o) {
    var h = '<section class="summary"><h1 class="title">Your level in ' + E(LN[o.lang] || o.lang) + '</h1>' +
      '<p class="lead">Best fit: <b>' + E(o.est.label) + '</b></p>' +
      '<section class="card stack"><h2>How you did</h2><ul class="ladder">' + o.rows.map(function (r) {
        var pct = r.n ? Math.round(r.ok / r.n * 100) : 0;
        return '<li class="' + (r.wl === o.est.wl ? 'on' : '') + '"><span class="lad-l">' + E(r.label) + '</span><span class="lad-bar"><i style="width:' + pct + '%"></i></span><span class="lad-p">' + (r.n ? r.ok + ' / ' + r.n : '–') + '</span></li>';
      }).join('') + '</ul><p class="muted small">New words come from the level where you get most, but not all, of them right.</p></section>' +
      btn('Start learning at ' + E(o.est.label), 'apply-level', ' data-wl="' + o.est.wl + '"', 'primary big') +
      btn('Keep my current levels', 'home', '', 'ghost') + '</section>';
    return h;
  };
  V.tests = function (o) {
    var h = '<header class="top"><h1 class="title">Tests</h1></header>';
    h += '<section class="card"><h2>Find my level</h2><p class="muted">A short test of about 12 questions that gets harder or easier as you answer. Then the app sets the right level for ' + E(o.langName || 'this language') + '.</p>' + btn('Start the level test', 'start-placement', '', 'ghost') + '</section>';
    if (o.learned < 4) {
      h += '<section class="card"><p>Learn at least 4 words first. Then you can test yourself here.</p></section>';
    } else {
      var sel = function (name, val, label, extra) { return '<label class="radio sm"><input type="radio" name="' + name + '" value="' + val + '"' + (extra || '') + '><span>' + label + '</span></label>'; };
      h += '<form data-form="test" class="card stack"><h2>Create a test</h2>' +
        '<fieldset class="field"><legend>Which words?</legend>' +
        sel('scope', 'week', 'This week\'s words <small>(' + o.counts.week + ')</small>', o.counts.week >= 4 ? ' checked' : ' ' + (o.counts.week ? '' : 'disabled')) +
        sel('scope', 'all', 'All learned words <small>(' + o.counts.all + ')</small>', o.counts.week >= 4 ? '' : ' checked') +
        sel('scope', 'weak', 'Words I miss often <small>(' + o.counts.weak + ')</small>', o.counts.weak ? '' : ' disabled') + '</fieldset>' +
        '<fieldset class="field"><legend>What kind of test?</legend>' +
        sel('kind', 'mixed', 'Mixed questions <small>(meaning, gaps, forms)</small>', ' checked') +
        sel('kind', 'spell', 'Spelling <small>(listen and type)</small>', '') + '</fieldset>' +
        '<fieldset class="field"><legend>How many questions?</legend><div class="row gap wrap">' + [5, 10, 15, 20, 30].map(function (n) { return sel('n', n, String(n), n === 10 ? ' checked' : ''); }).join('') + '</div></fieldset>' +
        '<button class="btn primary big" type="submit">Start test</button></form>';
    }
    if (o.history.length) {
      h += '<section class="card"><h2>Past tests</h2><ul class="results">' + o.history.map(function (t) {
        var pct = Math.round(t.correct / t.total * 100);
        return '<li class="' + (pct >= 80 ? 'ok' : pct >= 60 ? '' : 'bad') + '"><span class="mark">' + pct + '%</span><span><b>' + E(t.label) + '</b><small>' + E(t.date) + ' · ' + t.correct + ' of ' + t.total + '</small></span></li>';
      }).join('') + '</ul></section>';
    }
    return h;
  };

  /* ---------- progress ---------- */
  V.progress = function (o) {
    var h = '<header class="top"><h1 class="title">Progress</h1></header>';
    h += '<div class="grid3"><div class="stat"><b>' + o.learned + '</b><span>words learned</span></div><div class="stat"><b>' + o.mastered + '</b><span>mastered</span></div><div class="stat"><b>' + o.streak + '</b><span>day streak</span></div></div>';
    var total = Math.max(1, o.learned);
    h += '<section class="card"><h2>How strong are your words?</h2><div class="stack-bar" role="img" aria-label="' + ['learning', 'familiar', 'strong', 'mastered'].map(function (s) { return STATUS_LABEL[s] + ' ' + (o.by[s] || 0); }).join(', ') + '">' +
      ['learning', 'familiar', 'strong', 'mastered'].map(function (s) { return '<i class="st-' + s + '" style="flex:' + (o.by[s] || 0) + '"></i>'; }).join('') + '</div>' +
      '<ul class="legend">' + ['learning', 'familiar', 'strong', 'mastered'].map(function (s) { return '<li><span class="dot st-' + s + '"></span>' + STATUS_LABEL[s] + ' · ' + (o.by[s] || 0) + '</li>'; }).join('') + '</ul></section>';
    var max = Math.max.apply(null, o.days.map(function (d) { return d.n; }).concat([1]));
    h += '<section class="card"><h2>Answers per day</h2><div class="chart" role="img" aria-label="Answers in the last 14 days">' + o.days.map(function (d) {
      return '<div class="col"><i style="height:' + Math.round(d.n / max * 100) + '%"></i><span>' + E(d.label) + '</span></div>';
    }).join('') + '</div></section>';
    h += '<p class="muted center small">' + o.accuracy + '</p>';
    return h;
  };

  /* ---------- settings ---------- */
  V.settings = function (o) {
    var p = o.p;
    var radio = function (name, val, label, cur) { return '<label class="radio sm"><input type="radio" name="' + name + '" value="' + val + '"' + (cur === val ? ' checked' : '') + '><span>' + label + '</span></label>'; };
    var h = '<header class="top"><h1 class="title">Settings</h1></header>';
    h += '<form data-form="settings" class="card stack">' +
      '<label class="field"><span>Name</span><input name="name" maxlength="24" value="' + E(p.name) + '"></label>' +
      '<fieldset class="field"><legend>Mode</legend>' + radio('mode', 'kid', 'Child', p.mode) + radio('mode', 'adult', 'Teen or adult', p.mode) + '</fieldset>' +
      '<fieldset class="field"><legend>German spelling</legend>' + radio('spelling', 'ch', 'Swiss (ss)', p.spelling) + radio('spelling', 'de', 'Standard (ß)', p.spelling) + '</fieldset>' +
      V.langFields(o, p) +
      V.perDayField(p.perDay) +
      V.bgField(p.bg) +
      V.explField(p) +
      V.trField(p, o.languages) +
      '<label class="field"><span>Answer choices: <output class="choices-out" aria-live="polite">' + (p.choices || (p.mode === 'kid' ? 3 : 4)) + '</output></span><input type="range" name="choices" min="3" max="6" step="1" value="' + (p.choices || (p.mode === 'kid' ? 3 : 4)) + '" aria-label="Number of answer choices"></label>' +
      '<fieldset class="field"><legend>Sound effects</legend>' + radio('sfx', 'on', 'On', p.sfx === false ? 'off' : 'on') + radio('sfx', 'off', 'Off', p.sfx === false ? 'off' : 'on') + '</fieldset>' +
      '<fieldset class="field"><legend>Grammar details (case tables, verb tables)</legend>' + radio('grammar', 'simple', 'Simple', p.grammar) + radio('grammar', 'full', 'Full', p.grammar) + '</fieldset>' +
      '<button class="btn primary" type="submit" disabled>Save</button><p class="save-state muted small center" role="status" aria-live="polite">All changes saved</p></form>';
    h += '<section class="card stack"><h2>Profiles</h2><ul class="plain">' + o.profiles.map(function (x) {
      return '<li class="row between"><span>' + E(x.name) + (x.id === p.id ? ' <span class="muted small">(current)</span>' : '') + '</span>' + (x.id === p.id ? '' : btn('Switch', 'switch-profile', ' data-id="' + E(x.id) + '"', 'small ghost')) + '</li>';
    }).join('') + '</ul>' + btn('Add a profile', 'add-profile', '', 'ghost') + '</section>';
    var sy = o.sync || {}, acct;
    if (!sy.configured) acct = '<p class="muted small">Not set up yet: progress stays on this device. See <code>docs/firebase-setup.md</code> in the repository to turn on Google sign-in and sync between devices.</p>';
    else if (!sy.signedIn) acct = '<p class="muted small">Sign in so progress is saved online and follows each child from phone to tablet. We do not store your email address.</p>' + btn('Sign in with Google', 'sync-signin', sy.ready ? '' : ' disabled', 'primary');
    else acct = '<p>Signed in with Google. Progress syncs automatically.</p><p class="muted small">' + (sy.busy ? 'Syncing…' : sy.last ? 'Last synced ' + E(new Date(sy.last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) : 'Not synced yet') + '</p>' +
      '<div class="row gap wrap">' + btn('Sync now', 'sync-now', sy.busy ? ' disabled' : '', 'ghost') + btn('Sign out', 'sync-signout', '', 'ghost') + '</div>';
    if (sy.error) acct += '<p class="note" role="alert">' + E(sy.error) + '</p>';
    h += '<section class="card stack"><h2>Account and sync</h2>' + acct + '</section>';
    h += '<section class="card stack"><h2>Backup</h2><p class="muted small">Progress is saved on this device only. Download a backup to move it to another device. Google sign-in and online sync are coming next.</p>' +
      btn('Download backup', 'export', '', 'ghost') + '<label class="btn ghost filebtn">Restore backup<input type="file" accept="application/json,.json" data-action="import" hidden></label></section>';
    h += '<section class="card stack"><h2>Sound</h2>' + (p.langs || ['de']).map(function (l) { var t = { de: 'Guten Tag! Das ist ein Test.', fr: 'Bonjour ! Ceci est un test.', en: 'Hello! This is a test.', la: 'Salve, discipule! Hoc est experimentum.' }[l]; return btn(ICON.sound + ' Test the ' + LN[l] + ' voice', 'speak', ' data-lang="' + l + '" data-text="' + t + '"', 'ghost'); }).join('') +
      '<p class="muted small" id="voice-info">' + E(o.voiceInfo || '') + '</p></section>';
    h += '<section class="card stack"><h2>Danger zone</h2>' + btn('Delete this profile', 'delete-profile', '', 'ghost danger') + '</section>';
    h += '<section class="card stack"><h2>About this version</h2><p>' + E(o.versionText || 'Version unknown') + '</p>' +
      '<p class="muted small">If something you changed is not showing, update the app: it clears the saved copy of the files on this device (your progress is kept) and reloads.</p>' +
      btn('Update the app now', 'refresh-app', '', 'ghost') + '</section>';
    h += '<p class="muted small center">WordWise prototype · ' + E(o.cardCount) + ' words, written with AI and checked by scripts</p>';
    return h;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = V;
})(typeof window !== 'undefined' ? window : globalThis);
