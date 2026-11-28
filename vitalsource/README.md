# VitalSource EPUB mirroring

Given a book's **ISBN** and VitalSource credentials, make a local copy of the book.

The local copy still uses HTML rendering, like on VitalSource, but is fully available
for you to do whatever you want with it.

You will need access to the book on VitalSource to use this tool.

When you open the book on VitalSource, the ISBN will be in the URL, usually
the string of numbers following 'reader/book'.

This program requires credentials, in the form of cookies formatted as a JSON file.
You can obtain these cookies in any number of ways; the way I like to do it is to
login to VitalSource, open the book, then go into Developer Tools -> Network, right-click
on one of the requests to 'jigsaw.vitalsource.com', and copy as CURL (Posix). Then,
go to curlconverter.com, paste the CURL request, and convert it to JSON. Copy just the value
of the "cookies" field in the result.


## Usage

```bash
bun run index.js <isbn> [credentials-path] [options]
```

- `<isbn>` — the book to mirror (e.g. `9798214582238`).
- credentials path — defaults to `cookies.json`.

Options:

| flag | meaning | default |
|---|---|---|
| `-c, --cookies <path>` | credentials JSON file | `cookies.json` |
| `-o, --out <dir>` | mirror root directory | current directory |
| `-j, --concurrency <n>` | concurrent asset downloads **per page** | `6` |
| `-p, --page-concurrency <n>` | concurrent pages processed at once | `3` |
| `--limit <n>` | process only the first n content documents (for testing) | all |
| `--jigsaw <base>` | Jigsaw base URL | `https://jigsaw.vitalsource.com` |
| `--viewer <file>` | viewer filename written under `<out>` | `index.html` |
| `--accordion` | nested, collapsible sidebar (levels guessed from filenames) | off |
| `--no-assets` | write only pages, skip the asset walk | off |
| `--no-viewer` | do not write the viewer page | off |
| `--raw` | faithful mode: no visibility fix, no link rewriting (see below) | off |
| `-h, --help` | usage | |

Example — mirror a whole book into `./out` and open the viewer:

```bash
bun run index.js 9798214582238 cookies.json --out out
# writes:
#   out/index.html                                              (viewer: sidebar + iframe)
#   out/jigsaw.vitalsource.com/books/9798214582238/epub/EPUB/content/cover.xhtml
#   out/jigsaw.vitalsource.com/books/9798214582238/epub/EPUB/content/…            (every section)
#   out/jigsaw.vitalsource.com/books/9798214582238/epub/EPUB/graphics/…           (their assets)
# then open out/index.html in a browser
```

Start small with `--limit 5` to sanity-check credentials before mirroring hundreds of pages.
Progress is logged to **stderr**.

## The viewer page

`index.html` (at the mirror root) lists every chapter title in a filterable left sidebar and
shows the selected document in an iframe on the right. Each sidebar entry links to the
document's mirrored path (relative to the viewer), so it works offline over `file://`. The
divider is draggable, the filter box narrows the list, sections that failed to mirror are
dimmed, and the last-read section is remembered per book in `localStorage`. Built by
[`src/viewer.js`](src/viewer.js).

### Accordion sidebar (`--accordion`, opt-in)

By default the sidebar is a flat list in spine order. Pass `--accordion` for a nested,
collapsible tree with **Expand all** / **Collapse all** controls. The levels are *guessed
from the content filenames* — the reader's real nav document isn't fetched — using the
VitalSource/Cengage conventions in [`src/toc.js`](src/toc.js):

```
Front Matter                         (fm_*, cover, titlepage, copyright, …)
Part 1. …                            (bd_part_NN_opener)
  Chapter 1. …                       (bd_ch_NN_opener)
    1-1. …                           (bd_ch_NN_sect_MM)          — itself a page
      1-1b. …                        (bd_ch_NN_sect_MM_PP)       — leaf
    Key Terms / Discussion Questions (bd_ch_NN_closer_QQ)        — chapter leaves
  Chapter 2. …
Part 2. …
Back Matter                          (bm_*)
```

