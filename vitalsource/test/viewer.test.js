/**
 * Offline tests for the viewer page builder.
 */

import { expect, test } from "bun:test";
import { buildViewer } from "../src/viewer.js";

const ENTRIES = [
  { title: "Cover Page", href: "jigsaw.vitalsource.com/books/X/epub/EPUB/content/cover.xhtml", page: "i", ok: true },
  { title: "1-2d. Equity & <Considerations>", href: "host/a/b.xhtml", page: "1-7", ok: true },
  { title: "Broken", href: "host/a/dead.xhtml", page: "9", ok: false },
];

test("emits one list item per entry with hrefs and titles", () => {
  const html = buildViewer({ isbn: "9798214582238", entries: ENTRIES });
  expect(html).toContain("<title>9798214582238 — book viewer</title>");
  expect(html).toContain('data-href="jigsaw.vitalsource.com/books/X/epub/EPUB/content/cover.xhtml"');
  expect(html).toContain("Cover Page");
  // 3 sections reported.
  expect(html).toContain("3 sections");
});

test("escapes HTML metacharacters in titles", () => {
  const html = buildViewer({ isbn: "X", entries: ENTRIES });
  expect(html).toContain("Equity &amp; &lt;Considerations&gt;");
  expect(html).not.toContain("<Considerations>");
});

test("marks un-mirrored entries dead and starts on the first live one", () => {
  const html = buildViewer({ isbn: "X", entries: ENTRIES });
  expect(html).toContain('class="item dead"');
  // iframe initial src is the first ok entry.
  expect(html).toContain('id="frame" title="content" src="jigsaw.vitalsource.com/books/X/epub/EPUB/content/cover.xhtml"');
});

test("falls back to filename when a title is empty", () => {
  const html = buildViewer({
    isbn: "X",
    entries: [{ title: "", href: "host/path/to/page.xhtml", ok: true }],
  });
  expect(html).toContain(">page.xhtml<");
});

const ACC_ENTRIES = [
  { title: "Part 1", href: "p1.xhtml", ok: true, base: "bd_part_01_opener" },
  { title: "Chapter 1", href: "c1.xhtml", ok: true, base: "bd_ch_01_opener" },
  { title: "1-1. Intro", href: "s1.xhtml", ok: true, base: "bd_ch_01_sect_01" },
  { title: "1-1b. More", href: "s1b.xhtml", ok: true, base: "bd_ch_01_sect_01_02" },
];

test("accordion mode emits a nested tree and expand/collapse controls", () => {
  const html = buildViewer({ isbn: "X", entries: ACC_ENTRIES, accordion: true });
  expect(html).toContain('id="expandAll"');
  expect(html).toContain('id="collapseAll"');
  expect(html).toContain('class="kids"'); // nested list present
  expect(html).toContain('class="tw"'); // toggle buttons present
  expect(html).toContain("Part 1");
  expect(html).toContain("1-1b. More");
  // No inline iframe src in accordion mode (JS chooses the start).
  expect(html).not.toContain('id="frame" title="content" src=');
});

test("flat mode (default) has no accordion controls and keeps the inline iframe src", () => {
  const html = buildViewer({ isbn: "X", entries: ACC_ENTRIES });
  expect(html).not.toContain('id="expandAll"');
  expect(html).not.toContain('class="kids"');
  expect(html).toContain('id="frame" title="content" src="p1.xhtml"');
});
