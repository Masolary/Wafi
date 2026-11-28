/**
 * Argument parsing for the favre-extract CLI.
 *
 * Usage:
 *   favre-extract <isbn> [credentials-path] [options]
 *
 * Given a book ISBN, the tool reads the book's spine (pages.json), then fetches, decrypts,
 * and mirrors every content document and its assets to disk, and writes a viewer page.
 * The credentials path defaults to `cookies.json`.
 */

const DEFAULT_CREDENTIALS = "cookies.json";
const DEFAULT_OUT = ".";
const DEFAULT_CONCURRENCY = 6;
const DEFAULT_PAGE_CONCURRENCY = 3;
const DEFAULT_JIGSAW = "https://jigsaw.vitalsource.com";
const DEFAULT_VIEWER = "index.html";

export const USAGE = `Usage: favre-extract <isbn> [credentials-path] [options]

Reads the book's spine from {jigsaw}/books/<isbn>/pages.json, then fetches, decrypts, and
mirrors every content document and its assets under <out>/<host>/<path>, and writes a
viewer page (sidebar of chapter titles + content iframe) to <out>/<viewer>.

Options:
  -c, --cookies <path>        Credentials JSON file (default: ${DEFAULT_CREDENTIALS})
  -o, --out <dir>             Mirror root directory (default: current directory)
  -j, --concurrency <n>       Concurrent asset downloads per page (default: ${DEFAULT_CONCURRENCY})
  -p, --page-concurrency <n>  Concurrent pages processed at once (default: ${DEFAULT_PAGE_CONCURRENCY})
      --limit <n>             Process only the first n content documents (for testing)
      --jigsaw <base>         Jigsaw base URL (default: ${DEFAULT_JIGSAW})
      --viewer <file>         Viewer filename written under <out> (default: ${DEFAULT_VIEWER})
      --accordion             Nested, collapsible sidebar (levels guessed from filenames)
      --no-assets             Write only pages; do not download their assets
      --no-viewer             Do not write the viewer page
      --raw                   Faithful mode: keep pages exactly as decrypted — no visibility
                              fix and no link rewriting (pages render blank outside the real
                              viewer, and absolute paths only resolve when served at the root)
  -h, --help                  Show this help`;

function positiveInt(raw, name) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`${name} must be a positive integer, got '${raw}'`);
  }
  return n;
}

/**
 * @param {string[]} argv process.argv.slice(2)
 * @returns {{ help:boolean, isbn?:string, credentialsPath:string, out:string,
 *            concurrency:number, pageConcurrency:number, limit:number|null,
 *            jigsaw:string, viewerName:string, assets:boolean, viewer:boolean,
 *            accordion:boolean, unhide:boolean, portable:boolean }}
 */
export function parseArgs(argv) {
  let isbn;
  let credentialsPath;
  let out;
  let concurrency = DEFAULT_CONCURRENCY;
  let pageConcurrency = DEFAULT_PAGE_CONCURRENCY;
  let limit = null;
  let jigsaw = DEFAULT_JIGSAW;
  let viewerName = DEFAULT_VIEWER;
  let assets = true;
  let viewer = true;
  let accordion = false;
  let unhide = true;
  let portable = true;
  let help = false;
  const positionals = [];

  const takeValue = (inline, name, i) => {
    if (inline != null) return [inline, i];
    const v = argv[i + 1];
    if (v == null) throw new Error(`${name} requires a value`);
    return [v, i + 1];
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const eq = arg.indexOf("=");
    const flag = arg.startsWith("--") && eq !== -1 ? arg.slice(0, eq) : arg;
    const inline = arg.startsWith("--") && eq !== -1 ? arg.slice(eq + 1) : null;

    if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (flag === "-c" || flag === "--cookies") {
      [credentialsPath, i] = takeValue(inline, flag, i);
    } else if (flag === "-o" || flag === "--out") {
      [out, i] = takeValue(inline, flag, i);
    } else if (flag === "-j" || flag === "--concurrency") {
      let raw;
      [raw, i] = takeValue(inline, flag, i);
      concurrency = positiveInt(raw, "--concurrency");
    } else if (flag === "-p" || flag === "--page-concurrency") {
      let raw;
      [raw, i] = takeValue(inline, flag, i);
      pageConcurrency = positiveInt(raw, "--page-concurrency");
    } else if (flag === "--limit") {
      let raw;
      [raw, i] = takeValue(inline, flag, i);
      limit = positiveInt(raw, "--limit");
    } else if (flag === "--jigsaw") {
      [jigsaw, i] = takeValue(inline, flag, i);
    } else if (flag === "--viewer") {
      [viewerName, i] = takeValue(inline, flag, i);
    } else if (arg === "--no-assets") {
      assets = false;
    } else if (arg === "--no-viewer") {
      viewer = false;
    } else if (arg === "--accordion") {
      accordion = true;
    } else if (arg === "--raw") {
      unhide = false;
      portable = false;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positionals.push(arg);
    }
  }

  if (!help) {
    isbn = positionals[0];
    if (credentialsPath == null) credentialsPath = positionals[1];
    if (!isbn) throw new Error("Missing required <isbn> argument");
  }

  return {
    help,
    isbn,
    credentialsPath: credentialsPath ?? DEFAULT_CREDENTIALS,
    out: out ?? DEFAULT_OUT,
    concurrency,
    pageConcurrency,
    limit,
    jigsaw,
    viewerName,
    assets,
    viewer,
    accordion,
    unhide,
    portable,
  };
}
