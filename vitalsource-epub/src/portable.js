/**
 * Rewrite URL references inside mirrored documents so the whole mirror is relocatable:
 * hostable at any origin and any base path, opened over file://, with no path fiddling.
 *
 * The mirror lays every resource out at `<out>/<host>/<path>`. A reference is rewritten to a
 * path *relative to the document it appears in* — but ONLY when its resolved target actually
 * exists in the mirror. So:
 *
 *   - root-absolute (`/books/…/css/x.css`)      → `../css/x.css`
 *   - cross-host, if mirrored (`https://cdn/…`) → `../../cdn.host/…`
 *   - already-relative (`../graphics/x.png`)    → unchanged (resolves to the same file)
 *   - external & NOT mirrored (a live CDN/font) → left absolute, so it still works online
 *   - `data:` / `mailto:` / pure `#fragment`    → left untouched
 *
 * Only URL-bearing attributes are touched (`src`, `href`, `poster`, `srcset`), and only their
 * values — the surrounding markup is preserved byte-for-byte, so XHTML stays well-formed
 * (we do not re-serialise through an HTML parser). Fragments are preserved on the rewritten
 * reference; query strings are dropped, matching how the mirror names files (see paths.js).
 */

import { existsSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

import { urlToRelativePath } from "./paths.js";

// A whitespace-anchored attribute so we never match a suffix like `data-href` or `xlink:href`.
const URL_ATTR = /(\s)(src|href|poster|srcset)(\s*=\s*)(["'])(.*?)\4/gi;

/**
 * Reconstruct the original URL a mirrored file was fetched from, from its path under the
 * mirror root: `<out>/<host>/<seg>/<seg>` → `https://<host>/<seg>/<seg>`. Used as the base
 * for resolving the document's own relative references.
 */
export function fsPathToUrl(fsPath, outRoot) {
  const rel = relative(outRoot, fsPath).split(sep).join("/");
  const slash = rel.indexOf("/");
  const host = slash === -1 ? rel : rel.slice(0, slash);
  const path = slash === -1 ? "" : rel.slice(slash); // includes leading "/"
  return `https://${host}${path}`;
}

/** POSIX-style relative path from `fromDir` to `toPath` (never empty). */
function relPosix(fromDir, toPath) {
  const r = relative(fromDir, toPath).split(sep).join("/");
  return r === "" ? "." : r;
}

/**
 * Compute the portable replacement for one reference, or null to leave it unchanged.
 *
 * @param {string} ref      the raw attribute value (one URL, no descriptor)
 * @param {string} baseUrl  the document's reconstructed URL (resolution base)
 * @param {string} docFs    the document's filesystem path
 * @param {string} outRoot  the mirror root
 * @param {(fs:string)=>boolean} exists
 */
function portableRef(ref, baseUrl, docFs, outRoot, exists) {
  const trimmed = ref.trim();
  if (trimmed === "" || trimmed.startsWith("#") || trimmed.startsWith("data:")) return null;

  let resolved;
  try {
    resolved = new URL(trimmed, baseUrl);
  } catch {
    return null;
  }
  if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;

  const targetFs = join(outRoot, urlToRelativePath(resolved.toString()));
  if (!exists(targetFs)) return null; // not in the mirror — leave the reference as-is

  return relPosix(dirname(docFs), targetFs) + resolved.hash;
}

/** Rewrite a `srcset` value candidate-by-candidate, preserving descriptors. */
function portableSrcset(value, baseUrl, docFs, outRoot, exists) {
  let changed = false;
  const out = value
    .split(",")
    .map((candidate) => {
      const m = candidate.trim().match(/^(\S+)(\s+.*)?$/);
      if (!m) return candidate;
      const rewritten = portableRef(m[1], baseUrl, docFs, outRoot, exists);
      if (rewritten == null) return candidate;
      changed = true;
      return rewritten + (m[2] || "");
    })
    .join(", ");
  return changed ? out : null;
}

/**
 * Rewrite one document's references in place. Returns the number of attribute values changed.
 *
 * @param {object} opts
 * @param {string} opts.fsPath   the document to rewrite
 * @param {string} opts.outRoot  the mirror root
 * @param {(fs:string)=>boolean} [opts.exists]  existence probe (defaults to the filesystem)
 * @returns {number} count of rewritten references
 */
export function rewriteDocumentText(html, { fsPath, outRoot, exists = existsSync }) {
  const baseUrl = fsPathToUrl(fsPath, outRoot);
  let count = 0;

  const next = html.replace(URL_ATTR, (whole, ws, name, eq, quote, value) => {
    const lower = name.toLowerCase();
    const replacement =
      lower === "srcset"
        ? portableSrcset(value, baseUrl, fsPath, outRoot, exists)
        : portableRef(value, baseUrl, fsPath, outRoot, exists);
    if (replacement == null || replacement === value) return whole;
    count++;
    return `${ws}${name}${eq}${quote}${replacement}${quote}`;
  });

  return { text: next, count };
}
