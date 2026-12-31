'use strict';

// Runs deploy.sh with stand-ins for every command that reaches outside.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const META = fs.readFileSync(path.join(ROOT, 'dist', 'barcode-translator.meta.js'), 'utf8');

function deploy(t, { args = [], published = '0.0.1', dirty = '', curlFails = false } = {}) {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-test-'));
  t.after(() => fs.rmSync(bin, { recursive: true }));
  const log = path.join(bin, 'uploads');
  fs.writeFileSync(log, '');
  fs.writeFileSync(path.join(bin, 'published'), META.replace(/(@version\s+)\S+/, `$1${published}`));
  const stub = (name, body) =>
    fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  stub('npm', 'exit 0');
  stub('git', `printf '%s' '${dirty}'`);
  stub('curl', curlFails ? 'exit 22' : `cat '${bin}/published'`);
  stub('gcloud', `echo "$@" >> '${log}'`);

  const run = spawnSync(path.join(ROOT, 'deploy.sh'), args, {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
  return { ...run, uploads: fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) };
}

test('uploads the script, then the meta file', (t) => {
  const run = deploy(t);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.uploads.length, 2);
  assert.match(run.uploads[0], /^storage cp dist\/barcode-translator\.user\.js gs:\/\/[^/]+\/barcode-translator\.user\.js$/);
  assert.match(run.uploads[1], /^storage cp dist\/barcode-translator\.meta\.js gs:\/\/[^/]+\/barcode-translator\.meta\.js$/);
});

test('--dry-run uploads nothing', (t) => {
  const run = deploy(t, { args: ['--dry-run'] });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /would upload/);
  assert.deepEqual(run.uploads, []);
});

test('refuses to deploy when something is off', (t) => {
  const current = META.match(/@version\s+(\S+)/)[1];
  for (const [opts, message] of [
    [{ dirty: ' M build.js' }, /uncommitted/],
    [{ published: current }, /not higher/],
    [{ published: '999.0' }, /not higher/],
    [{ curlFails: true }, /can't fetch/],
    [{ args: ['--dry'] }, /usage/],
  ]) {
    const run = deploy(t, opts);
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, message);
    assert.deepEqual(run.uploads, []);
  }
});
