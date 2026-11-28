/**
 * Guess a nested table-of-contents tree from VitalSource/Cengage content filenames.
 *
 * The original reader derives levels from the EPUB nav document, which we don't fetch; this
 * is a best-effort reconstruction from the filename conventions seen in `pages.json`. It is
 * opt-in (the `--accordion` flag); the default flat sidebar is unaffected.
 *
 * Observed filename shapes (basename, minus `.xhtml`), with the division prefix first:
 *
 *   bd_part_NN_opener            → a Part           (top-level; opener page titles the node)
 *   bd_ch_NN_opener              → a Chapter        (under its Part; opener page titles it)
 *   bd_ch_NN_sect_MM             → a Section        (under its Chapter; is itself a page)
 *   bd_ch_NN_sect_MM_PP          → a subsection     (leaf under its Section)
 *   bd_ch_NN_closer_QQ           → chapter back-matter (leaf under its Chapter: Key Terms, …)
 *   fm_*                         → Front Matter     (leaf under a synthetic "Front Matter")
 *   bm_*                         → Back Matter      (leaf under a synthetic "Back Matter")
 *   cover / titlepage / …        → Front Matter     (known singletons)
 *   anything else                → top-level leaf
 *
 * Parts contain chapters *sequentially*: the part number is absent from chapter filenames, so
 * each chapter is assigned to the most recent part opener seen in spine order.
 *
 * The tree is built by mapping each entry to a key-path from the root; ancestor nodes are
 * created on demand with a default title, and whichever entry *is* that node (its opener /
 * section page) fills in the real title, href, and page. Insertion order (spine order) is
 * preserved throughout.
 */

const FRONT = "__front__";
const BACK = "__back__";
const FRONT_SINGLETONS = new Set([
  "cover",
  "titlepage",
  "title-page",
  "copyright",
  "halftitle",
  "half-title",
  "dedication",
  "toc",
  "nav",
  "frontcover",
]);

/** Basename of a content path/URL, without the `.xhtml` extension. */
export function baseName(pathOrUrl) {
  let p = pathOrUrl;
  try {
    p = new URL(pathOrUrl).pathname;
  } catch {
    // already a path
  }
  const last = p.split("/").filter(Boolean).pop() || p;
  return last.replace(/\.[^.]+$/, "");
}

/** Default title for a node when no entry supplies one (i.e. a container with no own page). */
function defaultTitle(key) {
  if (key === FRONT) return "Front Matter";
  if (key === BACK) return "Back Matter";
  let m;
  if ((m = key.match(/^part_(\d+)$/))) return `Part ${Number(m[1])}`;
  if ((m = key.match(/^ch_(\d+)$/))) return `Chapter ${Number(m[1])}`;
  if ((m = key.match(/^ch_(\d+)_sect_(\d+)$/))) return `Section ${Number(m[1])}-${Number(m[2])}`;
  return key;
}

/**
 * Key-path (root → this entry's node) for one basename, given the current part key.
 * The final element is the node the entry *is*; earlier elements are ancestors.
 */
function keyPath(base, partKey) {
  const under = partKey ? [partKey] : [];
  let m;

  if ((m = base.match(/^bd_part_(\d+)(?:_.*)?$/))) return [`part_${m[1]}`];
  if ((m = base.match(/^bd_ch_(\d+)_opener$/))) return [...under, `ch_${m[1]}`];
  if ((m = base.match(/^bd_ch_(\d+)_sect_(\d+)_(\d+)$/)))
    return [...under, `ch_${m[1]}`, `ch_${m[1]}_sect_${m[2]}`, `ch_${m[1]}_sect_${m[2]}_${m[3]}`];
  if ((m = base.match(/^bd_ch_(\d+)_sect_(\d+)$/)))
    return [...under, `ch_${m[1]}`, `ch_${m[1]}_sect_${m[2]}`];
  if ((m = base.match(/^bd_ch_(\d+)_closer_(\d+)$/)))
    return [...under, `ch_${m[1]}`, `ch_${m[1]}_closer_${m[2]}`];
  if ((m = base.match(/^bd_ch_(\d+)_/))) return [...under, `ch_${m[1]}`, base]; // other in-chapter
  if (/^bd_/.test(base)) return [base]; // other body page → top level

  if (/^fm_/.test(base) || FRONT_SINGLETONS.has(base)) return [FRONT, base];
  if (/^bm_/.test(base)) return [BACK, base];

  return [base]; // unknown → top-level leaf
}

/**
 * Build a nested TOC tree from flat viewer entries.
 *
 * @param {Array<{ title:string, href:string, page?:string, ok?:boolean, base:string }>} entries
 * @returns {Array<Node>} top-level nodes, each:
 *   { key, title, href:string|null, page:string|null, ok:boolean, children:Node[] }
 */
export function buildTree(entries) {
  const roots = [];
  const childrenOf = new Map(); // parent node (or null) → Map(key → node)
  childrenOf.set(null, new Map());

  const findOrCreate = (parent, key) => {
    const bucket = childrenOf.get(parent);
    let node = bucket.get(key);
    if (!node) {
      node = { key, title: defaultTitle(key), href: null, page: null, ok: true, children: [] };
      bucket.set(key, node);
      childrenOf.set(node, new Map());
      (parent ? parent.children : roots).push(node);
    }
    return node;
  };

  let currentPart = null;
  for (const entry of entries) {
    const base = entry.base;
    if (/^bd_part_(\d+)/.test(base)) currentPart = `part_${base.match(/^bd_part_(\d+)/)[1]}`;
    const partKey = /^bd_ch_/.test(base) ? currentPart : null;

    const path = keyPath(base, partKey);
    let parent = null;
    for (let i = 0; i < path.length; i++) {
      const node = findOrCreate(parent, path[i]);
      if (i === path.length - 1) {
        // This entry *is* this node: fill in its real title/href/page.
        node.title = entry.title || node.title;
        node.href = entry.href;
        node.page = entry.page ?? null;
        node.ok = entry.ok !== false;
      }
      parent = node;
    }
  }

  return roots;
}
