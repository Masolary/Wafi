/**
 * Offline tests for the filename-based TOC tree guessing.
 */

import { expect, test } from "bun:test";
import { buildTree, baseName } from "../src/toc.js";

/** Build an entry from a basename (href/title derived so assertions are easy to read). */
const e = (base, title, extra = {}) => ({
  base,
  title: title ?? base,
  href: `${base}.xhtml`,
  ok: true,
  ...extra,
});

/** Find a child by key. */
const child = (node, key) => node.children.find((c) => c.key === key);

test("baseName strips directory and extension", () => {
  expect(baseName("/books/X/epub/EPUB/content/bd_ch_01_sect_02.xhtml")).toBe("bd_ch_01_sect_02");
  expect(baseName("https://h/a/b/cover.xhtml")).toBe("cover");
});

test("nests part → chapter → section → subsection, with closers under the chapter", () => {
  const roots = buildTree([
    e("bd_part_01_opener", "Part 1"),
    e("bd_ch_01_opener", "Chapter 1"),
    e("bd_ch_01_sect_01", "1-1. Intro"),
    e("bd_ch_01_sect_01_02", "1-1b. More"),
    e("bd_ch_01_closer_01", "Key Terms"),
  ]);

  expect(roots).toHaveLength(1);
  const part = roots[0];
  expect(part.key).toBe("part_01");
  expect(part.title).toBe("Part 1");
  expect(part.href).toBe("bd_part_01_opener.xhtml");

  const ch = child(part, "ch_01");
  expect(ch.title).toBe("Chapter 1");
  expect(ch.href).toBe("bd_ch_01_opener.xhtml");

  const sect = child(ch, "ch_01_sect_01");
  expect(sect.title).toBe("1-1. Intro");
  const sub = child(sect, "ch_01_sect_01_02");
  expect(sub.title).toBe("1-1b. More");
  expect(sub.children).toHaveLength(0);

  // Closer is a leaf directly under the chapter, sibling of the section.
  const closer = child(ch, "ch_01_closer_01");
  expect(closer.title).toBe("Key Terms");
  expect(ch.children.map((c) => c.key)).toEqual(["ch_01_sect_01", "ch_01_closer_01"]);
});

test("assigns chapters to the most recent part opener (sequential)", () => {
  const roots = buildTree([
    e("bd_part_01_opener", "Part 1"),
    e("bd_ch_01_opener", "Chapter 1"),
    e("bd_part_02_opener", "Part 2"),
    e("bd_ch_02_opener", "Chapter 2"),
  ]);
  expect(roots.map((r) => r.key)).toEqual(["part_01", "part_02"]);
  expect(child(roots[0], "ch_01")).toBeTruthy();
  expect(child(roots[1], "ch_02")).toBeTruthy();
});

test("groups fm_* and known singletons under Front Matter, bm_* under Back Matter", () => {
  const roots = buildTree([
    e("cover", "Cover Page"),
    e("titlepage", "Title Page"),
    e("fm_sect_01", "General Editors"),
    e("bm_appendix_01", "Appendix A"),
  ]);
  const front = roots.find((r) => r.key === "__front__");
  const back = roots.find((r) => r.key === "__back__");
  expect(front.title).toBe("Front Matter");
  expect(front.href).toBe(null); // synthetic group, not a page
  expect(front.children.map((c) => c.title)).toEqual([
    "Cover Page",
    "Title Page",
    "General Editors",
  ]);
  expect(back.children.map((c) => c.title)).toEqual(["Appendix A"]);
});

test("creates ancestors with default titles when their opener is absent", () => {
  // Subsection with no chapter opener and no section page present.
  const roots = buildTree([e("bd_ch_05_sect_03_02", "5-3b. Orphan")]);
  const ch = roots.find((r) => r.key === "ch_05");
  expect(ch.title).toBe("Chapter 5"); // default
  expect(ch.href).toBe(null);
  const sect = child(ch, "ch_05_sect_03");
  expect(sect.title).toBe("Section 5-3"); // default
  expect(child(sect, "ch_05_sect_03_02").title).toBe("5-3b. Orphan");
});

test("unknown filenames become top-level leaves", () => {
  const roots = buildTree([e("something_weird", "Weird")]);
  expect(roots).toHaveLength(1);
  expect(roots[0].key).toBe("something_weird");
  expect(roots[0].children).toHaveLength(0);
});
