/**
 * Fetch a binary asset (with cookies when we have them for that host) and return bytes.
 */

/**
 * @param {string} url         asset URL
 * @param {string} cookieHeader `Cookie` header for the asset's host (may be empty)
 * @returns {Promise<Uint8Array>}
 */
export async function fetchAsset(url, cookieHeader) {
  const headers = {};
  if (cookieHeader) headers.Cookie = cookieHeader;

  const response = await fetch(url, { headers, redirect: "follow" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  return new Uint8Array(await response.arrayBuffer());
}
