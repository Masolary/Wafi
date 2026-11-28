/**
 * Offline tests for asset extraction and resolution.
 */

import { expect, test } from "bun:test";
import { extractAssetUrls } from "../src/assets.js";

const PAGE = "https://example.com/foo/bar.html";

test("resolves relative img src against the page URL", async () => {
  const html = `<img src="../graphics/img.jpg">`;
  expect(await extractAssetUrls(html, PAGE)).toEqual([
    "https://example.com/graphics/img.jpg",
  ]);
});

test("covers img/script/link(stylesheet)/video/audio/source", async () => {
  const html = `
    <link rel="stylesheet" href="/css/site.css">
    <link rel="canonical" href="/ignored">
    <script src="app.js"></script>
    <img src="a.png">
    <video src="clip.mp4" poster="poster.jpg"></video>
    <audio src="/audio/track.mp3"></audio>
    <picture><source srcset="small.webp 1x, large.webp 2x"></picture>`;

  const urls = await extractAssetUrls(html, PAGE);
  expect(urls).toContain("https://example.com/css/site.css");
  expect(urls).toContain("https://example.com/foo/app.js");
  expect(urls).toContain("https://example.com/foo/a.png");
  expect(urls).toContain("https://example.com/foo/clip.mp4");
  expect(urls).toContain("https://example.com/foo/poster.jpg");
  expect(urls).toContain("https://example.com/audio/track.mp3");
  expect(urls).toContain("https://example.com/foo/small.webp");
  expect(urls).toContain("https://example.com/foo/large.webp");
  // A non-asset link rel is not mirrored.
  expect(urls).not.toContain("https://example.com/ignored");
});

test("skips data:, fragments, and non-http schemes; dedupes", async () => {
  const html = `
    <img src="data:image/png;base64,AAAA">
    <img src="#anchor">
    <script src="mailto:x@y.z"></script>
    <img src="dup.png"><img src="dup.png">`;
  expect(await extractAssetUrls(html, PAGE)).toEqual(["https://example.com/foo/dup.png"]);
});

test("keeps cross-host absolute asset URLs", async () => {
  const html = `<script src="https://cdn.other.com/lib.js"></script>`;
  expect(await extractAssetUrls(html, PAGE)).toEqual(["https://cdn.other.com/lib.js"]);
});
