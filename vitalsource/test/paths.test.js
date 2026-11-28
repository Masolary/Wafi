/**
 * Offline tests for URL → filesystem path mapping.
 */

import { expect, test } from "bun:test";
import { urlToRelativePath, urlToFsPath } from "../src/paths.js";

test("maps host and path", () => {
  expect(urlToRelativePath("https://example.com/foo/bar.html")).toBe("example.com/foo/bar.html");
});

test("directory URLs get index.html", () => {
  expect(urlToRelativePath("https://example.com/foo/")).toBe("example.com/foo/index.html");
  expect(urlToRelativePath("https://example.com")).toBe("example.com/index.html");
  expect(urlToRelativePath("https://example.com/")).toBe("example.com/index.html");
});

test("query string is ignored in the path", () => {
  expect(urlToRelativePath("https://example.com/a/x.png?v=123")).toBe("example.com/a/x.png");
});

test("standard resolution of ../ points at the host root, not the page dir", () => {
  // The behaviour the tool relies on: `../graphics/img.jpg` on /foo/bar.html resolves up.
  const resolved = new URL("../graphics/img.jpg", "https://example.com/foo/bar.html").toString();
  expect(resolved).toBe("https://example.com/graphics/img.jpg");
  expect(urlToRelativePath(resolved)).toBe("example.com/graphics/img.jpg");
});

test("cross-host assets land under their own host directory", () => {
  expect(urlToRelativePath("https://cdn.example.com/img/x.png")).toBe("cdn.example.com/img/x.png");
});

test("encoded traversal cannot escape the host directory", () => {
  // %2e%2e decodes to '..'; it must be neutralised, not applied.
  const rel = urlToRelativePath("https://example.com/a/%2e%2e/b.txt");
  expect(rel.startsWith("example.com/")).toBe(true);
  expect(rel.includes("/../")).toBe(false);
});

test("urlToFsPath joins under the out root", () => {
  expect(urlToFsPath("out", "https://example.com/foo/bar.html")).toBe(
    "out/example.com/foo/bar.html",
  );
});
