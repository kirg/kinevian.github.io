/* WordWise questions: builds and checks the question types (meaning, reverse, cloze, article, recall). */
(function (root) {
  'use strict';
  var WW = root.WW = root.WW || {};

  function pick(arr, n, rnd) { return WW.shuffle(arr, rnd).slice(0, n); }
  function uniqueBy(list, keyFn) {
    var seen = {}, out = [];
    list.forEach(function (x) { var k = keyFn(x); if (!seen[k]) { seen[k] = 1; out.push(x); } });
    return out;
  }
  function firstSense(c) { return (c.senses && c.senses[0]) || {}; }

  var quiz = {
    TYPE_LABEL: { meaning: 'Meaning', reverse: 'Find the word', cloze: 'Fill the gap', article: 'Article', recall: 'Write the word', translate: 'Translate', gender: 'Gender', genitive: 'Genitive', spell: 'Spelling' },

    /* which question types this card supports */
    typesFor: function (c, opts) {
      opts = opts || {};
      var native = opts.native || 'de', learner = c.lang !== native, base = WW.baseLang({ native: native }, c);
      var hasTr = !!(firstSense(c).translations || {})[base];
      var t = ['meaning'];
      if (learner && hasTr) t.push('translate');
      if ((c.distractors && c.distractors.words || []).length >= 2) t.push('reverse');
      if (c.cloze && c.cloze.length) t.push('cloze');
      var art = c.grammar && c.grammar.article;
      if (c.pos === 'noun' && ((c.lang === 'de' && /^(der|die|das)$/.test(art || '')) || (c.lang === 'fr' && /^[mf]$/.test(c.grammar.gender || '')))) t.push('article');
      if (c.lang === 'la' && c.pos === 'noun' && c.grammar && /^[mfn]$/.test(c.grammar.gender || '')) t.push('gender');
      if (c.lang === 'la' && c.pos === 'noun' && c.grammar && c.grammar.genitive_sg && /^[1-5]$/.test(String(c.grammar.declension)) && new RegExp({ 1: 'ae', 2: 'i', 3: 'is', 4: 'us', 5: 'ei' }[String(c.grammar.declension)] + '$').test(c.grammar.genitive_sg)) t.push('genitive');
      if ((opts.mode === 'adult' || learner) && hasTr) t.push('recall');
      return t;
    },

    /* build one question. opts: {mode:'kid'|'adult', rnd, style:'choice'|'input', variant:int} */
    make: function (c, type, opts) {
      opts = opts || {};
      var rnd = opts.rnd || Math.random, kid = opts.mode === 'kid';
      var nW = Math.max(2, Math.min(5, (opts.choices || (kid ? 3 : 4)) - 1)),      // wrong answers per question: 2 to 5 (3 to 6 choices)
          NF = WW.normFor(c.lang), s = firstSense(c), native = opts.native || 'de', learner = c.lang !== native, base = WW.baseLang({ native: native }, c);
      var trBase = (s.translations || {})[base] || '';
      var q = { lang: c.lang, id: c.id + '|' + type, cardId: c.id, type: type, kind: 'choice', prompt: {}, options: [], answers: [], feedback: {} };

      if (type === 'meaning') {
        var seenM = {}; seenM[WW.norm(s.kid_def)] = 1; seenM[WW.norm(s.adult_def)] = 1;
        var wrongPool = (c.distractors.meanings || []).filter(function (m) { var k = WW.norm(m); if (seenM[k]) return false; seenM[k] = 1; return true; });
        if (wrongPool.length < nW) {               // more choices than stored wrong answers: borrow definitions of other words of the same kind
          var more = WW.content.cards.filter(function (o) { return o.lang === c.lang && o.pos === c.pos && o.id !== c.id && firstSense(o).kid_def; });
          pick(more, nW * 3, rnd).forEach(function (o) { var k = WW.norm(firstSense(o).kid_def); if (!seenM[k] && wrongPool.length < nW + 2) { seenM[k] = 1; wrongPool.push(firstSense(o).kid_def); } });
        }
        var wrong = pick(wrongPool, nW, rnd);
        q.options = WW.shuffle([{ label: s.kid_def, correct: true }].concat(wrong.map(function (w) { return { label: w, correct: false }; })), rnd);
        q.prompt = { label: 'What does this word mean?', word: WW.wordWithArticle(c), speak: c.lemma, pos: c.pos };
        q.feedback = { answer: s.kid_def, extra: s.adult_def };
        if (learner && trBase) q.feedback.extra = (WW.wordWithArticle(c) + ' = ' + trBase) + (s.adult_def && s.adult_def !== s.kid_def ? ' · ' + s.adult_def : '');

      } else if (type === 'reverse') {
        var ws = uniqueBy((c.distractors.words || []).filter(function (w) { return NF(w) !== NF(c.lemma); }), NF);
        if (ws.length < nW) {
          var seenW = {}; seenW[NF(c.lemma)] = 1; ws.forEach(function (w) { seenW[NF(w)] = 1; });
          pick(WW.content.cards.filter(function (o) { return o.lang === c.lang && o.pos === c.pos && o.id !== c.id; }), nW * 3, rnd).forEach(function (o) { var k = NF(o.lemma); if (!seenW[k] && ws.length < nW + 2) { seenW[k] = 1; ws.push(o.lemma); } });
        }
        q.options = WW.shuffle([{ label: c.lemma, correct: true }].concat(pick(ws, nW, rnd).map(function (w) { return { label: w, correct: false }; })), rnd);
        q.prompt = { label: 'Which word fits this meaning?', text: s.kid_def };
        q.feedback = { answer: WW.wordWithArticle(c), extra: s.adult_def };

      } else if (type === 'cloze') {
        var zs = c.cloze || [];
        var z = zs[(opts.variant != null ? opts.variant : Math.floor(rnd() * zs.length)) % zs.length];
        var style = opts.style || (kid ? 'choice' : 'input');
        q.prompt = { label: 'Fill the gap', sentence: z.sentence, speak: z.sentence.replace('___', z.answer) };
        q.feedback = { answer: z.answer, sentenceFilled: z.sentence.replace('___', z.answer), extra: null };
        if (style === 'choice') {
          var need = nW;
          var others = WW.content.cards.filter(function (o) { return o.lang === c.lang && o.id !== c.id && o.cloze && o.cloze.length; });
          var toAnswers = function (list) {
            return uniqueBy(list.map(function (o) { return o.cloze[0].answer; }).filter(function (a) { return NF(a) !== NF(z.answer); }), NF);
          };
          var pool = toAnswers(others.filter(function (o) { return o.pos === c.pos; }));
          if (pool.length < need) pool = pool.concat(pick(toAnswers(others.filter(function (o) { return o.pos !== c.pos; })), need - pool.length + 2, rnd));
          var wrongs = pick(uniqueBy(pool, NF), need, rnd);
          q.options = WW.shuffle([{ label: z.answer, correct: true }].concat(wrongs.map(function (w) { return { label: w, correct: false }; })), rnd);
        } else {
          q.kind = 'input';
          q.answers = [z.answer];
          q.prompt.hint = z.answer.length + ' letters';
        }

      } else if (type === 'translate') {
        var norm1 = function (x) { return WW.norm(String(x).split(/[;,]/)[0]); };
        var seenT = {}; seenT[norm1(trBase)] = 1;
        var others2 = WW.content.cards.filter(function (o) { return o.lang === c.lang && o.id !== c.id && ((o.senses[0] || {}).translations || {})[base]; });
        var samePos = others2.filter(function (o) { return o.pos === c.pos; });
        var poolT = (samePos.length >= 6 ? samePos : others2).map(function (o) { return o.senses[0].translations[base]; }).filter(function (x) { var k = norm1(x); if (seenT[k]) return false; seenT[k] = 1; return true; });
        q.options = WW.shuffle([{ label: trBase, correct: true }].concat(pick(poolT, nW, rnd).map(function (w) { return { label: w, correct: false }; })), rnd);
        q.prompt = { label: 'What does this word mean in ' + WW.LANG_NAME[base] + '?', word: WW.wordWithArticle(c), speak: c.lemma, pos: c.pos };
        q.feedback = { answer: trBase, extra: s.kid_def };

      } else if (type === 'article') {
        var art = c.grammar.article;
        if (c.lang === 'fr') {
          var fa = c.grammar.gender === 'm' ? 'le' : 'la';
          q.options = ['le', 'la'].map(function (a) { return { label: a, correct: a === fa, cls: WW.ARTICLE_CLASS[a] }; });
          q.prompt = { label: 'Is this noun le or la?', word: c.lemma, speak: c.lemma, noun: true };
          q.feedback = { answer: fa + ' ' + c.lemma + (art === "l'" ? " (written l'" + c.lemma + ')' : ''), extra: c.grammar.plural ? 'Plural: les ' + c.grammar.plural : '' };
        } else {
          q.options = ['der', 'die', 'das'].map(function (a) { return { label: a, correct: a === art, cls: WW.ARTICLE_CLASS[a] }; });
          q.prompt = { label: 'Which article goes with this noun?', word: c.lemma, speak: c.lemma, noun: true };
          q.feedback = { answer: art + ' ' + c.lemma, extra: c.grammar.plural ? 'Plural: die ' + c.grammar.plural : 'No plural' };
        }

      } else if (type === 'gender') {
        var G = { m: 'masculine', f: 'feminine', n: 'neuter' }, gg = c.grammar.gender;
        q.options = ['m', 'f', 'n'].map(function (x) { return { label: G[x], correct: x === gg, cls: WW.ARTICLE_CLASS[{ m: 'der', f: 'die', n: 'das' }[x]] }; });
        q.prompt = { label: 'What is the gender of this noun?', word: c.lemma, speak: c.lemma, noun: true };
        q.feedback = { answer: G[gg] + ' (' + c.lemma + ', ' + c.grammar.genitive_sg + ')', extra: trBase || '' };

      } else if (type === 'genitive') {
        var ENDS = { 1: 'ae', 2: 'i', 3: 'is', 4: 'us', 5: 'ei' }, gen = c.grammar.genitive_sg, de = String(c.grammar.declension);
        var stem = gen.slice(0, gen.length - ENDS[de].length), fakes = [];
        ['ae', 'i', 'is', 'us', 'ei', 'es', 'um', 'a'].forEach(function (e) { var f = stem + e; if (f !== gen && fakes.indexOf(f) < 0) fakes.push(f); });
        q.options = WW.shuffle([{ label: gen, correct: true }].concat(pick(fakes, nW, rnd).map(function (w) { return { label: w, correct: false }; })), rnd);
        q.prompt = { label: 'Which form is the genitive singular?', word: c.lemma, speak: c.lemma, noun: true };
        q.feedback = { answer: gen, extra: 'Declension ' + de + ' · ' + (trBase || '') };

      } else if (type === 'spell') {
        q.kind = 'input';
        q.answers = [c.lemma];
        q.prompt = { label: 'Listen, then type the word', speak: c.lemma, text: trBase || s.kid_def, hint: c.lemma.length + ' letters' };
        q.feedback = { answer: c.lemma, extra: (c.grammar && c.grammar.article && c.pos === 'noun' ? WW.wordWithArticle(c) + ' · ' : '') + (s.kid_def || '') };

      } else if (type === 'recall') {
        var tr = trBase || s.kid_def;
        q.kind = 'input';
        q.answers = [c.lemma, WW.wordWithArticle(c)];
        if (c.lang === 'fr' && c.grammar && c.grammar.article && c.grammar.article !== "l'") q.answers.push(c.grammar.article + ' ' + c.lemma);
        q.prompt = { label: 'Write the ' + WW.LANG_NAME[c.lang] + ' word', text: tr, hint: 'starts with ' + WW.sp(c.lemma.charAt(0)) + ', ' + c.lemma.length + ' letters' };
        q.feedback = { answer: WW.wordWithArticle(c), extra: s.kid_def };
      }
      return q;
    },

    /* value: option index (choice) or typed text (input) */
    check: function (q, value) {
      if (q.kind === 'choice') {
        var o = q.options[Number(value)];
        return { correct: !!(o && o.correct), given: o ? o.label : '' };
      }
      if (q.type === 'spell') {                   // spelling counts: accents and, for German, capital letters must be right
        var sk = function (x) {
          x = String(x == null ? '' : x).trim().replace(/\s+/g, ' ').normalize('NFC');
          if (q.lang === 'de') return WW.spelling === 'ch' ? x.replace(/ß/g, 'ss') : x;
          if (q.lang === 'la') return WW.normLatin(x);
          return x.toLowerCase();
        };
        var sg = sk(value);
        return { correct: !!sg && q.answers.some(function (a) { return sk(a) === sg; }), given: String(value == null ? '' : value).trim() };
      }
      var NF = WW.normFor(q.lang), g = NF(value);
      if (!g) return { correct: false, given: '' };
      var ok = q.answers.some(function (a) { return NF(a) === g; });
      return { correct: ok, given: String(value).trim() };
    },

    /* words that make sense for a spelling test: one word, at least 3 letters */
    spellable: function (c) { return !!c && /^[^\s]{3,}$/.test(c.lemma) && c.pos !== 'phrase'; },

    /* a test: n questions spread over the given card ids with a variety of types */
    plan: function (ids, n, opts) {
      opts = opts || {};
      var rnd = opts.rnd || Math.random;
      var cards = ids.map(WW.card).filter(Boolean);
      var chosen = WW.shuffle(cards, rnd).slice(0, n);
      var order = ['meaning', 'translate', 'cloze', 'article', 'gender', 'genitive', 'reverse', 'recall'];
      var out = [];
      chosen.forEach(function (c, i) {
        var avail = quiz.typesFor(c, opts);
        var type = null;
        for (var k = 0; k < order.length && !type; k++) {
          var cand = order[(i + k) % order.length];
          if (avail.indexOf(cand) >= 0) type = cand;
        }
        out.push(quiz.make(c, type || 'meaning', opts));
      });
      return out;
    }
  };

  WW.quiz = quiz;
  if (typeof module !== 'undefined' && module.exports) module.exports = quiz;
})(typeof window !== 'undefined' ? window : globalThis);
