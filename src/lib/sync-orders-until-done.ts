import { runSync, type ActionState } from "@/lib/actions";

/**
 * An order sync, run batch after batch until it has caught up.
 *
 * One request carries a bounded batch, because a single run has to finish inside the
 * host's time limit. A busy store can change more orders between syncs than that, so
 * each run reports whether it stopped short and the next one continues from exactly
 * where it reached. Following on here means one click catches all the way up — to
 * today's orders — rather than leaving the rest to however many more clicks it takes.
 *
 * A re-import starts from scratch only on its first batch; the batches after it are
 * continuations of that same pass, not fresh re-imports.
 */
const MAX_BATCHES = 40;

export async function syncOrdersUntilDone(
  storeId: string,
  days: number,
  full: boolean,
  onBatch?: (batch: number, result: ActionState) => void,
): Promise<ActionState> {
  let result: ActionState = null;
  for (let batch = 1; batch <= MAX_BATCHES; batch += 1) {
    result = await runSync(storeId, "shopify-orders", days, full && batch === 1);
    onBatch?.(batch, result);
    if (!result?.ok || !result.more) {
      return batch > 1 && result ? { ...result, message: `${batch} batches. ${result.message}` } : result;
    }
  }
  return result
    ? {
        ...result,
        message: `${MAX_BATCHES} batches and still more to fetch — run it again to carry on. ${result.message}`,
      }
    : result;
}
