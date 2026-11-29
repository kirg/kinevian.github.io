/* WordWise spaced repetition: a simple SM-2 style scheduler (can be swapped for FSRS later). */
(function (root) {
  'use strict';
  var WW = root.WW = root.WW || {};
  var DAY = 86400000, MIN = 60000;

  function startOfDay(now) { var d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); }

  var srs = {
    STATUSES: ['new', 'learning', 'familiar', 'strong', 'mastered'],

    newState: function (now, dueInDays) {
      return { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: dueInDays ? startOfDay(now) + dueInDays * DAY : now, status: 'learning', last: null };
    },

    statusFor: function (interval) {
      return interval >= 60 ? 'mastered' : interval >= 21 ? 'strong' : interval >= 3 ? 'familiar' : 'learning';
    },

    /* rating: 'again' | 'hard' | 'good' | 'easy'. Returns a new state. */
    rate: function (s, rating, now) {
      var n = Object.assign({}, s);
      n.last = now;
      if (rating === 'again') {
        n.lapses = (n.lapses || 0) + 1;
        n.ease = Math.max(1.3, n.ease - 0.2);
        n.interval = 0; n.reps = 0;
        n.due = now + 10 * MIN;
        n.status = 'learning';
        return n;
      }
      n.reps = (n.reps || 0) + 1;
      if (rating === 'hard') {
        n.ease = Math.max(1.3, n.ease - 0.15);
        n.interval = n.interval < 1 ? 1 : Math.max(n.interval + 1, Math.round(n.interval * 1.2));
      } else if (rating === 'good') {
        n.interval = n.reps === 1 ? 1 : n.reps === 2 ? 3 : Math.round(Math.max(n.interval, 1) * n.ease);
      } else {                                   // easy
        n.ease = n.ease + 0.1;
        n.interval = n.reps === 1 ? 3 : Math.max(4, Math.round(Math.max(n.interval, 1) * n.ease * 1.3));
      }
      n.interval = Math.min(n.interval, 365);
      n.due = startOfDay(now) + n.interval * DAY;   // due at the start of that day
      n.status = srs.statusFor(n.interval);
      return n;
    },

    /* a word the child already knows: start far out */
    knownState: function (now, days) {
      var s = srs.newState(now, 0);
      s.reps = 2; s.interval = days; s.ease = 2.6;
      s.due = startOfDay(now) + days * DAY;
      s.status = srs.statusFor(days);
      s.last = now;
      return s;
    },

    isDue: function (s, now) { return s && s.due <= now; },

    /* human text for the next review */
    dueText: function (s, now) {
      if (!s) return 'new';
      var d = Math.round((startOfDay(s.due) - startOfDay(now)) / DAY);
      if (s.due <= now) return 'due now';
      return d <= 0 ? 'later today' : d === 1 ? 'tomorrow' : 'in ' + d + ' days';
    }
  };

  WW.srs = srs;
  if (typeof module !== 'undefined' && module.exports) module.exports = srs;
})(typeof window !== 'undefined' ? window : globalThis);
