import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { Actor } from "@/lib/actor";
import { applyOverrides, ROLE_PERMISSIONS } from "@/lib/permissions";
import { trustedClientIp } from "@/lib/client-ip";
import { clientScope } from "@/server/db/scoped";
import { consumeRateLimit } from "@/server/rate-limit";
import { mediaDownloadResponse, sweepTempZips } from "@/server/services/gallery-download";
import { resetEnvCache } from "@/server/env";

const prisma = new PrismaClient();

async function reset() {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "user" CASCADE`);
  await prisma.rateLimit.deleteMany({ where: { key: { startsWith: "amalfi:" } } });
}

beforeEach(reset);
afterAll(async () => {
  await prisma.$disconnect();
});

describe("portal invoice scope", () => {
  it("hides DRAFT invoices from list and detail", async () => {
    const user = await prisma.user.create({
      data: { email: "draft-client@example.com", name: "Draft Client", role: "CLIENT", emailVerified: true },
    });
    const client = await prisma.client.create({
      data: { userId: user.id, firstName: "Draft", lastName: "Client", email: user.email },
    });
    const draft = await prisma.invoice.create({
      data: { number: "INV-DRAFT", clientId: client.id, subtotalCents: 12000, totalCents: 12000, status: "DRAFT" },
    });
    const open = await prisma.invoice.create({
      data: { number: "INV-OPEN", clientId: client.id, subtotalCents: 12000, totalCents: 12000, status: "OPEN" },
    });
    const actor: Actor = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: "CLIENT",
      clientId: client.id,
      permissions: applyOverrides(ROLE_PERMISSIONS.CLIENT, []),
    };
    const scope = clientScope(actor);
    const listed = await scope.invoices.list();
    expect(listed.map((invoice) => invoice.id)).toEqual([open.id]);
    expect(await scope.invoices.get(draft.id)).toBeNull();
    expect((await scope.invoices.get(open.id))?.id).toBe(open.id);
  });
});

describe("shared invite rate limit", () => {
  it("rejects the sixth claim from the same real IP even when X-Forwarded-For rotates", async () => {
    const rule = { windowMs: 15 * 60 * 1000, max: 5 };
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const ip = trustedClientIp(
        new Headers({
          "x-real-ip": "203.0.113.40",
          "x-forwarded-for": `198.51.100.${attempt}, 203.0.113.40`,
        }),
      );
      expect(ip).toBe("203.0.113.40");
      expect((await consumeRateLimit(`invite:realtor@example.com:${ip}`, rule)).allowed).toBe(true);
    }
    const sixthIp = trustedClientIp(
      new Headers({
        "x-real-ip": "203.0.113.40",
        "x-forwarded-for": "198.51.100.99, 203.0.113.40",
      }),
    );
    expect((await consumeRateLimit(`invite:realtor@example.com:${sixthIp}`, rule)).allowed).toBe(false);
  });
});

describe("temp zip cleanup", () => {
  it("removes a streamed ZIP after the download finishes", async () => {
    const root = process.env.MEDIA_ROOT ?? "/tmp/amalfi-test-media";
    process.env.MEDIA_ROOT = root;
    process.env.MEDIA_X_ACCEL = "false";
    resetEnvCache();
    await mkdir(path.join(root, "tmp/zips"), { recursive: true });
    const key = `tmp/zips/cleanup-${Date.now()}.zip`;
    await writeFile(path.join(root, key), "zip-bytes");
    const response = await mediaDownloadResponse({
      key,
      contentType: "application/zip",
      fileName: "gallery.zip",
      cleanup: true,
    });
    expect(await response.text()).toBe("zip-bytes");
    await new Promise((resolve) => setTimeout(resolve, 50));
    const { existsSync } = await import("node:fs");
    expect(existsSync(path.join(root, key))).toBe(false);
  });

  it("sweeps expired temp ZIPs", async () => {
    const root = process.env.MEDIA_ROOT ?? "/tmp/amalfi-test-media";
    process.env.MEDIA_ROOT = root;
    resetEnvCache();
    await mkdir(path.join(root, "tmp/zips"), { recursive: true });
    const key = `tmp/zips/stale-${Date.now()}.zip`;
    const file = path.join(root, key);
    await writeFile(file, "old-zip");
    const { utimes } = await import("node:fs/promises");
    const past = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await utimes(file, past, past);
    expect(await sweepTempZips()).toBeGreaterThan(0);
  });
});
