/**
 * Fetch and parse a book's spine (its full list of content documents) from Jigsaw's
 * `pages.json` endpoint.
 *
 *   GET {jigsawBase}/books/{isbn}/pages.json
 *
 * This mirrors `getSpine` in the decompiled viewer (../src/book_utils.js → book_methods):
 * the endpoint returns an array with one entry per XHTML content document, in reading
 * order. Each entry carries at least:
 *
 *   - `absoluteURL`  — path under the host, e.g. `/books/<isbn>/epub/EPUB/content/x.xhtml`
 *   - `chapterTitle` — human label for the section
 *   - `path`, `cfi`, `page`, `linear`, …
 *
 * We keep the raw entry and add `url` (the absolute URL to fetch/decrypt/mirror).
 */

const DEFAULT_JIGSAW_BASE = "https://jigsaw.vitalsource.com";

/** Build the pages.json URL for an ISBN. */
export function pagesUrl(isbn, jigsawBase = DEFAULT_JIGSAW_BASE) {
  return `${jigsawBase.replace(/\/$/, "")}/books/${encodeURIComponent(isbn)}/pages.json`;
}

/**
 * @param {string} isbn
 * @param {import("./cookies.js").CookieJar} jar
 * @param {object} [opts]
 * @param {string} [opts.jigsawBase]
 * @returns {Promise<Array<{ url:string, absoluteURL:string, chapterTitle:string } & object>>}
 */
export async function fetchSpine(isbn, jar, { jigsawBase = DEFAULT_JIGSAW_BASE } = {}) {
  const url = pagesUrl(isbn, jigsawBase);
  const host = new URL(url).host;

  const res = await fetch(url, {
    headers: {
      accept: "application/json",
      cookie: jar.headerFor(host),
      "x-vitalsource-brand": "vitalsource",
    },
    redirect: "follow",
  });

  if (!res.ok) {
    throw new Error(`pages.json fetch failed: ${res.status} ${res.statusText}`);
  }

  let data;
  try {
    data = await res.json();
  } catch (e) {
    throw new Error(`pages.json was not valid JSON: ${e.message}`);
  }

  if (!Array.isArray(data)) {
    throw new Error("pages.json did not return an array of content documents");
  }

  const origin = new URL(url).origin;
  return data
    .filter((e) => e && typeof e.absoluteURL === "string" && e.absoluteURL.length > 0)
    .map((e) => ({
      ...e,
      url: new URL(e.absoluteURL, origin).toString(),
      chapterTitle: typeof e.chapterTitle === "string" ? e.chapterTitle : "",
    }));
}
