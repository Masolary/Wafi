/**
 * Normalise XHTML quirks that break an HTML parser (Bun's HTMLRewriter is one).
 *
 * The load-bearing case: raw-text elements (`script`, `style`) and escapable-raw-text
 * elements (`textarea`, `title`) do NOT honour XML self-closing when parsed as HTML. A
 * `<script src="x"/>` is read as `<script src="x">` whose content then runs until the next
 * literal `</script>` — silently swallowing everything in between (a following `<img>`, a
 * `<link>`, …) as script text. VitalSource content is served as XHTML and routinely uses
 * `<script src="../js/index.js"/>`, so without this the asset walk misses everything after
 * such a tag.
 *
 * Expanding the self-closed form into an explicit open+close tag makes the HTML parser see
 * an empty element and continue normally. Void elements (`img`, `link`, …) self-close fine
 * in HTML and are left untouched.
 */

// Match a self-closed raw-text/escapable-raw-text start tag. The attribute part tolerates
// `>` and `/` inside quoted attribute values, so only a true tag-closing `/>` ends it.
const SELF_CLOSING_RAWTEXT =
  /<(script|style|textarea|title)((?:[^>"']|"[^"]*"|'[^']*')*?)\/>/gi;

/**
 * @param {string} html
 * @returns {string} html with self-closed raw-text tags expanded to `<tag ...></tag>`
 */
export function expandSelfClosedRawText(html) {
  return html.replace(SELF_CLOSING_RAWTEXT, "<$1$2></$1>");
}
