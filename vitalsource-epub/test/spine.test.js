/**
 * Offline tests for spine (pages.json) fetching and normalisation. `fetch` is stubbed.
 */

import { expect, test, afterEach } from "bun:test";
import { fetchSpine, pagesUrl } from "../src/spine.js";
import { CookieJar } from "../src/cookies.js";

const jar = new CookieJar([{ name: "s", value: "1", domain: ".vitalsource.com" }]);
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("builds the pages.json URL", () => {
  expect(pagesUrl("9798214582238")).toBe(
    "https://jigsaw.vitalsource.com/books/9798214582238/pages.json",
  );
  expect(pagesUrl("X", "https://jigsaw.example.com/")).toBe(
    "https://jigsaw.example.com/books/X/pages.json",
  );
});

test("resolves absoluteURL against the origin and keeps chapterTitle", async () => {
  let seenUrl, seenCookie;
  globalThis.fetch = async (url, init) => {
    seenUrl = url;
    seenCookie = init.headers.cookie;
    return new Response(
      JSON.stringify([
        { absoluteURL: "/books/X/epub/EPUB/content/cover.xhtml", chapterTitle: "Cover Page", page: "i" },
        { absoluteURL: "/books/X/epub/EPUB/content/ch1.xhtml", chapterTitle: "Chapter 1" },
      ]),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const spine = await fetchSpine("X", jar);
  expect(seenUrl).toBe("https://jigsaw.vitalsource.com/books/X/pages.json");
  expect(seenCookie).toBe("s=1");
  expect(spine).toHaveLength(2);
  expect(spine[0].url).toBe(
    "https://jigsaw.vitalsource.com/books/X/epub/EPUB/content/cover.xhtml",
  );
  expect(spine[0].chapterTitle).toBe("Cover Page");
});

test("drops entries with no absoluteURL and defaults a missing title", async () => {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify([
        { chapterTitle: "no url here" },
        { absoluteURL: "/books/X/a.xhtml" },
      ]),
      { status: 200 },
    );
  const spine = await fetchSpine("X", jar);
  expect(spine).toHaveLength(1);
  expect(spine[0].chapterTitle).toBe("");
});

test("throws on non-OK response", async () => {
  globalThis.fetch = async () => new Response("nope", { status: 403 });
  await expect(fetchSpine("X", jar)).rejects.toThrow(/403/);
});

test("throws when the body is not an array", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ error: "x" }), { status: 200 });
  await expect(fetchSpine("X", jar)).rejects.toThrow(/array/);
});
