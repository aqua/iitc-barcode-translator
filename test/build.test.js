'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('../build');

const header = (version) =>
  `// ==UserScript==\n// @name  Example\n// @version        ${version}\n// ==/UserScript==\n`;

test('stamps the header version and extracts the header', () => {
  const out = build(header('1.2.3') + "v = '@@VERSION@@';\n");
  assert.equal(out.version, '1.2.3');
  assert.equal(out.script, header('1.2.3') + "v = '1.2.3';\n");
  assert.equal(out.meta, header('1.2.3'));
});

test('rejects bad input', () => {
  assert.throws(() => build('code();\n'), /no userscript header/);
  assert.throws(() => build(header('1.2-beta')), /bad @version/);
  assert.throws(() => build(header('1.2') + '@@PLUGINSTART@@\n'), /unexpanded macro/);
});
