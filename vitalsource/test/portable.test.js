/**
 * Offline tests for the portability rewrite. `exists` is injected, so no filesystem is
 * touched; paths are built with the same join() the code uses so assertions are platform-safe.
 */

import { expect, test } from "bun:test";
import { join } from "node:path";
import { rewriteDocumentText, fsPathToUrl } from "../src/portable.js";

const OUT = join("/m");
const HOST = "jigsaw.vitalsource.com";
const BASE = join(OUT, HOST, "books/9798214582238/epub/EPUB");
const DOC = join(BASE, "content/page.xhtml");

/** Build an `exists` probe that returns true for the given mirror-relative paths. */
function existsFor(...relPaths) {
  const set = new Set(relPaths.map((p) => join(OUT, p)));
  return (fs) => set.has(fs);
}

const rw = (html, exists) => rewriteDocumentText(html, { fsPath: DOC, outRoot: OUT, exists });

test("reconstructs the document URL from its mirror path", () => {
  expect(fsPathToUrl(DOC, OUT)).toBe(
    "https://jigsaw.vitalsource.com/books/9798214582238/epub/EPUB/content/page.xhtml",
  );
});

test("root-absolute reference to a mirrored file becomes document-relative", () => {
  const exists = existsFor(`${HOST}/books/9798214582238/epub/EPUB/css/x.css`);
  const { text, count } = rw(
    `<link rel="stylesheet" href="/books/9798214582238/epub/EPUB/css/x.css"/>`,
    exists,
  );
  expect(count).toBe(1);
  expect(text).toContain(`href="../css/x.css"`);
});

test("cross-host mirrored asset becomes a relative hop through the host dir", () => {
  const exists = existsFor("cdn.other.com/lib.js");
  const { text, count } = rw(`<script src="https://cdn.other.com/lib.js"></script>`, exists);
  expect(count).toBe(1);
  // up from content/ to the mirror root (../../../../../../), then into the other host.
  expect(text).toContain(`src="../../../../../../cdn.other.com/lib.js"`);
});

test("already-relative reference that resolves to a mirrored file is left unchanged", () => {
  const exists = existsFor(`${HOST}/books/9798214582238/epub/EPUB/graphics/x.png`);
  const { text, count } = rw(`<img src="../graphics/x.png"/>`, exists);
  expect(count).toBe(0);
  expect(text).toContain(`src="../graphics/x.png"`);
});

test("external, un-mirrored reference is left absolute", () => {
  const exists = existsFor(); // nothing mirrored
  const html = `<link href="https://fonts.googleapis.com/css?family=X"/>`;
  const { text, count } = rw(html, exists);
  expect(count).toBe(0);
  expect(text).toBe(html);
});

test("data:, mailto:, and pure fragments are untouched", () => {
  const exists = existsFor();
  const html =
    `<img src="data:image/png;base64,AAAA"/><a href="mailto:x@y.z">m</a><a href="#top">t</a>`;
  const { text, count } = rw(html, exists);
  expect(count).toBe(0);
  expect(text).toBe(html);
});

test("fragment is preserved on a rewritten cross-page link", () => {
  const exists = existsFor(`${HOST}/books/9798214582238/epub/EPUB/content/other.xhtml`);
  const { text } = rw(
    `<a href="/books/9798214582238/epub/EPUB/content/other.xhtml#sec2">x</a>`,
    exists,
  );
  expect(text).toContain(`href="other.xhtml#sec2"`);
});

test("rewrites each mirrored candidate in a srcset, preserving descriptors", () => {
  const exists = existsFor(
    `${HOST}/books/9798214582238/epub/EPUB/graphics/s.png`,
    `${HOST}/books/9798214582238/epub/EPUB/graphics/l.png`,
  );
  const { text, count } = rw(
    `<img srcset="/books/9798214582238/epub/EPUB/graphics/s.png 1x, /books/9798214582238/epub/EPUB/graphics/l.png 2x"/>`,
    exists,
  );
  expect(count).toBe(1);
  expect(text).toContain(`srcset="../graphics/s.png 1x, ../graphics/l.png 2x"`);
});

test("does not match data-href or xlink:href (whitespace-anchored attribute)", () => {
  const exists = existsFor(`${HOST}/books/9798214582238/epub/EPUB/content/other.xhtml`);
  const html = `<a data-href="/books/9798214582238/epub/EPUB/content/other.xhtml">x</a>`;
  const { text, count } = rw(html, exists);
  expect(count).toBe(0);
  expect(text).toBe(html);
});
