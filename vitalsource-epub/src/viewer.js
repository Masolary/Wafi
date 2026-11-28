/**
 * Build a simple self-contained "viewer" page for a mirrored book: a left sidebar of
 * chapter titles and a right pane that shows the selected content document in an iframe.
 * Written to the mirror root as `index.html`, so each entry's `href` is just the relative
 * on-disk path of that document (see paths.js).
 *
 * Two sidebar modes:
 *   - flat (default)      — one row per section, in spine order.
 *   - accordion (opt-in)  — a nested, collapsible tree guessed from filenames (see toc.js),
 *                           with expand-all / collapse-all controls.
 *
 * The page is a plain local file (opened via file://), not an artifact — no external assets,
 * no build step. A filter box narrows the list, and the chosen chapter is remembered per
 * book in localStorage as a convenience.
 */

import { buildTree } from "./toc.js";

/** Minimal HTML-escape for text placed in element content or double-quoted attributes. */
function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Flat list markup: one <li> per entry, in order. */
function flatList(entries) {
  return entries
    .map((e, i) => {
      const label = e.title && e.title.trim() ? e.title : e.href.split("/").pop();
      const page = e.page ? `<span class="pg">${esc(e.page)}</span>` : "";
      const dead = e.ok === false ? " dead" : "";
      const title = e.ok === false ? ' title="not mirrored"' : "";
      return (
        `<li class="item${dead}" data-i="${i}" data-href="${esc(e.href)}"${title}>` +
        `<span class="tt">${esc(label)}</span>${page}</li>`
      );
    })
    .join("\n");
}

/** Accordion markup: nested <ul>/<li> from the guessed tree. */
function accordionList(entries) {
  const nodes = buildTree(entries);
  let seq = 0;

  const renderNode = (node) => {
    const i = seq++;
    const hasKids = node.children.length > 0;
    const label = node.title && node.title.trim() ? node.title : node.key;
    const page = node.page ? `<span class="pg">${esc(node.page)}</span>` : "";
    const dead = node.ok === false ? " dead" : "";
    const hrefAttr = node.href && node.ok !== false ? ` data-href="${esc(node.href)}"` : "";
    const twist = hasKids ? `<button class="tw" type="button" aria-label="toggle"></button>` : "";

    const row = `<div class="row${dead}"${hrefAttr}>${twist}<span class="tt">${esc(label)}</span>${page}</div>`;
    const kids = hasKids
      ? `\n<ul class="kids">\n${node.children.map(renderNode).join("\n")}\n</ul>`
      : "";
    return `<li class="node" data-i="${i}" data-key="${esc(node.key)}">${row}${kids}</li>`;
  };

  return nodes.map(renderNode).join("\n");
}

const BASE_CSS = `
  :root {
    --bg: #ffffff; --fg: #1a1a1a; --muted: #6b7280; --line: #e5e7eb;
    --side: #f7f7f8; --hover: #eceef1; --active: #dbeafe; --active-fg: #1e3a8a;
    --accent: #2563eb;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #0f1115; --fg: #e6e6e6; --muted: #9aa0aa; --line: #262a31;
      --side: #14171c; --hover: #1c2027; --active: #1e3a5f; --active-fg: #cfe0ff;
      --accent: #60a5fa;
    }
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body {
    display: flex; font: 14px/1.45 system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    color: var(--fg); background: var(--bg);
  }
  #side {
    width: 340px; min-width: 220px; max-width: 60vw; flex: 0 0 auto;
    display: flex; flex-direction: column; border-right: 1px solid var(--line);
    background: var(--side);
  }
  #head { padding: 12px 14px 8px; border-bottom: 1px solid var(--line); }
  #head h1 { font-size: 13px; margin: 0 0 2px; font-weight: 600; }
  #head .meta { color: var(--muted); font-size: 12px; }
  #controls { display: flex; gap: 6px; margin-top: 8px; }
  #controls button {
    font-size: 12px; padding: 5px 8px; border: 1px solid var(--line); border-radius: 6px;
    background: var(--bg); color: var(--fg); cursor: pointer;
  }
  #controls button:hover { background: var(--hover); }
  #filter {
    width: 100%; margin-top: 8px; padding: 7px 9px; font-size: 13px;
    border: 1px solid var(--line); border-radius: 6px; background: var(--bg); color: var(--fg);
  }
  #list { list-style: none; margin: 0; padding: 6px 0; overflow-y: auto; flex: 1 1 auto; }
  #main { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; }
  #frame { border: 0; width: 100%; height: 100%; background: #fff; }
  #grip { width: 5px; cursor: col-resize; flex: 0 0 auto; background: transparent; }
  #grip:hover { background: var(--line); }
`;

