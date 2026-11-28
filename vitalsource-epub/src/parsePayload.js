/**
 * Extract the encrypted payload from a favre-protected HTML document.
 *
 * Mirrors the container selection in `decryptWithKey` (../../src/favre_payload.js):
 *   const container = document.getElementById("page-content");
 *   const payload   = container ? container.innerHTML : document.body.innerHTML;
 *   const [ivPart, ciphertextPart] = payload.split(":");
 *
 * The payload is a text blob of the form `<iv>:<ciphertext>` where:
 *   - `<iv>` is the AES-GCM nonce as comma-separated decimal byte values, and
 *   - `<ciphertext>` is base64 (GCM tag appended, as WebCrypto expects).
 *
 * Parsing is done with Bun's built-in HTMLRewriter, so there is no HTML-parser dependency.
 * Since the container holds only text, its text content equals its innerHTML.
 */

/** Collect the text content of the first element matching `selector`, or null if absent. */
async function extractElementText(html, selector) {
  let found = false;
  let text = "";

  const rewriter = new HTMLRewriter().on(selector, {
    element() {
      found = true;
    },
    text(chunk) {
      text += chunk.text;
    },
  });

  // HTMLRewriter transforms a Response; draining it runs the handlers.
  await rewriter.transform(new Response(html)).text();

  return found ? text : null;
}

/**
 * @param {string} html the fetched document
 * @returns {Promise<{ iv: Uint8Array, ciphertext: Uint8Array }>}
 */
export async function parsePayload(html) {
  // #page-content if present, else the document body — same precedence as favre.
  let payload = await extractElementText(html, "#page-content");
  if (payload == null) payload = await extractElementText(html, "body");
  if (payload == null) {
    throw new Error("No #page-content element and no <body> found in document");
  }

  const separator = payload.indexOf(":");
  if (separator === -1) {
    throw new Error("Payload is not in '<iv>:<ciphertext>' form (no ':' separator found)");
  }

  const ivPart = payload.slice(0, separator);
  const ciphertextPart = payload.slice(separator + 1);

  const iv = parseIv(ivPart);
  const ciphertext = base64ToBytes(ciphertextPart);

  return { iv, ciphertext };
}

/** `"12,34,56"` → Uint8Array. Mirrors `new Uint8Array(ivPart.split(","))`. */
function parseIv(ivPart) {
  const bytes = ivPart
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => {
      const n = Number(s);
      if (!Number.isInteger(n) || n < 0 || n > 255) {
        throw new Error(`Invalid IV byte '${s}' (expected an integer 0–255)`);
      }
      return n;
    });

  if (bytes.length === 0) throw new Error("IV is empty");
  return new Uint8Array(bytes);
}

/** base64 → Uint8Array. Mirrors `base64ToArrayBuffer`; tolerant of surrounding whitespace. */
export function base64ToBytes(b64) {
  return new Uint8Array(Buffer.from(b64.trim(), "base64"));
}
