import { prisma } from "@/lib/db";

/**
 * Which orders were a customer's first.
 *
 * Deriving this from the earliest order we hold is only right when we hold all of them.
 * A store with subscription renewals breaks that: the renewal is synced, the original
 * purchase happened long before our window, and the renewal reads as a first purchase.
 * Every such customer is then counted as new, which is how a day with twenty-two new
 * customers reported forty-nine.
 *
 * So Shopify's own lifetime count decides wherever it is available:
 *
 *   - it says one           → their only order ever, so this is the first
 *   - it says more, and we  → our earliest is genuinely their first
 *     hold that many
 *   - it says more, and we  → their history starts before ours; not a first purchase,
 *     hold fewer              which is the case that was being counted as one
 *
 * Only where Shopify said nothing does the earliest order we hold decide, which is the
 * old behaviour and the best available then.
 */
export async function firstOrderIds(
  storeId: string,
  range: { from: Date; to: Date },
): Promise<Set<string>> {
  /**
   * Decided in the database, and only for the orders in the range.
   *
   * The rule needs each customer's whole history — how many orders we hold, and the
   * lifetime count Shopify gave — but a report only asks about the orders it shows.
   * Shipping every order the store has ever taken out of the database to answer that
   * cost two full-history transfers per conversion page, which grew with the store
   * until the page timed out. Postgres aggregates the history where it lives and hands
   * back just the first purchases in the range.
   *
   * Ties on the instant are broken by id, so the choice is the same on every run.
   */
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    WITH per_customer AS (
      SELECT "customerId",
             COUNT(*) AS held,
             MAX("customerOrderCount") AS lifetime,
             MIN("processedAt") AS first_at
      FROM "Order"
      WHERE "storeId" = ${storeId} AND "customerId" IS NOT NULL
      GROUP BY "customerId"
    )
    SELECT DISTINCT ON (o."customerId") o.id
    FROM "Order" o
    JOIN per_customer c ON c."customerId" = o."customerId"
    WHERE o."storeId" = ${storeId}
      AND o."processedAt" = c.first_at
      AND o."processedAt" BETWEEN ${range.from} AND ${range.to}
      -- Nothing from Shopify, or a single lifetime order: our earliest is the first.
      -- More than one: it is the first only if we hold all of them.
      AND (c.lifetime IS NULL OR c.lifetime <= 1 OR c.held >= c.lifetime)
    ORDER BY o."customerId", o.id`;
  return new Set(rows.map((row) => row.id));
}

/**
 * Orders we cannot classify: a customer whose history starts before ours, where Shopify
 * has not said how many orders they have. Counting these as new is what overstates the
 * new customer rate, so the pages that report it say how many there are.
 */
export async function unclassifiableOrderCount(storeId: string): Promise<number> {
  return prisma.order.count({
    where: { storeId, customerId: null },
  });
}
