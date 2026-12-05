// Splits the 10,000 decimals into phrases with PiCore.segment, for each phrase length and with/without
// breaks at every 50th digit, and writes pi/js/phrases.js.
// Run after changing describe/phraseScore in pi/js/core.js:  node docs/pi/tools/make_phrases.js
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..');
const C = require(path.join(root, 'pi/js/core.js'));
const PI = require(path.join(root, 'pi/js/digits.js'));
const sets = {};
for (const target of [4, 5, 6]) {
  for (const b of [false, true]) {
    const lens = C.segment(PI.slice(1), { target, block: b ? 50 : 0 });
    sets['p' + target + (b ? 'b' : '')] = lens;
    console.log(`p${target}${b ? 'b' : ''}: ${lens.length} phrases`);
  }
}
const out = '/* Phrase lengths for the decimals of pi (written by docs/pi/tools/make_phrases.js from PiCore.segment).\n' +
  '   Keys: p4/p5/p6 = phrases of about 4/5/6 digits; a trailing b = a phrase always ends at #50, #100, #150…\n' +
  '   Each value: the first phrase starts at decimal 1; each character is the length of the next phrase. */\n' +
  `(function (root) { var P = ${JSON.stringify(sets, null, 1)};\n  if (typeof module === 'object' && module.exports) module.exports = P; else root.PI_PHRASES = P; })(this);\n`;
fs.writeFileSync(path.join(root, 'pi/js/phrases.js'), out);
