/**
 * AES-GCM decryption of a favre payload, followed by the two decode steps the tool needs.
 *
 * Mirrors, in order, `decryptMessage` → `ab2str` from ../../src/favre_payload.js:
 *   - decrypt with AES-GCM, tagLength 128 (the non-IE branch of decryptMessage);
 *   - decode the plaintext buffer as UTF-16 (ab2str). The browser's `TextDecoder("utf-16")`
 *     is little-endian, so `"utf-16le"` is used here to match it exactly.
 *
 * The UTF-16 string that comes out is itself base64 text — the viewer posts it back in a
 * form field literally named `b64` — so `decryptToBytes` performs the final base64 decode
 * the caller asked for and returns the raw bytes.
 */

import { importContentKey } from "./key.js";

/**
 * Decrypt one payload to the intermediate UTF-16 string (the base64 text).
 *
 * @param {Uint8Array} iv
 * @param {Uint8Array} ciphertext GCM ciphertext with the tag appended
 * @param {CryptoKey}  [key]      defaults to the shipped content key
 * @returns {Promise<string>}
 */
export async function decryptToBase64Text(iv, ciphertext, key) {
  const cryptoKey = key ?? (await importContentKey());

  let plaintextBuffer;
  try {
    plaintextBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, tagLength: 128 },
      cryptoKey,
      ciphertext,
    );
  } catch (e) {
    throw new Error(
      "AES-GCM decryption failed (wrong key, corrupted ciphertext, or a payload that " +
        `is not favre-encrypted): ${e.message}`,
    );
  }

  // ab2str: the browser uses TextDecoder("utf-16"), i.e. UTF-16LE.
  return new TextDecoder("utf-16le").decode(plaintextBuffer);
}

/**
 * Full pipeline: decrypt, then base64-decode the result to raw bytes.
 *
 * @param {Uint8Array} iv
 * @param {Uint8Array} ciphertext
 * @param {CryptoKey}  [key]
 * @returns {Promise<Uint8Array>}
 */
export async function decryptToBytes(iv, ciphertext, key) {
  const base64Text = await decryptToBase64Text(iv, ciphertext, key);
  return new Uint8Array(Buffer.from(base64Text, "base64"));
}
