/* WordWise storage: profiles and progress, saved in the browser (localStorage). Sync can replace this later. */
(function (root) {
  'use strict';
  var WW = root.WW = root.WW || {};
  var KEY = 'wordwise.v1';
  var mem = null;                              // fallback when storage is blocked

  function read() {
    try { var t = root.localStorage.getItem(KEY); if (t) return JSON.parse(t); } catch (e) { /* ignore */ }
    return mem;
  }
  function write(data) {
    mem = data;
    try { root.localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
  }

  var db = read() || { version: 1, activeId: null, profiles: {} };
  mem = db;
  db.tombstones = db.tombstones || {};          // deleted profiles, so a deletion also reaches other devices

  /* older profiles only knew German: give them the language fields */
  function upgrade(p) {
    if (!p.native) p.native = 'de';
    if (!p.trLangs) p.trLangs = p.translations ? [p.native] : [];            // languages to show translations in (the child's own language by default)
    if (!p.bg) p.bg = 'cream';
    if (!p.expl) p.expl = 'both';
    if (p.sfx == null) p.sfx = true;                                         // sound effects
    if (!p.langs || !p.langs.length) p.langs = ['de'];
    if (!p.levelsBy) { p.levelsBy = {}; if (p.levels && p.levels.length) p.levelsBy.de = p.levels.map(Number); }
    /* one learning stream per language: a day's plan is stored under "date|lang" (older profiles had just "date") */
    Object.keys(p.plan || {}).forEach(function (k) {
      if (k.indexOf('|') < 0) { var nk = k + '|' + p.langs[0]; if (!p.plan[nk]) p.plan[nk] = p.plan[k]; delete p.plan[k]; }
    });
    return p;
  }
  Object.keys(db.profiles).forEach(function (k) { upgrade(db.profiles[k]); });

  var store = {
    save: function () { var ok = write(db); if (typeof store.onSave === 'function') store.onSave(); return ok; },
    dbRef: function () { return db; },
    /* used by sync: write a merged profile without triggering another sync */
    applyLocal: function (p) { db.profiles[p.id] = upgrade(p); if (!db.activeId) db.activeId = p.id; write(db); },
    removeLocal: function (id) { delete db.profiles[id]; if (db.activeId === id) db.activeId = Object.keys(db.profiles)[0] || null; write(db); },

    profiles: function () { return Object.keys(db.profiles).map(function (k) { return db.profiles[k]; }); },
    active: function () { return db.activeId ? db.profiles[db.activeId] || null : null; },
    setActive: function (id) { if (db.profiles[id]) { db.activeId = id; store.save(); } },

    createProfile: function (o) {
      var id = 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
      var p = {
        id: id, name: (o.name || 'Learner').trim() || 'Learner', mode: o.mode === 'adult' ? 'adult' : 'kid',
        spelling: o.spelling === 'de' ? 'de' : 'ch', perDay: o.perDay || 3,
        native: o.native || 'de', langs: (o.langs && o.langs.length ? o.langs : ['de']), levelsBy: o.levelsBy || {},
        translations: o.mode === 'adult', trLangs: o.mode === 'adult' ? [o.native || 'de'] : [], sfx: true, choices: null, grammar: o.mode === 'adult' ? 'full' : 'simple',
        createdAt: Date.now(), settingsAt: Date.now(), cards: {}, introduced: {}, plan: {}, days: {}, tests: []
      };
      db.profiles[id] = p; db.activeId = id; store.save();
      return p;
    },
    deleteProfile: function (id) {
      delete db.profiles[id]; db.tombstones[id] = Date.now();
      if (db.activeId === id) db.activeId = Object.keys(db.profiles)[0] || null;
      store.save();
    },

    /* ----- card states: key = wordId|type ----- */
    key: function (id, type) { return id + '|' + type; },
    getCard: function (p, id, type) { return p.cards[id + '|' + type] || null; },
    setCard: function (p, id, type, st) { p.cards[id + '|' + type] = st; },
    hasCard: function (p, id, type) { return !!p.cards[id + '|' + type]; },

    /* the word's status is read from its meaning card */
    status: function (p, id) {
      if (!p.introduced[id]) return 'new';
      var m = p.cards[id + '|meaning'];
      return m ? m.status : 'learning';
    },
    introducedIds: function (p) { return Object.keys(p.introduced); },

    /* due cards, oldest first: [{id, type, due}] */
    dueCards: function (p, now) {
      var out = [];
      Object.keys(p.cards).forEach(function (k) {
        var st = p.cards[k];
        if (st.due <= now) { var i = k.lastIndexOf('|'); out.push({ id: k.slice(0, i), type: k.slice(i + 1), due: st.due }); }
      });
      out.sort(function (a, b) { return a.due - b.due; });
      return out;
    },

    /* ----- daily activity log ----- */
    /* counted twice: under the plain date (streak, totals) and under "date|lang" (progress of that language) */
    logDay: function (p, add, now, lang) {
      var d = WW.todayStr(now);
      [d].concat(lang ? [d + '|' + lang] : []).forEach(function (key) {
        var day = p.days[key] || (p.days[key] = { answered: 0, correct: 0, learned: 0 });
        Object.keys(add).forEach(function (k) { day[k] = (day[k] || 0) + add[k]; });
      });
    },
    streak: function (p, now) {
      var n = 0, t = WW.startOfDay(now);
      var active = function (ts) { var d = p.days[WW.todayStr(ts)]; return d && (d.answered > 0 || d.learned > 0); };   // any language counts
      if (!active(t)) t -= WW.DAY;               // today not done yet: count from yesterday
      while (active(t)) { n++; t -= WW.DAY; }
      return n;
    },

    /* ----- backup ----- */
    exportJSON: function () { return JSON.stringify(db, null, 1); },
    importJSON: function (text) {
      var d = JSON.parse(text);
      if (!d || typeof d !== 'object' || !d.profiles) throw new Error('This is not a WordWise backup.');
      db = d; mem = d; db.tombstones = db.tombstones || {};
      Object.keys(db.profiles).forEach(function (k) { upgrade(db.profiles[k]); });
      store.save();
    },
    resetAll: function () { db = { version: 1, activeId: null, profiles: {}, tombstones: {} }; mem = db; store.save(); }
  };

  WW.store = store;
  if (typeof module !== 'undefined' && module.exports) module.exports = store;
})(typeof window !== 'undefined' ? window : globalThis);
