# Notes for coding agents

This repo holds one IITC plugin. Read README.md for how to build and test it.

- `plugins/barcode-translator.user.js` is the source. `dist/` is generated.
- Everything inside `wrapper()` is converted to text and run in the page, so it
  can't use anything outside the function. IITC, jQuery and Leaflet may not
  exist yet at the top level; use them from `setup` onward.
- Leave the `// wrapper end` comment and the code after it alone. IITC Mobile
  depends on that format.
- Don't change `@id`, `@name` or `@namespace`: userscript managers would treat
  the result as a different plugin. Don't change the update URLs unless asked.
- Agent names and portal titles come from other players. Insert them with
  `.text()` or `.attr()`, never as HTML.
- Don't add names to what is sent to the lookup service without asking. Names
  seen only in faction comm are deliberately not sent.
- Tests run the built file in jsdom (`test/_page.js`) and must stay offline.
  Never test against the live Intel site, and never run `deploy.sh`; the
  maintainer does both.
- Greasemonkey et al may require a version change to update the plugin; you
  should generally update @version in the header in a monotonically-increasing
  form anytime a releaseable change is prepared.
