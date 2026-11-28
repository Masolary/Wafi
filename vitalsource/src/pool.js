/**
 * Run `worker` over `items` with at most `limit` in flight, preserving input order in the
 * results array. Each worker call gets `(item, index)`; whatever it returns (or throws) is
 * the caller's concern — this helper does not catch, so wrap per-item work if a failure
 * should not reject the whole batch.
 */
export async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;

  async function run() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}
