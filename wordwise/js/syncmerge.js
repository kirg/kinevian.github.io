/* WordWise sync, part 1: pure merge logic (no network). Two devices that changed the same profile are merged so that
   nothing is lost and both end up with the same result, whatever the order of syncing. */
(function (root) {
  'use strict';
  var WW = root.WW = root.WW || {};
  var M = WW.merge = {};
  M.NSHARDS = 16;

  /* stable shard (0..15) for a card-state key, so every device splits the same way (FNV-1a hash) */
  M.shardOf = function (key) {
    var h = 2166136261;
    for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h % M.NSHARDS;
  };

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function canon(x) {                               // canonical JSON: sorted keys, so equal data gives equal text
    if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  M.canon = canon;

  var SETTINGS = ['name', 'mode', 'spelling', 'perDay', 'native', 'langs', 'levelsBy', 'translations', 'trLangs', 'sfx', 'choices', 'bg', 'expl', 'grammar'];

  M.settingsAt = function (p) { return p.settingsAt || p.createdAt || 0; };

  /* the newer answer wins; on a tie the one with more repetitions, then a fixed order */
  M.mergeCard = function (a, b) {
    if (!a) return b; if (!b) return a;
    var la = a.last || 0, lb = b.last || 0;
    if (la !== lb) return la > lb ? a : b;
    if ((a.reps || 0) !== (b.reps || 0)) return (a.reps || 0) > (b.reps || 0) ? a : b;
    return canon(a) <= canon(b) ? a : b;
  };

  function mergePlan(a, b) {
    if (!a) return b; if (!b) return a;
    var sa = a.join('|'), sb = b.join('|');
    if (sb.indexOf(sa) === 0) return b;             // one is an extension of the other: keep the longer
    if (sa.indexOf(sb) === 0) return a;
    if (a.length !== b.length) return a.length > b.length ? a : b;
    return sa <= sb ? a : b;
  }
  function testId(t) { return t.id || (t.date + '|' + t.label + '|' + t.total + '|' + t.correct); }

  /* merge two versions of the same profile. Returns a new object. */
  M.mergeProfile = function (L, R) {
    var out = {};
    var sa = M.settingsAt(L), sb = M.settingsAt(R), pick = function (x) { var o = {}; SETTINGS.forEach(function (k) { o[k] = x[k]; }); return canon(o); };
    var sw = sa !== sb ? (sb > sa ? R : L) : (pick(L) <= pick(R) ? L : R);   // settings: last change wins; a tie gives the same answer on every device
    SETTINGS.forEach(function (k) { if (sw[k] !== undefined) out[k] = clone(sw[k]); });
    out.id = L.id; out.createdAt = Math.min(L.createdAt || Infinity, R.createdAt || Infinity);
    if (!isFinite(out.createdAt)) out.createdAt = Date.now();
    out.settingsAt = Math.max(M.settingsAt(L), M.settingsAt(R));

    out.introduced = {};                                    // words started: union, earliest date wins
    [L.introduced || {}, R.introduced || {}].forEach(function (src) {
      Object.keys(src).forEach(function (id) {
        var cur = out.introduced[id];
        if (!cur || src[id].date < cur.date || (src[id].date === cur.date && canon(src[id]) < canon(cur))) out.introduced[id] = clone(src[id]);
      });
    });

    out.cards = {};                                         // card states: the newer one wins per card
    [L.cards || {}, R.cards || {}].forEach(function (src) {
      Object.keys(src).forEach(function (k) { out.cards[k] = clone(M.mergeCard(out.cards[k], src[k])); });
    });

    out.plan = {};
    var dates = Object.keys(L.plan || {}).concat(Object.keys(R.plan || {}));
    dates.forEach(function (d) { out.plan[d] = clone(mergePlan((L.plan || {})[d], (R.plan || {})[d])); });

    out.days = {};                                          // daily counters only ever grow: take the larger
    [L.days || {}, R.days || {}].forEach(function (src) {
      Object.keys(src).forEach(function (d) {
        var o = out.days[d] || (out.days[d] = {});
        Object.keys(src[d]).forEach(function (f) { o[f] = Math.max(o[f] || 0, src[d][f] || 0); });
      });
    });

    var byId = {}, tests = [];
    (L.tests || []).concat(R.tests || []).forEach(function (t) {
      var id = testId(t), c = clone(t); c.id = id;
      if (!byId[id] || canon(c) < canon(byId[id])) byId[id] = c;      // same test on two devices: same winner everywhere
    });
    Object.keys(byId).forEach(function (id) { tests.push(byId[id]); });
    tests.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1); });
    out.tests = tests.slice(0, 30);
    return out;
  };

  /* split a profile into the parts stored as separate documents (keeps every document small) */
  M.split = function (p) {
    var core = { id: p.id, createdAt: p.createdAt, settingsAt: M.settingsAt(p), plan: clone(p.plan || {}), days: clone(p.days || {}), tests: clone(p.tests || []), introduced: clone(p.introduced || {}) };
    SETTINGS.forEach(function (k) { if (p[k] !== undefined) core[k] = clone(p[k]); });
    var shards = {};
    for (var i = 0; i < M.NSHARDS; i++) shards[i] = { cards: {} };
    Object.keys(p.cards || {}).forEach(function (k) { shards[M.shardOf(k)].cards[k] = clone(p.cards[k]); });
    return { core: core, shards: shards };
  };
  M.join = function (core, shards) {
    var p = clone(core); p.cards = {};
    Object.keys(shards || {}).forEach(function (n) { Object.keys((shards[n] && shards[n].cards) || {}).forEach(function (k) { p.cards[k] = clone(shards[n].cards[k]); }); });
    delete p.updatedAt; delete p.deleted;
    return p;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
