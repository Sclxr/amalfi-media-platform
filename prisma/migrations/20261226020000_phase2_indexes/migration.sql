-- Phase 2: additive list/search indexes. No data changes.

CREATE INDEX IF NOT EXISTS "Property_archivedAt_idx" ON "Property"("archivedAt");
CREATE INDEX IF NOT EXISTS "Order_status_archivedAt_idx" ON "Order"("status", "archivedAt");
CREATE INDEX IF NOT EXISTS "Invoice_status_createdAt_idx" ON "Invoice"("status", "createdAt");
