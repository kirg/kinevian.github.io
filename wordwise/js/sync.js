/* WordWise sync, part 2: Google sign-in and syncing profiles with Firestore. Works only when js/firebase-config.js
   holds a Firebase project's web config. Without it the app stays fully local. The sync itself talks to a small
   "backend" object, so it can be tested without a network. */
(function (root) {
  'use strict';
  var WW = root.WW = root.WW || {};
  var M = WW.merge;
  var SDK_VERSION = '10.14.1';

  var sync = WW.sync = {
    state: { configured: false, ready: false, signedIn: false, busy: false, last: null, error: '', name: '' },
    backend: null,
    _timer: null,

    /* ---------- the sync itself (testable) ---------- */
    /* syncWith(backend, store): pull everything, merge with local, write local, push what differs. */
    syncWith: function (backend, store) {
      var db = store.dbRef(), now = Date.now();
      return backend.listProfiles().then(function (remoteList) {
        var remote = {}; remoteList.forEach(function (r) { remote[r.id] = r.data; });
        var ids = {};
        Object.keys(db.profiles).forEach(function (id) { ids[id] = 1; });
        Object.keys(remote).forEach(function (id) { ids[id] = 1; });
        Object.keys(db.tombstones || {}).forEach(function (id) { ids[id] = 1; });
        var chain = Promise.resolve(), stats = { pulled: 0, pushed: 0 };
        Object.keys(ids).forEach(function (id) {
          chain = chain.then(function () { return syncProfile(id); });
        });
        function syncProfile(id) {
          var L = db.profiles[id] || null, R = remote[id] || null;
          var tomb = (db.tombstones || {})[id];
          if (R && R.deleted) { store.removeLocal(id); return Promise.resolve(); }       // deleted elsewhere
          if (tomb) {                                                                    // deleted here: tell the cloud
            if (!R) return Promise.resolve();
            return backend.setProfile(id, { id: id, deleted: true, deletedAt: tomb, updatedAt: now });
          }
          var shardsP = R ? backend.getShards(id) : Promise.resolve({});
          return shardsP.then(function (remoteShards) {
            var Rp = R ? M.join(R, remoteShards) : null;
            var one = L || Rp, merged = L && Rp ? M.mergeProfile(L, Rp) : M.mergeProfile(one, one);   // a lone copy is normalised the same way
            if (!merged) return;
            if (!L || M.canon(merged) !== M.canon(L)) { store.applyLocal(merged); stats.pulled++; }
            var parts = M.split(merged), remoteCore = R ? stripMeta(R) : null, jobs = [];
            if (!remoteCore || M.canon(parts.core) !== M.canon(remoteCore)) {
              var c = JSON.parse(JSON.stringify(parts.core)); c.updatedAt = now; jobs.push(backend.setProfile(id, c)); stats.pushed++;
            }
            Object.keys(parts.shards).forEach(function (n) {
              var have = (remoteShards[n] && remoteShards[n].cards) || {};
              var want = parts.shards[n].cards;
              if (Object.keys(want).length === 0 && Object.keys(have).length === 0) return;
              if (M.canon(want) !== M.canon(have)) { jobs.push(backend.setShard(id, n, { cards: want, updatedAt: now })); stats.pushed++; }
            });
            return Promise.all(jobs);
          });
        }
        return chain.then(function () { return stats; });
      });
    },

    /* ---------- hooks used by the app ---------- */
    schedule: function () {                      // called after local changes: sync a little later
      if (!sync.state.signedIn) return;
      clearTimeout(sync._timer);
      sync._timer = setTimeout(function () { sync.syncNow(); }, 20000);
    },
    syncNow: function () {
      if (!sync.backend || sync.state.busy) return Promise.resolve();
      sync.state.busy = true; sync.state.error = ''; changed();
      return sync.syncWith(sync.backend, WW.store).then(function () {
        sync.state.last = Date.now();
      }).catch(function (e) {
        sync.state.error = (e && e.message) || String(e);
      }).then(function () { sync.state.busy = false; changed(); });
    },

    /* ---------- Firebase (browser only) ---------- */
    init: function () {
      var cfg = root.WW_FIREBASE;
      sync.state.configured = !!(cfg && cfg.apiKey && cfg.projectId);
      if (!sync.state.configured || typeof window === 'undefined' || root.WORDWISE_DATA) { sync.state.ready = true; changed(); return Promise.resolve(); }
      var base = 'https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/';
      return Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]).then(function (m) {
        var app = m[0].initializeApp(cfg), auth = m[1].getAuth(app), fs = m[2], db = fs.getFirestore(app);
        sync._fb = { auth: auth, authMod: m[1], fs: fs, db: db };
        m[1].onAuthStateChanged(auth, function (user) {
          sync.state.signedIn = !!user; sync.state.name = user ? (user.displayName || '') : '';
          sync.backend = user ? firebaseBackend(db, user.uid, fs) : null;
          sync.state.ready = true; changed();
          if (user) sync.syncNow();
        });
      }).catch(function (e) {
        sync.state.error = 'Could not load Firebase: ' + ((e && e.message) || e); sync.state.ready = true; changed();
      });
    },
    signIn: function () {
      var f = sync._fb; if (!f) return Promise.resolve();
      var provider = new f.authMod.GoogleAuthProvider();
      return f.authMod.signInWithPopup(f.auth, provider).catch(function (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return f.authMod.signInWithRedirect(f.auth, provider);
        sync.state.error = (e && e.code === 'auth/popup-closed-by-user') ? '' : ((e && e.message) || String(e)); changed();
      });
    },
    signOut: function () {
      var f = sync._fb; if (!f) return Promise.resolve();
      return f.authMod.signOut(f.auth);
    }
  };

  function stripMeta(doc) { var c = JSON.parse(JSON.stringify(doc)); delete c.updatedAt; delete c.deleted; delete c.deletedAt; return c; }
  function changed() { if (WW.app && WW.app.render) WW.app.render(); }

  function firebaseBackend(db, uid, fs) {
    var clean = function (o) { return JSON.parse(JSON.stringify(o)); };
    return {
      listProfiles: function () {
        return fs.getDocs(fs.collection(db, 'users', uid, 'profiles')).then(function (s) { return s.docs.map(function (d) { return { id: d.id, data: d.data() }; }); });
      },
      getShards: function (pid) {
        return fs.getDocs(fs.collection(db, 'users', uid, 'profiles', pid, 'shards')).then(function (s) { var o = {}; s.docs.forEach(function (d) { o[d.id] = d.data(); }); return o; });
      },
      setProfile: function (pid, data) { return fs.setDoc(fs.doc(db, 'users', uid, 'profiles', pid), clean(data)); },
      setShard: function (pid, n, data) { return fs.setDoc(fs.doc(db, 'users', uid, 'profiles', pid, 'shards', String(n)), clean(data)); }
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = sync;
})(typeof window !== 'undefined' ? window : globalThis);
