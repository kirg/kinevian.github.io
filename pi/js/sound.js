/* Pi by Heart: sound effects made on the fly with Web Audio (no files, works offline), vibration and spoken digits. */
(function (root) {
  'use strict';
  let ctx = null;
  function ac() {
    if (!ctx) { const A = root.AudioContext || root.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, at) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  const S = {
    enabled: true, vibrate: true,
    unlock() { ac(); },
    tick() { if (S.enabled) tone(1320, 0.035, 'sine', 0.05); },
    error() {
      if (S.enabled) { tone(150, 0.13, 'square', 0.12); tone(118, 0.18, 'square', 0.12, 0.15); }
      if (S.vibrate && navigator.vibrate) navigator.vibrate([90, 50, 120]);
    },
    good() { if (S.enabled) { tone(784, 0.12, 'sine', 0.12); tone(1047, 0.2, 'sine', 0.12, 0.1); } },
    done() { if (S.enabled) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.13, i * 0.11)); },
    canSpeak: 'speechSynthesis' in root,
    /** Reads digits aloud one by one. */
    say(digits, lang) {
      if (!S.canSpeak) return;
      speechSynthesis.cancel();
      const text = digits.split('').join(', ');
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang || 'en-US'; u.rate = 0.85;
      speechSynthesis.speak(u);
    },
  };
  root.PiSound = S;
})(this);
