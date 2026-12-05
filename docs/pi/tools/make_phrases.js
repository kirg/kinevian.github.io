// Splits the 10,000 decimals into phrases with PiCore.segment and writes pi/js/phrases.js.
// Run after changing describe/phraseScore in pi/js/core.js:  node docs/pi/tools/make_phrases.js
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..');
const C = require(path.join(root, 'pi/js/core.js'));
const PI = require(path.join(root, 'pi/js/digits.js'));
const lens = C.segment(PI.slice(1));
const out = '/* Phrase lengths for the decimals of pi (written by docs/pi/tools/make_phrases.js from PiCore.segment).\n' +
  '   The first phrase starts at decimal 1; each character is the length of the next phrase. */\n' +
  `(function (root) { var P = '${lens}';\n  if (typeof module === 'object' && module.exports) module.exports = P; else root.PI_PHRASES = P; })(this);\n`;
fs.writeFileSync(path.join(root, 'pi/js/phrases.js'), out);
console.log(`${lens.length} phrases`);
