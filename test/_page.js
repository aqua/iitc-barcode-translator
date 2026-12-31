'use strict';

// Loads the built plugin into a jsdom page with real jQuery (the version IITC
// bundles) and jQuery Migrate, plus the few IITC functions the plugin calls.
// The lookup backend is faked; nothing here touches the network.

const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const PLUGIN = path.join(__dirname, '..', 'dist', 'barcode-translator.user.js');
const read = (file) => fs.readFileSync(file, 'utf8');

const BODY = `
  <div id="portaldetails">
    <div class="mods"></div>
    <table id="randdetails"></table>
    <table id="resodetails"></table>
  </div>
  <div id="chatall"></div><div id="chatfaction"></div><div id="chatalerts"></div>`;

// names: what the fake backend knows, as { lowercase barcode: given name }
// jquery: the npm package to use, 'jquery' (3.6) or 'jquery-3.7'
function loadPage({ names = {}, iitcLoaded = true, jquery = 'jquery' } = {}) {
  const dom = new JSDOM(`<!DOCTYPE html><html><head></head><body>${BODY}</body></html>`, {
    url: 'https://intel.ingress.com/',
    runScripts: 'dangerously',
    virtualConsole: new VirtualConsole(), // keep page output out of the test log
  });
  const { window } = dom;
  window.eval(read(require.resolve(`${jquery}/dist/jquery.js`)));
  window.eval(read(require.resolve('jquery-migrate/dist/jquery-migrate.js')));
  const $ = window.$;

  const hooks = {};
  window.addHook = (name, fn) => (hooks[name] ??= []).push(fn);
  // As in IITC: stops at the first callback that returns false.
  const runHooks = (name, data) => (hooks[name] ?? []).every((fn) => fn(data) !== false);

  const mentions = [];
  window.chat = { addNickname: (nick) => mentions.push(nick) };

  const lookups = [];
  $.post = (url, { agents }) => {
    lookups.push({ url, agents: [...agents] });
    const resp = {};
    for (const a of agents) if (names[a]) resp[a] = { given_name: names[a] };
    const deferred = $.Deferred();
    window.setTimeout(() => deferred.resolve(resp), 0);
    return deferred.promise();
  };

  window.iitcLoaded = iitcLoaded;
  window.eval(read(PLUGIN));

  return {
    window, $, runHooks, mentions, lookups,
    plugin: window.plugin.barcodeTranslator,
    migrateWarnings: $.migrateWarnings,
    // lets the plugin's short timers and the fake backend finish
    settle: () => new Promise((resolve) => setTimeout(resolve, 50)),
  };
}

function portal({ owner = '', mods = [], resonators = [] }) {
  return { success: true, details: { owner, mods, resonators } };
}

// An "agent did something" line in all comm.
function commLine(agent) {
  return ['guid', 0, { plext: {
    plextType: 'SYSTEM_BROADCAST',
    markup: [
      ['PLAYER', { plain: agent }],
      ['TEXT', { plain: ' captured ' }],
      ['PORTAL', {}],
      ['TEXT', { plain: '' }],
      ['TEXT', { plain: '' }],
    ],
  } }];
}

module.exports = { loadPage, portal, commLine };
