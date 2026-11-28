/**
 * Regression tests for the XHTML self-closed-raw-text fix.
 *
 * Reproduces the real failure: a VitalSource XHTML page where a self-closed
 * `<script src="../js/index.js"/>` precedes an `<img>` in the body. Parsed as HTML without
 * normalisation, the script swallows the rest of the document and the img is never seen.
 */

import { expect, test } from "bun:test";
import { expandSelfClosedRawText } from "../src/normalizeHtml.js";
import { extractAssetUrls } from "../src/assets.js";

const PAGE =
  "https://jigsaw.vitalsource.com/books/9798214582238/epub/EPUB/content/bd_ch_04_sect_02_04.xhtml";

// Shape of the actual document: self-closed script in <head>, img much later in <body>,
// with the next real </script> only after the img.
const XHTML = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head>
    <script class="inline">var a = 1;</script>
    <script src="../js/index.js"/>
  </head>
  <body>
    <img class="figureimage" height="199" src="../graphics/43906_unfig04_05-t3.png" width="595"/>
    <script type="text/javascript" id="vst-html-javascript">var b = 2;</script>
  </body>
</html>`;

test("finds both the self-closed script and the following img", async () => {
  const urls = await extractAssetUrls(XHTML, PAGE);
  expect(urls).toContain(
    "https://jigsaw.vitalsource.com/books/9798214582238/epub/EPUB/js/index.js",
  );
  expect(urls).toContain(
    "https://jigsaw.vitalsource.com/books/9798214582238/epub/EPUB/graphics/43906_unfig04_05-t3.png",
  );
});

test("expands self-closed raw-text tags, leaves normal and void tags alone", () => {
  expect(expandSelfClosedRawText(`<script src="x.js"/>`)).toBe(`<script src="x.js"></script>`);
  expect(expandSelfClosedRawText(`<style/>`)).toBe(`<style></style>`);
  // Inline script (already open+close) is untouched.
  expect(expandSelfClosedRawText(`<script>var a=1;</script>`)).toBe(`<script>var a=1;</script>`);
  // Void element self-close is fine in HTML — leave it.
  expect(expandSelfClosedRawText(`<img src="a.png"/>`)).toBe(`<img src="a.png"/>`);
});

test("tolerates '>' and '/' inside quoted attributes", () => {
  expect(expandSelfClosedRawText(`<script data-x="a/b>c"/>`)).toBe(
    `<script data-x="a/b>c"></script>`,
  );
});