const FLAT_CSS = `
  .item {
    display: flex; align-items: baseline; gap: 8px; padding: 7px 14px; cursor: pointer;
    border-left: 3px solid transparent;
  }
  .item:hover { background: var(--hover); }
  .item.active { background: var(--active); color: var(--active-fg); border-left-color: var(--accent); }
  .item .tt { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; }
  .item .pg { color: var(--muted); font-size: 11px; flex: 0 0 auto; font-variant-numeric: tabular-nums; }
  .item.dead { opacity: 0.45; cursor: not-allowed; }
  .item.hide { display: none; }
`;

const ACCORDION_CSS = `
  #list ul.kids { list-style: none; margin: 0; padding: 0 0 0 14px; }
  #list li.node { }
  .row {
    display: flex; align-items: baseline; gap: 6px; padding: 6px 14px 6px 4px; cursor: pointer;
    border-left: 3px solid transparent;
  }
  .row:hover { background: var(--hover); }
  .row.active { background: var(--active); color: var(--active-fg); border-left-color: var(--accent); }
  .row.dead { opacity: 0.45; cursor: not-allowed; }
  .row .tt { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; }
  .row .pg { color: var(--muted); font-size: 11px; flex: 0 0 auto; font-variant-numeric: tabular-nums; }
  .tw {
    flex: 0 0 auto; width: 16px; height: 16px; padding: 0; border: 0; background: transparent;
    color: var(--muted); cursor: pointer; font-size: 10px; line-height: 16px; text-align: center;
  }
  .tw::before { content: "\\25B8"; display: inline-block; transition: transform .12s; }
  li.node.open > .row .tw::before { transform: rotate(90deg); }
  li.node:not(.open) > ul.kids { display: none; }
  /* leaf rows (no toggle) get the toggle's width as indent, to line up with siblings */
  li.node > .row:not(:has(.tw)) { padding-left: 20px; }
  li.node.hide { display: none; }
`;

const FLAT_SCRIPT = (isbn) => `
(function () {
  var isbn = ${JSON.stringify(isbn)};
  var KEY = "favre-viewer:" + isbn;
  var list = document.getElementById("list");
  var frame = document.getElementById("frame");
  var filter = document.getElementById("filter");
  var items = Array.prototype.slice.call(list.querySelectorAll(".item"));

  function select(item, remember) {
    if (!item || item.classList.contains("dead")) return;
    items.forEach(function (n) { n.classList.remove("active"); });
    item.classList.add("active");
    var href = item.getAttribute("data-href");
    if (frame.getAttribute("src") !== href) frame.setAttribute("src", href);
    if (remember) { try { localStorage.setItem(KEY, item.getAttribute("data-i")); } catch (e) {} }
    item.scrollIntoView({ block: "nearest" });
  }

  list.addEventListener("click", function (e) {
    var item = e.target.closest(".item");
    if (item) select(item, true);
  });

  filter.addEventListener("input", function () {
    var q = filter.value.trim().toLowerCase();
    items.forEach(function (n) {
      var hit = !q || n.querySelector(".tt").textContent.toLowerCase().indexOf(q) !== -1;
      n.classList.toggle("hide", !hit);
    });
  });

  var start = null;
  try {
    var saved = localStorage.getItem(KEY);
    if (saved != null) start = list.querySelector('.item[data-i="' + saved + '"]');
  } catch (e) {}
  if (!start) start = items.find(function (n) { return !n.classList.contains("dead"); });
  if (start) select(start, false);

  ${GRIP_SCRIPT}
})();
`;

