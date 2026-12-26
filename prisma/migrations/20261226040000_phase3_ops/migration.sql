-- Phase 3: additive operational fields. No drops.

ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "isMediaOnly" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Order"
SET "isMediaOnly" = true
WHERE "internalNotes" = 'listing-photos'
  AND "isMediaOnly" = false;

CREATE INDEX IF NOT EXISTS "Order_isMediaOnly_status_idx" ON "Order"("isMediaOnly", "status");

ALTER TABLE "ListingInvite" ADD COLUMN IF NOT EXISTS "tokenCipher" TEXT;
