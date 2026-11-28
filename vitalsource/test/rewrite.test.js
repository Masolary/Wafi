/**
 * Offline tests for the standalone-visibility fix.
 *
 * Content documents hide their own <body> with a randomly-classed
 * `body{visibility:hidden !important;}` rule that is only removed when the viewer global
 * `VST` is present. makeViewable appends a later, equally-!important override so the body
 * shows regardless.
 */

import { expect, test } from "bun:test";
import { makeViewable, makeViewableBytes } from "../src/rewrite.js";

const HIDDEN = `<html><head>
<style class="zfejtpyh" type="text/css">body{visibility:hidden !important;}</style>
</head><body><p>hello</p></body></html>`;

test("appends the override after the hiding rule, before </body>", () => {
  const out = makeViewable(HIDDEN);
  expect(out).toContain('data-favre-extract="unhide"');
  expect(out).toContain("visibility:visible !important;");
  // Override must come AFTER the head hiding rule so it wins by source order.
  expect(out.indexOf("visibility:visible")).toBeGreaterThan(out.indexOf("visibility:hidden"));
  // And before the closing body tag.
  expect(out.indexOf("visibility:visible")).toBeLessThan(out.indexOf("</body>"));
});

test("falls back to </html> when there is no </body>", () => {
  const out = makeViewable(`<html><head></head><p>x</p></html>`);
  expect(out.indexOf("data-favre-extract")).toBeLessThan(out.indexOf("</html>"));
});

test("appends when neither closing tag is present", () => {
  const out = makeViewable(`<div>fragment</div>`);
  expect(out.endsWith("</style>")).toBe(true);
  expect(out.startsWith("<div>fragment</div>")).toBe(true);
});

test("byte round-trip preserves content and adds the override", () => {
  const bytes = new TextEncoder().encode(HIDDEN);
  const out = new TextDecoder("utf-8").decode(makeViewableBytes(bytes));
  expect(out).toContain("<p>hello</p>");
  expect(out).toContain("visibility:visible !important;");
});
