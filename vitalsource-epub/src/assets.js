/**
 * Find the external assets referenced by an HTML document and resolve them to absolute
 * URLs against the page URL.
 *
 * Covered references:
 *   - <img src>, <img srcset>
 *   - <source src>, <source srcset>   (inside <picture>/<video>/<audio>)
 *   - <script src>
 *   - <link href>                     (only asset rels: stylesheet, icon, preload, …)
 *   - <video src|poster>, <audio src>
 *
 * Not followed: data: URIs, non-http(s) schemes, <iframe>/<object>/<embed> subdocuments,
 * and `url(...)` references inside CSS. Only the top document is decrypted and walked;
 * assets are downloaded as-is. Query strings are dropped when mapping to disk (see paths.js).
 *
 * The HTML is first normalised for XHTML self-closed raw-text tags (see normalizeHtml.js);
 * without that, a `<script src=".../>` swallows every following element as script text.
 */

import { expandSelfClosedRawText } from "./normalizeHtml.js";

/** <link rel> values that point at a real file worth mirroring. */
const ASSET_LINK_RELS = new Set([
  "stylesheet",
  "icon",
  "shortcut icon",
  "apple-touch-icon",
  "apple-touch-icon-precomposed",
  "mask-icon",
  "manifest",
  "preload",
  "prefetch",
]);

/** Extract the URL tokens from a `srcset` attribute (`"a.jpg 1x, b.jpg 2x"` → [a.jpg, b.jpg]). */
function parseSrcset(srcset) {
  return srcset
    .split(",")
    .map((candidate) => candidate.trim().split(/\s+/)[0])
    .filter((u) => u && u.length > 0);
}

/** Resolve `ref` against `pageUrl`; return null unless it is an http(s) URL. */
function resolveAsset(ref, pageUrl) {
  if (!ref) return null;
  const trimmed = ref.trim();
  if (trimmed === "" || trimmed.startsWith("data:") || trimmed.startsWith("#")) return null;
  try {
    const resolved = new URL(trimmed, pageUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

/**
 * @param {string} html    the decoded page HTML
 * @param {string} pageUrl the URL the HTML was fetched from (resolution base)
 * @returns {Promise<string[]>} deduped absolute asset URLs, in first-seen order
 */
export async function extractAssetUrls(html, pageUrl) {
  const found = new Set();

  const add = (ref) => {
    const resolved = resolveAsset(ref, pageUrl);
    if (resolved) found.add(resolved);
  };
  const addSrcset = (srcset) => {
    if (srcset) parseSrcset(srcset).forEach(add);
  };

  const rewriter = new HTMLRewriter()
    .on("img", {
      element(el) {
        add(el.getAttribute("src"));
        addSrcset(el.getAttribute("srcset"));
      },
    })
    .on("source", {
      element(el) {
        add(el.getAttribute("src"));
        addSrcset(el.getAttribute("srcset"));
      },
    })
    .on("script", {
      element(el) {
        add(el.getAttribute("src"));
      },
    })
    .on("link", {
      element(el) {
        const rel = (el.getAttribute("rel") || "").toLowerCase().trim();
        if (ASSET_LINK_RELS.has(rel)) add(el.getAttribute("href"));
      },
    })
    .on("video", {
      element(el) {
        add(el.getAttribute("src"));
        add(el.getAttribute("poster"));
      },
    })
    .on("audio", {
      element(el) {
        add(el.getAttribute("src"));
      },
    });

  await rewriter.transform(new Response(expandSelfClosedRawText(html))).text();

  return [...found];
}
