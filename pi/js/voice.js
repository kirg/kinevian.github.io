/* Pi by Heart: listens for spoken digits with the browser's speech recognition.
   Hands new digits to onDigits as they are heard (interim results included, so feedback is quick). */
(function (root) {
  'use strict';
  const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
  const android = /Android/i.test(navigator.userAgent);
  let rec = null, opts = null, wantOn = false, consumed = 0, timer = null;

  function lastWords(text, n) { const w = text.trim().split(/\s+/); return w.slice(-n).join(' '); }

  function make() {
    rec = new SR();
    rec.lang = opts.lang || 'en-US'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 5;
    if (opts.local) { try { rec.processLocally = true; } catch (e) { /* not supported */ } }
    consumed = 0;
    if (opts.onSession) opts.onSession();
    rec.onstart = () => opts.onState && opts.onState('on');
    rec.onresult = (e) => {
      let digits = '', text = '', prev = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i], texts = [];
        for (let a = 0; a < res.length; a++) {
          let t = res[a].transcript;
          // Chrome on Android repeats earlier results at the start of later ones.
          if (android && prev && t.trim().startsWith(prev.trim())) t = t.trim().slice(prev.trim().length);
          texts.push(t);
        }
        // Several guesses: keep the one that fits what should be said here.
        const ds = texts.map((t) => root.PiCore.wordsToDigits(t));
        const k = ds.length > 1 && opts.pick ? opts.pick(ds, digits.length) : 0;
        if (res.isFinal) prev = res[k].transcript;
        text += ' ' + texts[k]; digits += ds[k];
      }
      if (opts.onText) opts.onText(lastWords(text, 8));
      if (digits.length > consumed) { const fresh = digits.slice(consumed); consumed = digits.length; opts.onDigits(fresh); }
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'network' || e.error === 'language-not-supported') wantOn = false;
      opts.onError && opts.onError(e.error);
    };
    rec.onend = () => {
      if (!wantOn) { opts.onState && opts.onState('off'); return; }
      // Recognition stops by itself after a pause or about a minute: start a fresh session.
      timer = setTimeout(() => { if (!wantOn) return; try { make(); rec.start(); } catch (err) { wantOn = false; opts.onState && opts.onState('off'); } }, 120);
    };
  }

  const V = {
    supported: !!SR,
    get on() { return wantOn; },
    start(o) {
      if (!SR) return false;
      V.stop(); opts = o; wantOn = true;
      try { make(); rec.start(); return true; } catch (e) { wantOn = false; return false; }
    },
    stop() {
      wantOn = false; clearTimeout(timer);
      if (rec) { try { rec.onresult = null; rec.abort(); } catch (e) { /* already stopped */ } }
      rec = null;
    },
    /** Whether recognition can run on this device without a network ('available', 'downloadable', ... or null if unknown). */
    async offlineStatus(lang) {
      try {
        if (SR && SR.available) return await SR.available({ langs: [lang], processLocally: true });
        if (SR && SR.availableOnDevice) return await SR.availableOnDevice(lang);
      } catch (e) { /* unknown */ }
      return null;
    },
    async installOffline(lang) {
      try {
        if (SR && SR.install) return await SR.install({ langs: [lang], processLocally: true });
        if (SR && SR.installOnDevice) return await SR.installOnDevice(lang);
      } catch (e) { /* failed */ }
      return false;
    },
  };
  root.PiVoice = V;
})(this);
