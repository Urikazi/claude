-- Price list versions by the day they take effect.
--
-- A supplier re-quotes mid-season, and the new rates apply from a date: orders placed
-- before it were billed at the old ones. Every existing price becomes the version in
-- force from the start, so nothing already costed moves.

ALTER TABLE "SupplierCostTier"
    ADD COLUMN "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT '1970-01-01 00:00:00'::timestamp without time zone;

DROP INDEX "SupplierCostTier_storeId_sku_country_quantity_key";

CREATE UNIQUE INDEX "SupplierCostTier_storeId_sku_country_quantity_effectiveFrom_key"
    ON "SupplierCostTier"("storeId", "sku", "country", "quantity", "effectiveFrom");
