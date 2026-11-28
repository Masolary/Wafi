/**
 * Make a decrypted content document viewable as a standalone file.
 *
 * VitalSource content documents hide their own body until the surrounding viewer frame is
 * present. Every page ships, in its <head>:
 *
 *     <style class="RANDOM">body{visibility:hidden !important;}</style>
 *     <script class="RANDOM2">…packed…</script>
 *
 * where the packed script removes the hiding <style> only `if (VST)` — `VST` being the
 * parent viewer global (`var VST = parent.VST`). Opened on its own (our offline viewer, or
 * directly), `VST` is absent, the branch never runs, and the body stays invisible even
 * though the whole DOM is present. The hiding rule's class name is randomised per page, so
 * it cannot be targeted by selector.
 *
 * Fix: append a late, equally-`!important` override. With equal specificity and importance,
 * the later rule in source order wins, so the body becomes visible regardless of the
 * scripts. Injected just before </body> (else </html>, else appended) so it always comes
 * after the head rule. Nothing else in the document is touched.
 */

const OVERRIDE = `<style data-favre-extract="unhide">html,body{visibility:visible !important;}</style>`;

/**
 * @param {string} html decoded page HTML
 * @returns {string} html with a visibility override appended after the body-hiding rule
 */
export function makeViewable(html) {
  const bodyClose = html.search(/<\/body\s*>/i);
  if (bodyClose !== -1) {
    return html.slice(0, bodyClose) + OVERRIDE + html.slice(bodyClose);
  }
  const htmlClose = html.search(/<\/html\s*>/i);
  if (htmlClose !== -1) {
    return html.slice(0, htmlClose) + OVERRIDE + html.slice(htmlClose);
  }
  return html + OVERRIDE;
}

/**
 * Same transform on raw bytes: decode UTF-8, inject, re-encode. Content documents declare
 * UTF-8, and the injected markup is ASCII, so this round-trips safely.
 *
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function makeViewableBytes(bytes) {
  const html = new TextDecoder("utf-8").decode(bytes);
  return new TextEncoder().encode(makeViewable(html));
}
