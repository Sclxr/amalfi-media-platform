-- Portal Phase 2: additive columns only. Existing rows keep current download and history behavior until staff act.

ALTER TABLE "Client" ADD COLUMN "trustedAfterRefund" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "OrderStatusHistory" ADD COLUMN "clientVisible" BOOLEAN NOT NULL DEFAULT false;

-- Portal-origin booking rows have no fromStatus. Keep those notes visible to the client.
UPDATE "OrderStatusHistory"
SET "clientVisible" = true
WHERE "fromStatus" IS NULL;
