/**
 * Fetch a URL with an authenticated `Cookie` header and return the HTML body.
 */

/**
 * @param {string} url         page to fetch
 * @param {string} cookieHeader value for the `Cookie` request header
 * @returns {Promise<string>}  the response body as text
 */
export async function fetchPage(url, cookieHeader) {
  const response = await fetch(url, {
    headers: {
      Cookie: cookieHeader,
      // Ask for the raw document the way the viewer's iframe would.
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(`Fetch of ${url} failed: HTTP ${response.status} ${response.statusText}`);
  }

  return response.text();
}
