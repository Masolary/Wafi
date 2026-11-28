/**
 * Mirror a decoded page and its referenced assets to disk under a mirror root.
 *
 * Writes the page HTML to its `<host>/<path>` location, then downloads each referenced
 * asset (deduped) and writes it to the location its *resolved* URL maps to — so an asset
 * on another host lands under that host's directory, and relative references in the saved
 * HTML resolve to the files actually written.
 *
 * Assets are fetched concurrently with a small worker pool; a failed asset is reported but
 * does not abort the mirror.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { urlToFsPath } from "./paths.js";
import { extractAssetUrls } from "./assets.js";
import { fetchAsset } from "./download.js";
import { pool } from "./pool.js";

/** Write `bytes` to `fsPath`, creating parent directories as needed. */
async function writeFileEnsured(fsPath, bytes) {
  await mkdir(dirname(fsPath), { recursive: true });
  await writeFile(fsPath, bytes);
}

/**
 * @param {object}   opts
 * @param {string}   opts.pageUrl
 * @param {Uint8Array} opts.htmlBytes  the decoded page document
 * @param {import("./cookies.js").CookieJar} opts.jar
 * @param {string}   opts.outRoot
 * @param {number}   [opts.concurrency]
 * @param {(msg: string) => void} [opts.log] progress sink (stderr by default)
 * @returns {Promise<{ pagePath: string, assets: Array<{url:string, path?:string, ok:boolean, error?:string}> }>}
 */
export async function mirrorPage({
  pageUrl,
  htmlBytes,
  jar,
  outRoot,
  concurrency = 6,
  log = () => {},
}) {
  // 1. Write the page itself.
  const pagePath = urlToFsPath(outRoot, pageUrl);
  await writeFileEnsured(pagePath, htmlBytes);
  log(`page  ${pagePath}`);

  // 2. Find assets (decode bytes as UTF-8 for parsing; the document is HTML text).
  const html = new TextDecoder("utf-8").decode(htmlBytes);
  const assetUrls = await extractAssetUrls(html, pageUrl);
  log(`found ${assetUrls.length} asset(s)`);

  // 3. Download and write each.
  const assets = await pool(assetUrls, concurrency, async (url) => {
    const fsPath = urlToFsPath(outRoot, url);
    try {
      const host = new URL(url).host;
      const bytes = await fetchAsset(url, jar.headerFor(host));
      await writeFileEnsured(fsPath, bytes);
      log(`asset ${fsPath}`);
      return { url, path: fsPath, ok: true };
    } catch (e) {
      log(`FAIL  ${url} — ${e.message}`);
      return { url, path: fsPath, ok: false, error: e.message };
    }
  });

  return { pagePath, assets };
}
