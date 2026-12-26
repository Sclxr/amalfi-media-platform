-- Phase 1: billing.write permission and identity backfill. Additive only.

INSERT INTO "Permission" ("key", "description")
VALUES ('billing.write', 'Record and reverse manual payments')
ON CONFLICT ("key") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("role", "permissionKey")
VALUES ('ADMIN', 'billing.write')
ON CONFLICT ("role", "permissionKey") DO NOTHING;

-- Link portal-origin listings to the realtor already tied to the client.
UPDATE "Property" AS p
SET "leadId" = l."id"
FROM "Lead" AS l
WHERE p."leadId" IS NULL
  AND l."clientId" = p."clientId"
  AND l."deletedAt" IS NULL;

-- Converted realtors keep LOST / DO_NOT_CONTACT. Everyone else with a client becomes CONVERTED.
UPDATE "Lead"
SET
  "status" = 'CONVERTED',
  "convertedAt" = COALESCE("convertedAt", CURRENT_TIMESTAMP),
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "clientId" IS NOT NULL
  AND "deletedAt" IS NULL
  AND "status" NOT IN ('CONVERTED', 'LOST', 'DO_NOT_CONTACT');
