/**
 * The AES-256-GCM content key, shipped in the clear inside the favre payload.
 *
 * Byte-for-byte identical to `encryptionKeyBuffer` in `../../src/favre_payload.js`
 * (decompiled from `wrapper.c6de92549091c65e7e97.js`). Because the viewer embeds the key
 * in client-side JavaScript, every authenticated browser already holds it; this constant
 * is not a secret, it is a copy of a public value from the shipped bundle.
 */
export const ENCRYPTION_KEY = new Uint8Array([
  0xdc, 0x6d, 0xba, 0x54, 0xac, 0x91, 0xc9, 0xe7, 0x56, 0xa4, 0xdd, 0x34, 0xd1, 0x3e, 0x45, 0xb2,
  0xd8, 0x60, 0x80, 0x6c, 0x2d, 0x2f, 0xf6, 0xac, 0x26, 0xfe, 0xfc, 0x4f, 0xac, 0x71, 0xd4, 0xc2,
]);

/**
 * Import the shipped key as a WebCrypto CryptoKey for AES-GCM decryption.
 *
 * Mirrors `importSecretKey` in favre_payload.js: `importKey("raw", key, "AES-GCM", true,
 * ["encrypt", "decrypt"])`. The `encrypt` usage is kept so the offline round-trip test can
 * reuse this exact key.
 */
export function importContentKey(keyBytes = ENCRYPTION_KEY) {
  return crypto.subtle.importKey("raw", keyBytes, "AES-GCM", true, ["encrypt", "decrypt"]);
}