Chapters are assigned to the most recent `part` opener seen in spine order (the part number
isn't in chapter filenames). A container with its own page (a part/chapter opener, a section)
is both clickable and expandable; a synthetic group (Front/Back Matter) only expands. Missing
openers get default titles (`Chapter 5`, `Section 5-3`). Unrecognised filenames become
top-level leaves, so nothing is ever dropped. The filter is tree-aware (a match reveals and
expands its ancestors). This is purely a viewer feature — the mirrored files are identical
either way. Default behaviour (flat) is unchanged.

## On-disk layout & path resolution

Each URL maps to `<out>/<host>/<path>`; a directory-style URL (`…/foo/` or bare host) gets
`index.html`. Query strings are dropped when forming the filename.

Assets are resolved with **standard URL resolution**, then mapped the same way. So on a page
at `example.com/foo/bar.html`:

| reference in HTML | resolves to | written to |
|---|---|---|
| `../graphics/img.jpg` | `https://example.com/graphics/img.jpg` | `example.com/graphics/img.jpg` |
| `/css/site.css` | `https://example.com/css/site.css` | `example.com/css/site.css` |
| `app.js` | `https://example.com/foo/app.js` | `example.com/foo/app.js` |
| `https://cdn.other.com/lib.js` | (unchanged) | `cdn.other.com/lib.js` |

The layout mirrors the site: `../graphics/img.jpg` from `foo/bar.html` points up to the host
root, so the file lives at `example.com/graphics/img.jpg`. URL-normalisation strips any `..`,
so an asset can never be written outside its host directory.

## Portability (relocatable mirror)

After every page and asset is on disk, the tool rewrites the URL references inside each
mirrored page to a path **relative to that page** — but only when the target actually exists
in the mirror. The result is a self-contained tree you can host at **any origin and any base
path**, or open directly over `file://`, with no path fiddling. On a page at
`example.com/foo/bar.html`:

| reference in HTML | condition | rewritten to |
|---|---|---|
| `/css/site.css` | mirrored | `../css/site.css` |
| `https://cdn.other.com/lib.js` | mirrored | `../../cdn.other.com/lib.js` |
| `../graphics/img.jpg` | mirrored | unchanged (already resolves to the file) |
| `https://fonts.googleapis.com/…` | **not** mirrored | left absolute (still works when online) |
| `data:` / `mailto:` / `#fragment` | — | untouched |

Only the values of URL-bearing attributes (`src`, `href`, `poster`, `srcset`) are touched;
surrounding markup is preserved byte-for-byte, so XHTML stays well-formed (no re-serialising
through an HTML parser). Fragments are preserved; query strings are dropped to match the file
names. Leaving a reference absolute when its target was *not* mirrored is deliberate — it
keeps genuine external resources (fonts, analytics, live CDNs) working when the mirror is
served online, rather than turning them into broken relative links. Pass `--raw` to skip this
pass entirely. See [`src/portable.js`](src/portable.js).

## Standalone visibility

Each content document hides its own `<body>` until the surrounding viewer frame is present.
Every page ships, in its head:

```html
<style class="RANDOM">body{visibility:hidden !important;}</style>
<script class="RANDOM2">…packed…</script>
```

where the packed script removes that hiding `<style>` only `if (VST)` — `VST` being the
parent viewer global (`var VST = parent.VST`). Opened standalone (our viewer, or a page on
its own), `VST` is absent, so the branch never runs and the body stays invisible even though
the full DOM is there. The hiding rule's class name is randomised per page, so it can't be
targeted by selector.

By default the tool appends one late, equally-`!important` override to each page —
`<style data-favre-extract="unhide">html,body{visibility:visible !important;}</style>` — just
before `</body>`. Equal specificity and importance means the later rule wins by source order,
so the body is visible with no scripts or parent frame required. This and the portability
rewrite above are the only changes made to decrypted content; `--raw` disables both, keeping
pages byte-for-byte as decrypted (they will then render blank outside the real viewer, and
absolute paths only resolve when served at the root). See [`src/rewrite.js`](src/rewrite.js).

## What is and isn't followed

Mirrored: `<img src|srcset>`, `<source src|srcset>`, `<script src>`, `<link href>` for asset
rels (stylesheet, icon, preload, manifest, …), `<video src|poster>`, `<audio src>`.

Not followed: `data:` URIs and non-http(s) schemes; `<iframe>`/`<object>`/`<embed>`
subdocuments; and `url(...)` references inside CSS. Only the **top document** is decrypted —
assets are downloaded as-is (images and other binaries are not favre-encrypted). A failed
asset is logged and skipped; it does not abort the mirror.

### XHTML note

VitalSource content is served as XHTML and uses self-closed tags like
`<script src="../js/index.js"/>`. Bun's `HTMLRewriter` parses HTML, where `<script>` is a
raw-text element that closes only on a literal `</script>` — so a self-closed `<script/>`
would otherwise swallow every following element (including `<img>`) as script text and hide
those assets from the walk. `src/normalizeHtml.js` expands self-closed `script`/`style`/
`textarea`/`title` tags into explicit open+close pairs before parsing to prevent this;
`test/normalize.test.js` is the regression test.

## Verify (offline)

```bash
bun test
```

No network, no real content. Covers:

- **`test/pipeline.test.js`** — full parse → decrypt → base64-decode round trip using the
  shipped key (plus `<body>` fallback, intermediate base64 text, GCM-tag rejection).
- **`test/paths.test.js`** — URL→path mapping, `index.html` rules, query stripping, the
  `../` resolution the mirror relies on, cross-host placement, encoded-traversal safety.
- **`test/assets.test.js`** — extraction across tag types, relative/cross-host resolution,
  `data:`/fragment/scheme skipping, dedupe.
- **`test/spine.test.js`** — `pages.json` URL construction, `absoluteURL`→`url` resolution,
  title defaulting, dropping entries with no URL, and error paths (non-array, non-OK).
- **`test/viewer.test.js`** — one list item per entry, HTML escaping, dead-entry marking,
  initial-iframe selection, filename fallback; accordion mode nesting/controls and that flat
  (default) mode is unaffected.
- **`test/toc.test.js`** — filename→tree guessing: part/chapter/section/subsection nesting,
  closers as chapter leaves, sequential part assignment, Front/Back Matter grouping, default
  titles for absent openers, unknown filenames as top-level leaves.
- **`test/rewrite.test.js`** — the visibility override is appended after the hiding rule and
  before `</body>`, with `</html>`/append fallbacks and a byte round-trip.
- **`test/portable.test.js`** — root-absolute → relative, cross-host hop, already-relative
  left alone, un-mirrored left absolute, `data:`/`mailto:`/fragment skipped, fragment
  preservation, srcset candidates, and `data-href`/`xlink:href` non-matching.

## Exit codes

- `0` — success
- `1` — runtime error (fetch failed, decryption failed, bad payload, …); message on stderr
- `2` — bad arguments; usage on stderr
