#!/usr/bin/env node
// Builds plugins/*.user.js into dist/. For each plugin:
//   - replaces @@VERSION@@ with the @version from the userscript header, so
//     the header is the only place a version is written
//   - writes dist/<name>.user.js, and dist/<name>.meta.js holding only the
//     header, which userscript managers fetch to check for updates
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, 'plugins');
const DIST = path.join(__dirname, 'dist');
const HEADER = /^\/\/ ==UserScript==\n[\s\S]*?^\/\/ ==\/UserScript==\n/m;

function headerValue(header, key) {
  const m = header.match(new RegExp(`^// @${key}[ \\t]+(\\S.*?)[ \\t]*$`, 'm'));
  if (!m) throw new Error(`userscript header has no @${key}`);
  return m[1];
}

function build(source) {
  const m = source.match(HEADER);
  if (!m) throw new Error('no userscript header found');
  const version = headerValue(m[0], 'version');
  if (!/^\d+(\.\d+)*$/.test(version)) throw new Error(`bad @version: ${version}`);

  const script = source.replaceAll('@@VERSION@@', version);
  const leftover = script.match(/@@\w+/);
  if (leftover) throw new Error(`unexpanded macro: ${leftover[0]}`);
  return { script, meta: m[0], version };
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST);
  for (const file of fs.readdirSync(SRC).filter((f) => f.endsWith('.user.js'))) {
    const { script, meta, version } = build(fs.readFileSync(path.join(SRC, file), 'utf8'));
    fs.writeFileSync(path.join(DIST, file), script);
    fs.writeFileSync(path.join(DIST, file.replace(/\.user\.js$/, '.meta.js')), meta);
    console.log(`built dist/${file} ${version}`);
  }
}

if (require.main === module) main();

module.exports = { build, headerValue };
