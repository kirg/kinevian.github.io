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
    TYPE_LABEL: { meaning: 'Meaning', reverse: 'Find the word', cloze: 'Fill the gap', article: 'Article', recall: 'Write the word' },

    /* which question types this card supports */
    typesFor: function (c, opts) {
      opts = opts || {};
      var t = ['meaning'];
      if ((c.distractors && c.distractors.words || []).length >= 2) t.push('reverse');
      if (c.cloze && c.cloze.length) t.push('cloze');
      if (c.pos === 'noun' && c.grammar && /^(der|die|das)$/.test(c.grammar.article || '')) t.push('article');
      if (opts.mode === 'adult' && (firstSense(c).translations || {}).en) t.push('recall');
      return t;
    },

    /* build one question. opts: {mode:'kid'|'adult', rnd, style:'choice'|'input', variant:int} */
    make: function (c, type, opts) {
      opts = opts || {};
      var rnd = opts.rnd || Math.random, kid = opts.mode === 'kid';
      var s = firstSense(c);
      var q = { id: c.id + '|' + type, cardId: c.id, type: type, kind: 'choice', prompt: {}, options: [], answers: [], feedback: {} };

      if (type === 'meaning') {
        var seenM = {}; seenM[WW.norm(s.kid_def)] = 1; seenM[WW.norm(s.adult_def)] = 1;
        var wrongPool = (c.distractors.meanings || []).filter(function (m) { var k = WW.norm(m); if (seenM[k]) return false; seenM[k] = 1; return true; });
        var wrong = pick(wrongPool, kid ? 2 : 3, rnd);
        q.options = WW.shuffle([{ label: s.kid_def, correct: true }].concat(wrong.map(function (w) { return { label: w, correct: false }; })), rnd);
        q.prompt = { label: 'What does this word mean?', word: WW.wordWithArticle(c), speak: c.lemma, pos: c.pos };
        q.feedback = { answer: s.kid_def, extra: s.adult_def };

      } else if (type === 'reverse') {
        var ws = uniqueBy((c.distractors.words || []).filter(function (w) { return WW.norm(w) !== WW.norm(c.lemma); }), WW.norm);
        q.options = WW.shuffle([{ label: c.lemma, correct: true }].concat(pick(ws, kid ? 2 : 3, rnd).map(function (w) { return { label: w, correct: false }; })), rnd);
        q.prompt = { label: 'Which word fits this meaning?', text: s.kid_def };
        q.feedback = { answer: WW.wordWithArticle(c), extra: s.adult_def };

      } else if (type === 'cloze') {
        var zs = c.cloze || [];
        var z = zs[(opts.variant != null ? opts.variant : Math.floor(rnd() * zs.length)) % zs.length];
        var style = opts.style || (kid ? 'choice' : 'input');
        q.prompt = { label: 'Fill the gap', sentence: z.sentence, speak: z.sentence.replace('___', z.answer) };
        q.feedback = { answer: z.answer, sentenceFilled: z.sentence.replace('___', z.answer), extra: null };
        if (style === 'choice') {
          var need = kid ? 2 : 3;
          var others = WW.content.cards.filter(function (o) { return o.id !== c.id && o.cloze && o.cloze.length; });
          var toAnswers = function (list) {
            return uniqueBy(list.map(function (o) { return o.cloze[0].answer; }).filter(function (a) { return WW.norm(a) !== WW.norm(z.answer); }), WW.norm);
          };
          var pool = toAnswers(others.filter(function (o) { return o.pos === c.pos; }));
          if (pool.length < need) pool = pool.concat(pick(toAnswers(others.filter(function (o) { return o.pos !== c.pos; })), need - pool.length + 2, rnd));
          var wrongs = pick(uniqueBy(pool, WW.norm), need, rnd);
          q.options = WW.shuffle([{ label: z.answer, correct: true }].concat(wrongs.map(function (w) { return { label: w, correct: false }; })), rnd);
        } else {
          q.kind = 'input';
          q.answers = [z.answer];
          q.prompt.hint = z.answer.length + ' letters';
        }

      } else if (type === 'article') {
        var art = c.grammar.article;
        q.options = ['der', 'die', 'das'].map(function (a) { return { label: a, correct: a === art, cls: WW.ARTICLE_CLASS[a] }; });
        q.prompt = { label: 'Which article goes with this noun?', word: c.lemma, speak: c.lemma, noun: true };
        q.feedback = { answer: art + ' ' + c.lemma, extra: c.grammar.plural ? 'Plural: die ' + c.grammar.plural : 'No plural' };

      } else if (type === 'recall') {
        var en = (s.translations && s.translations.en) || s.kid_def;
        q.kind = 'input';
        q.answers = [c.lemma, WW.wordWithArticle(c)];
        q.prompt = { label: 'Write the German word', text: en, hint: 'starts with ' + WW.sp(c.lemma.charAt(0)) + ', ' + c.lemma.length + ' letters' };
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
      var g = WW.norm(value);
      if (!g) return { correct: false, given: '' };
      var ok = q.answers.some(function (a) { return WW.norm(a) === g; });
      return { correct: ok, given: String(value).trim() };
    },

    /* a test: n questions spread over the given card ids with a variety of types */
    plan: function (ids, n, opts) {
      opts = opts || {};
      var rnd = opts.rnd || Math.random;
      var cards = ids.map(WW.card).filter(Boolean);
      var chosen = WW.shuffle(cards, rnd).slice(0, n);
      var order = ['meaning', 'cloze', 'article', 'reverse', 'recall'];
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
