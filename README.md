# IITC barcode translator

An [IITC](https://iitc.app/) plugin that translates "barcode" agent names, the
ones made only of `I`, `l` and `1`, into names you can remember and tell apart.
Translated names appear in portal details, in mod tooltips, in comm and on
player tracker markers. The barcode itself is shown when you hover over one.

Clicking a translated name in comm or in portal details mentions the agent by
their real (barcode) name.

## Install

You need IITC and a userscript manager such as Tampermonkey. Open the
`@downloadURL` listed at the top of
[the plugin source](plugins/barcode-translator.user.js), or build the plugin
and install `dist/barcode-translator.user.js`.

## What it sends

The plugin sends barcode names it sees on portals you open, and in system
messages in all comm, to a lookup service that returns the translations.
Other agent names are not sent.  Locations, portal details, comm message
contents etc. are not sent, though the barcode agent name would loosely
imply (in combination with another data source of player locations, e.g.)
the regions whose portals you viewed. The translation sevice does not
log the barcodes it translates.

## Develop

You need Node.js 24.15 or later (22.22.2 or later also works). The plugin has no runtime dependencies; the
npm packages are only for tests.

    npm ci
    npm run build    # writes dist/
    npm run check    # build, syntax check and tests

The IITC source tree isn't needed.

## Release

1. Raise `@version` in `plugins/barcode-translator.user.js` and commit.
2. Try it out: `./deploy.sh --dry-run`
3. Upload it: `./deploy.sh`

Deploying needs a `gcloud` login that can write to the bucket in the plugin's
update URLs. The script stops if there are uncommitted changes, if a test
fails, or if the version isn't higher than the published one.

## Origin and license

This plugin was developed in a
[fork](https://github.com/aqua/ingress-intel-total-conversion) of
[ingress-intel-total-conversion](https://github.com/iitc-project/ingress-intel-total-conversion),
which has its history up to 2019. ISC licensed; see [LICENSE](LICENSE).

### LLM Usage

The base plugin for the translator was entirely human-authored.  An LLM was
later used to address minor bugs and add unit tests.  The state of copyright
for LLM-involved works is, as of late 2026, uncertain.  The author asserts
that the plugin itself (plugins/barcode-translator.user.js) is likely eligible
for copyright (and hence the ISC license) as a predominantly human-written
work, but the test/deploy scripts may or may not be depending on legal
developments.

