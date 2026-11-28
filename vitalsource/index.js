#!/usr/bin/env bun
/**
 * favre-extract — internal tool.
 *
 * Given a book ISBN, reads the book's spine (pages.json), then for every content document
 * runs: fetch → decrypt → base64-decode → mirror the document and its assets to disk
 * (<out>/<host>/<path>). Finally writes a viewer page (<out>/<viewer>) whose left sidebar
 * lists the chapter titles and whose right pane shows the selected document in an iframe.
 *
 * The decryption reproduces `decryptWithKey` from ../src/favre_payload.js and the spine
 * fetch reproduces `getSpine` from ../src/book_utils.js — both are client-side logic the
 * viewer runs itself. Intended for authorised internal use against content you are entitled
 * to access. Each step lives in its own module under `src/`; this file only wires them.
 */

import { parseArgs, USAGE } from "./src/cli.js";
import { loadCookies } from "./src/cookies.js";
import { fetchSpine } from "./src/spine.js";
import { fetchPage } from "./src/fetchPage.js";
import { parsePayload } from "./src/parsePayload.js";
import { decryptToBytes } from "./src/decrypt.js";
import { mirrorPage } from "./src/mirror.js";
import { makeViewableBytes } from "./src/rewrite.js";
import { rewriteDocumentText } from "./src/portable.js";
import { buildViewer } from "./src/viewer.js";
import { baseName } from "./src/toc.js";
import { pool } from "./src/pool.js";
import { urlToFsPath, urlToRelativePath } from "./src/paths.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const logStderr = (msg) => process.stderr.write(`${msg}\n`);

/** Fetch, decrypt, and write one content document (page + optional assets). */
async function processEntry(entry, { jar, out, concurrency, assets, unhide }) {
  const host = new URL(entry.url).host;
  const html = await fetchPage(entry.url, jar.headerFor(host));
  const { iv, ciphertext } = await parsePayload(html);
  const rawBytes = await decryptToBytes(iv, ciphertext);

  // Content documents hide their own body until the viewer frame is present; neutralise
  // that so the mirrored page is visible standalone (see rewrite.js). Opt out with --raw.
  const bytes = unhide ? makeViewableBytes(rawBytes) : rawBytes;

  if (assets) {
    await mirrorPage({
      pageUrl: entry.url,
      htmlBytes: bytes,
      jar,
      outRoot: out,
      concurrency,
      log: () => {}, // per-asset noise is suppressed in book mode; we log per page below
    });
  } else {
    const pagePath = urlToFsPath(out, entry.url);
    await mkdir(dirname(pagePath), { recursive: true });
    await writeFile(pagePath, bytes);
  }
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`${e.message}\n\n${USAGE}\n`);
    process.exit(2);
  }

  if (args.help) {
    process.stdout.write(`${USAGE}\n`);
    return;
  }

  const jar = await loadCookies(args.credentialsPath);

  // 1. Spine: the full ordered list of content documents.
  logStderr(`fetching spine for ${args.isbn}…`);
  let spine = await fetchSpine(args.isbn, jar, { jigsawBase: args.jigsaw });
  if (args.limit != null) spine = spine.slice(0, args.limit);
  logStderr(`spine: ${spine.length} content document(s)`);

  // 2. Process each document (bounded page concurrency; assets are bounded within each).
  let done = 0;
  const results = await pool(spine, args.pageConcurrency, async (entry) => {
    try {
      await processEntry(entry, {
        jar,
        out: args.out,
        concurrency: args.concurrency,
        assets: args.assets,
        unhide: args.unhide,
      });
      logStderr(`[${++done}/${spine.length}] ok   ${entry.chapterTitle || entry.absoluteURL}`);
      return { ...entry, ok: true };
    } catch (e) {
      logStderr(`[${++done}/${spine.length}] FAIL ${entry.absoluteURL} — ${e.message}`);
      return { ...entry, ok: false, error: e.message };
    }
  });

  const okCount = results.filter((r) => r.ok).length;
  logStderr(`mirrored ${okCount}/${results.length} document(s)`);

  // 3. Portability pass: rewrite in-mirror references to document-relative paths, so the
  //    whole tree can be hosted at any origin/base path (or opened over file://). Runs after
  //    everything is on disk, so existence checks see the full mirror. Opt out with --raw.
  if (args.portable) {
    let rewritten = 0;
    await pool(
      results.filter((r) => r.ok),
      args.pageConcurrency,
      async (r) => {
        const fsPath = urlToFsPath(args.out, r.url);
        try {
          const html = await readFile(fsPath, "utf8");
          const { text, count } = rewriteDocumentText(html, { fsPath, outRoot: args.out });
          if (count > 0) await writeFile(fsPath, text);
          rewritten += count;
        } catch (e) {
          logStderr(`rewrite FAIL ${fsPath} — ${e.message}`);
        }
      },
    );
    logStderr(`portability: rewrote ${rewritten} reference(s)`);
  }

  // 4. Viewer page: sidebar of chapter titles, content in an iframe.
  if (args.viewer) {
    const entries = results.map((r) => ({
      title: r.chapterTitle,
      href: urlToRelativePath(r.url),
      page: r.page,
      ok: r.ok,
      base: baseName(r.url),
    }));
    const viewerPath = join(args.out, args.viewerName);
    await mkdir(dirname(viewerPath), { recursive: true });
    await writeFile(
      viewerPath,
      buildViewer({ isbn: args.isbn, entries, accordion: args.accordion }),
    );
    logStderr(`viewer: ${viewerPath}`);
  }

  if (okCount < results.length) process.exitCode = 1;
}

main().catch((e) => {
  process.stderr.write(`error: ${e.message}\n`);
  process.exit(1);
});