const ACCORDION_SCRIPT = (isbn) => `
(function () {
  var isbn = ${JSON.stringify(isbn)};
  var KEY = "favre-viewer:" + isbn;
  var list = document.getElementById("list");
  var frame = document.getElementById("frame");
  var filter = document.getElementById("filter");
  var nodes = Array.prototype.slice.call(list.querySelectorAll("li.node"));
  var activeRow = null;

  function parentNode(li) {
    var ul = li.parentElement;
    if (!ul || !ul.classList.contains("kids")) return null;
    var p = ul.parentElement;
    return p && p.classList.contains("node") ? p : null;
  }
  function expandAncestors(li) {
    for (var p = parentNode(li); p; p = parentNode(p)) p.classList.add("open");
  }
  function setAll(open) {
    nodes.forEach(function (li) {
      if (li.querySelector(":scope > ul.kids")) li.classList.toggle("open", open);
    });
  }

  function select(row, remember) {
    if (!row || row.classList.contains("dead")) return;
    var href = row.getAttribute("data-href");
    if (!href) return;
    if (activeRow) activeRow.classList.remove("active");
    activeRow = row; row.classList.add("active");
    if (frame.getAttribute("src") !== href) frame.setAttribute("src", href);
    var li = row.closest("li.node");
    li.classList.add("open"); // reveal children of a selected group
    expandAncestors(li);
    if (remember) { try { localStorage.setItem(KEY, li.getAttribute("data-key")); } catch (e) {} }
    row.scrollIntoView({ block: "nearest" });
  }

  list.addEventListener("click", function (e) {
    var li = e.target.closest("li.node");
    if (!li) return;
    var row = li.querySelector(":scope > .row");
    if (e.target.closest(".tw")) { li.classList.toggle("open"); return; }
    if (row.getAttribute("data-href")) select(row, true);
    else if (li.querySelector(":scope > ul.kids")) li.classList.toggle("open"); // group header
  });

  document.getElementById("expandAll").addEventListener("click", function () { setAll(true); });
  document.getElementById("collapseAll").addEventListener("click", function () {
    setAll(false);
    if (activeRow) expandAncestors(activeRow.closest("li.node"));
  });

  filter.addEventListener("input", function () {
    var q = filter.value.trim().toLowerCase();
    if (!q) {
      nodes.forEach(function (li) { li.classList.remove("hide"); });
      setAll(false);
      if (activeRow) expandAncestors(activeRow.closest("li.node"));
      return;
    }
    // Mark self-matches, then make a node visible if it or any descendant matches.
    nodes.forEach(function (li) {
      var tt = li.querySelector(":scope > .row > .tt");
      li._vis = !!(tt && tt.textContent.toLowerCase().indexOf(q) !== -1);
    });
    for (var i = nodes.length - 1; i >= 0; i--) {
      if (nodes[i]._vis) { var p = parentNode(nodes[i]); if (p) p._vis = true; }
    }
    nodes.forEach(function (li) {
      li.classList.toggle("hide", !li._vis);
      if (li._vis && li.querySelector(":scope > ul.kids")) li.classList.add("open");
    });
  });

  // Restore last-read section, else first node with a page.
  var start = null;
  try {
    var saved = localStorage.getItem(KEY);
    if (saved != null) {
      var li = list.querySelector('li.node[data-key="' + (window.CSS && CSS.escape ? CSS.escape(saved) : saved) + '"]');
      if (li) start = li.querySelector(":scope > .row[data-href]");
    }
  } catch (e) {}
  if (!start) start = list.querySelector(".row[data-href]");
  if (start) select(start, false);

  ${GRIP_SCRIPT}
})();
`;

const GRIP_SCRIPT = `
  var grip = document.getElementById("grip");
  var side = document.getElementById("side");
  var dragging = false;
  grip.addEventListener("mousedown", function () { dragging = true; document.body.style.userSelect = "none"; });
  window.addEventListener("mouseup", function () { dragging = false; document.body.style.userSelect = ""; });
  window.addEventListener("mousemove", function (e) {
    if (!dragging) return;
    var w = Math.max(220, Math.min(e.clientX, window.innerWidth * 0.6));
    side.style.width = w + "px";
  });
`;

/**
 * @param {object} opts
 * @param {string} opts.isbn
 * @param {Array<{ title:string, href:string, page?:string, ok?:boolean, base?:string }>} opts.entries
 *        `href` is the iframe src relative to where this file is written. `base` (filename
 *        without extension) is required only for accordion mode.
 * @param {boolean} [opts.accordion] render the nested, collapsible sidebar.
 * @returns {string} complete HTML document
 */
export function buildViewer({ isbn, entries, accordion = false }) {
  const listHtml = accordion ? accordionList(entries) : flatList(entries);
  const modeCss = accordion ? ACCORDION_CSS : FLAT_CSS;
  const script = accordion ? ACCORDION_SCRIPT(isbn) : FLAT_SCRIPT(isbn);
  const controls = accordion
    ? `<div id="controls"><button id="expandAll" type="button">Expand all</button>` +
      `<button id="collapseAll" type="button">Collapse all</button></div>`
    : "";
  // Flat mode keeps an inline initial src (no-JS fallback + stable default); accordion mode
  // lets its script choose the starting page.
  const firstHref = accordion ? "" : entries.find((e) => e.ok !== false)?.href ?? "";
  const iframeSrc = firstHref ? ` src="${esc(firstHref)}"` : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(isbn)} — book viewer</title>
<style>${BASE_CSS}${modeCss}</style>
</head>
<body>
  <nav id="side">
    <div id="head">
      <h1>Book ${esc(isbn)}</h1>
      <div class="meta">${entries.length} section${entries.length === 1 ? "" : "s"}</div>
      ${controls}
      <input id="filter" type="search" placeholder="Filter sections…" autocomplete="off">
    </div>
    <ul id="list">
${listHtml}
    </ul>
  </nav>
  <div id="grip"></div>
  <main id="main">
    <iframe id="frame" title="content"${iframeSrc}></iframe>
  </main>

<script>
${script}
</script>
</body>
</html>
`;
}
