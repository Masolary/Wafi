/**
 * Offline end-to-end test of the parse → decrypt → base64-decode pipeline.
 *
 * It builds a payload exactly the way the server does — AES-GCM-encrypt a base64 string
 * with the shipped key, format it as `<iv csv>:<base64 ct>`, wrap it in a
 * `<div id="page-content">` — then runs it back through the tool's own modules and checks
 * the recovered bytes. No network and no real content are involved.
 */

import { expect, test } from "bun:test";
import { importContentKey } from "../src/key.js";
import { parsePayload } from "../src/parsePayload.js";
import { decryptToBase64Text, decryptToBytes } from "../src/decrypt.js";

/** Reproduce the server side: return the `<iv>:<ciphertext>` payload string. */
async function makePayload(originalBytes) {
  // The plaintext the viewer decrypts is base64 *text*, encoded as UTF-16LE.
  const base64Text = Buffer.from(originalBytes).toString("base64");
  const plaintext = new Uint8Array(Buffer.from(base64Text, "utf-16le"));

  const key = await importContentKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, tagLength: 128 }, key, plaintext),
  );

  const ivCsv = Array.from(iv).join(",");
  const ctB64 = Buffer.from(ct).toString("base64");
  return `${ivCsv}:${ctB64}`;
}

test("recovers the original bytes through #page-content", async () => {
  const original = new Uint8Array([0, 1, 2, 250, 251, 255, 65, 66, 67]);
  const payload = await makePayload(original);
  const html = `<!doctype html><html><body><div id="page-content">${payload}</div></body></html>`;

  const { iv, ciphertext } = await parsePayload(html);
  const bytes = await decryptToBytes(iv, ciphertext);

  expect(Array.from(bytes)).toEqual(Array.from(original));
});

test("falls back to <body> when #page-content is absent", async () => {
  const original = new TextEncoder().encode("hello favre");
  const payload = await makePayload(original);
  const html = `<!doctype html><html><body>${payload}</body></html>`;

  const { iv, ciphertext } = await parsePayload(html);
  const bytes = await decryptToBytes(iv, ciphertext);

  expect(new TextDecoder().decode(bytes)).toBe("hello favre");
});

test("intermediate decryption yields the base64 text", async () => {
  const original = new TextEncoder().encode("round trip");
  const expectedB64 = Buffer.from(original).toString("base64");

  const payload = await makePayload(original);
  const html = `<div id="page-content">${payload}</div>`;
  const { iv, ciphertext } = await parsePayload(html);

  expect(await decryptToBase64Text(iv, ciphertext)).toBe(expectedB64);
});

test("wrong ciphertext is rejected, not silently mis-decoded", async () => {
  const payload = await makePayload(new Uint8Array([1, 2, 3]));
  // Corrupt the last ciphertext byte so the GCM tag check fails.
  const corrupted = payload.slice(0, -2) + (payload.endsWith("A") ? "B" : "A") + "=";
  const html = `<div id="page-content">${corrupted}</div>`;

  const { iv, ciphertext } = await parsePayload(html);
  await expect(decryptToBytes(iv, ciphertext)).rejects.toThrow(/decryption failed/i);
});
