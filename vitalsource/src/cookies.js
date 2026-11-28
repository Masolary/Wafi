/**
 * Load session credentials from a JSON file into a cookie jar that can produce a
 * per-host `Cookie` request header. A jar (rather than a single header) is needed now
 * that the tool fetches assets, which may live on other hosts than the page.
 *
 * Accepts the common export shapes:
 *
 *   1. Browser / Playwright / Puppeteer / EditThisCookie array:
 *        [ { "name": "...", "value": "...", "domain": ".vitalsource.com", ... }, ... ]
 *   2. A `{ "cookies": [ ... ] }` wrapper around that array.
 *   3. A flat map:
 *        { "session": "abc", "token": "xyz" }
 *
 * Domain-bearing cookies are sent only to matching hosts; cookies with no domain (and the
 * flat-map form) are sent to every host.
 */

import { readFile } from "node:fs/promises";

/** Does a cookie `domain` attribute apply to `host`? Handles the leading-dot convention. */
function domainMatches(cookieDomain, host) {
  if (!cookieDomain) return true;
  const d = cookieDomain.replace(/^\./, "").toLowerCase();
  const h = host.toLowerCase();
  return h === d || h.endsWith("." + d);
}

/** Normalise any supported shape into an array of `{ name, value, domain }`. */
function normalize(parsed) {
  let list = parsed;
  if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.cookies)) {
    list = parsed.cookies;
  }

  if (Array.isArray(list)) {
    return list
      .filter((c) => c && c.name != null && c.value != null)
      .map((c) => ({ name: String(c.name), value: String(c.value), domain: c.domain }));
  }

  if (list && typeof list === "object") {
    return Object.entries(list).map(([name, value]) => ({
      name,
      value: String(value),
      domain: undefined,
    }));
  }

  throw new Error(
    "Unrecognised credentials format: expected an array of cookies or a name→value object",
  );
}

/** A cookie jar: `headerFor(host)` returns the `Cookie` header string for that host. */
export class CookieJar {
  constructor(cookies) {
    this.cookies = cookies;
  }

  /** `"session=abc; token=xyz"` for cookies scoped to `host`, or `""` if none apply. */
  headerFor(host) {
    return this.cookies
      .filter((c) => domainMatches(c.domain, host))
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
  }
}

/**
 * Read `path` and build a {@link CookieJar}.
 * @returns {Promise<CookieJar>}
 */
export async function loadCookies(path) {
  let raw;
  try {
    raw = await readFile(path, "utf8");
  } catch (e) {
    throw new Error(`Could not read credentials file '${path}': ${e.message}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new Error(`Credentials file '${path}' is not valid JSON: ${e.message}`);
  }

  return new CookieJar(normalize(parsed));
}
