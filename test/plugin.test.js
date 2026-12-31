'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPage, portal, commLine } = require('./_page');

const BARCODE = 'IlIl1I';
const LOWER = BARCODE.toLowerCase();
const names = { [LOWER]: 'Marmot' };

test('sets itself up now if IITC has loaded, otherwise leaves it to IITC', () => {
  assert.ok(loadPage().plugin.barcodes);

  const page = loadPage({ iitcLoaded: false });
  assert.equal(page.plugin.barcodes, undefined);
  assert.equal(page.window.bootPlugins.length, 1);
  assert.equal(page.window.bootPlugins[0].info.pluginId, 'barcode-translator');
  page.window.bootPlugins[0]();
  assert.ok(page.plugin.barcodes);
});

test('recognizes barcode names', () => {
  const { plugin } = loadPage();
  for (const name of ['IlIlI', '11l1', 'i']) assert.equal(plugin.isBarcodeName(name), true, name);
  for (const name of ['Bill', '', 'Il Il', 'l2l']) assert.equal(plugin.isBarcodeName(name), false, name);
});

test('looks up each barcode on a portal once and ignores other names', async () => {
  const page = loadPage({ names });
  const data = portal({
    owner: BARCODE,
    mods: [null, { owner: 'Bill' }, { owner: 'lll' }],
    resonators: [{ owner: BARCODE }, null, { owner: 'lll' }],
  });
  page.runHooks('portalDetailLoaded', data);
  await page.settle();
  assert.equal(page.lookups.length, 1);
  assert.match(page.lookups[0].url, /\/barcodemulti$/);
  assert.deepEqual(page.lookups[0].agents.sort(), [LOWER, 'lll'].sort());

  // a known name isn't requested again
  page.runHooks('portalDetailLoaded', portal({ owner: BARCODE }));
  await page.settle();
  assert.equal(page.lookups.length, 1);
});

test('translates owners in the portal details', async () => {
  const page = loadPage({ names });
  const span = (name) => `<tr><td><span class="nickname">${name}</span></td></tr>`;
  page.$('#randdetails').html(span(BARCODE));
  page.$('#resodetails').html(span(BARCODE) + span('Bill') + span('lll'));
  page.runHooks('portalDetailLoaded', portal({ owner: BARCODE }));
  await page.settle();

  const texts = (sel) => Array.from(page.$(sel).get(), (el) => el.textContent);
  assert.deepEqual(texts('#randdetails span'), ['Marmot']);
  assert.deepEqual(texts('#resodetails span'), ['Marmot', 'Bill', 'lll']);
  assert.match(page.$('#randdetails span').attr('title'), new RegExp(LOWER));

  // the sidebar is re-rendered with the original name
  page.$('#randdetails').html(span(BARCODE));
  page.runHooks('portalDetailsUpdated', {});
  assert.deepEqual(texts('#randdetails span'), ['Marmot']);
});

test('translates player tracker marker titles', async () => {
  const page = loadPage({ names });
  page.$('body').append(`<img class="leaflet-marker-icon" title="${BARCODE}, 5m ago">`);
  page.runHooks('publicChatDataAvailable', { result: [commLine(BARCODE)] });
  await page.settle();
  assert.equal(page.$('.leaflet-marker-icon').attr('title'), `Marmot (from barcode ${BARCODE}), 5m ago`);
});

test('clicking a translated name mentions the barcode', async () => {
  const page = loadPage({ names });
  page.runHooks('portalDetailLoaded', portal({ owner: BARCODE }));
  await page.settle();
  assert.equal(page.runHooks('nicknameClicked', { event: {}, nickname: 'Marmot' }), false);
  assert.deepEqual(page.mentions, ['@' + LOWER]);

  assert.equal(page.runHooks('nicknameClicked', { event: {}, nickname: 'Bill' }), true);
  assert.equal(page.mentions.length, 1);
});

// Migrate only reports custom selectors with several arguments on jQuery 3.7+.
for (const jquery of ['jquery', 'jquery-3.7']) test(`causes no jQuery Migrate warnings (${jquery})`, async () => {
  const page = loadPage({ names, jquery });
  page.$('#randdetails').html(`<tr><td><span class="nickname">${BARCODE}</span></td></tr>`);
  page.runHooks('portalDetailLoaded', portal({ owner: BARCODE }));
  page.runHooks('portalDetailsUpdated', {});
  await page.settle();
  assert.deepEqual([...page.migrateWarnings], []);
  assert.equal(page.$.expr.pseudos.isbarcode, undefined);
});

test('translates mod owners in tooltips and keeps the rest of the text', async () => {
  const page = loadPage({ names });
  const title = (owner) => `Rare Shield\nInstalled by: ${owner}\nStats:\n+30 Mitigation`;
  for (const owner of [BARCODE, 'lll', 'Bill']) page.$('<span>').attr('title', title(owner)).appendTo('.mods');
  page.runHooks('portalDetailLoaded', portal({ mods: [{ owner: BARCODE }] }));
  await page.settle();
  page.runHooks('portalDetailsUpdated', {}); // a second pass changes nothing more
  assert.deepEqual(
    Array.from(page.$('.mods span').get(), (el) => el.title),
    [title(`Marmot (barcode ${BARCODE})`), title('lll'), title('Bill')]
  );
});

const nick = (name) => `<mark class="nickname">${name}</mark>`;

test('translates sender names in comm once the lookup returns', async () => {
  const page = loadPage({ names });
  for (const id of ['all', 'faction', 'alerts']) page.$(`#chat${id}`).html(nick(BARCODE) + nick('Bill'));
  page.runHooks('publicChatDataAvailable', { result: [commLine(BARCODE)] });
  await page.settle();
  for (const id of ['all', 'faction', 'alerts']) {
    const marks = page.$(`#chat${id} mark`);
    assert.equal(marks.eq(0).text(), 'Marmot', id);
    assert.equal(marks.eq(0).attr('title'), `from barcode ${BARCODE}`);
    assert.equal(marks.eq(1).text(), 'Bill');
  }
});

test('names seen only in faction comm are not looked up', async () => {
  const page = loadPage({ names });
  page.$('#chatfaction').html(nick(BARCODE));
  page.runHooks('factionChatDataAvailable', { result: [commLine(BARCODE)] });
  await page.settle();
  assert.equal(page.lookups.length, 0);
  assert.equal(page.$('#chatfaction mark').text(), BARCODE);
});

test('ctrl/cmd-click on a translated name reaches the player tracker', async () => {
  for (const key of ['ctrlKey', 'metaKey']) {
    const page = loadPage({ names });
    page.runHooks('portalDetailLoaded', portal({ owner: BARCODE }));
    await page.settle();
    const click = () => page.runHooks('nicknameClicked', { event: { [key]: true }, nickname: 'Marmot' });

    // without the tracker, or if it hasn't seen the agent: a normal mention
    click();
    assert.deepEqual(page.mentions, ['@' + LOWER]);
    let known = false;
    const centered = [];
    page.window.plugin.playerTracker = { findUser: () => known };
    page.window.addHook('nicknameClicked', (info) => {
      centered.push(info.nickname);
      return false;
    });
    click();
    assert.equal(page.mentions.length, 2);
    assert.deepEqual(centered, []);

    known = { events: [] };
    click();
    assert.equal(page.mentions.length, 2);
    assert.deepEqual(centered, [LOWER]);
  }
});
