-- Where an order sync got to, so the next one carries on from there.
--
-- Runs used to restart from the time the previous one began. A run that stopped at its
-- page limit was recorded as complete all the same, and the orders it never reached
-- were skipped by every run after it. Existing rows have no watermark and keep the old
-- behaviour once more; every run from here records one.

ALTER TABLE "SyncLog" ADD COLUMN "watermark" TIMESTAMP(3);
ALTER TABLE "SyncLog" ADD COLUMN "complete" BOOLEAN NOT NULL DEFAULT true;
