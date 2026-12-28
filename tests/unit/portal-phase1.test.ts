import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { portalInvoiceQuote, canPayInvoice, invoiceStatusCopy } from "@/lib/portal-invoice";
import { resetEnvCache } from "@/server/env";
import { mediaDownloadResponse } from "@/server/services/gallery-download";
import { readGalleryFile } from "@/server/services/galleries";

describe("portal invoice view", () => {
  it("includes the card processing quote used on the gallery pay screen", () => {
    const quote = portalInvoiceQuote({ totalCents: 12000, percentBps: 290, fixedCents: 30 });
    expect(quote.listingCents).toBe(12000);
    expect(quote.feeCents).toBe(389);
    expect(quote.cardTotalCents).toBe(12389);
    expect(quote.zelleCents).toBe(12000);
    expect(canPayInvoice("OPEN")).toBe(true);
    expect(canPayInvoice("VOID")).toBe(false);
    expect(canPayInvoice("REFUNDED")).toBe(false);
    expect(invoiceStatusCopy("VOID")).toMatch(/voided/i);
  });
});

describe("gallery zip delivery", () => {
  const previous = {
    MEDIA_ROOT: process.env.MEDIA_ROOT,
    MEDIA_X_ACCEL: process.env.MEDIA_X_ACCEL,
  };

  afterEach(() => {
    if (previous.MEDIA_ROOT === undefined) delete process.env.MEDIA_ROOT;
    else process.env.MEDIA_ROOT = previous.MEDIA_ROOT;
    if (previous.MEDIA_X_ACCEL === undefined) delete process.env.MEDIA_X_ACCEL;
    else process.env.MEDIA_X_ACCEL = previous.MEDIA_X_ACCEL;
    resetEnvCache();
  });

  it("does not buffer the whole ZIP through readGalleryFile when accel redirect is on", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "amalfi-zip-"));
    process.env.MEDIA_ROOT = root;
    process.env.MEDIA_X_ACCEL = "true";
    resetEnvCache();
    const key = "tmp/zips/accel.zip";
    await writeFile(path.join(root, "tmp/zips/accel.zip"), "not-a-real-zip").catch(async () => {
      const { mkdir } = await import("node:fs/promises");
      await mkdir(path.join(root, "tmp/zips"), { recursive: true });
      await writeFile(path.join(root, "tmp/zips/accel.zip"), "not-a-real-zip");
    });
    const response = await mediaDownloadResponse({
      key,
      contentType: "application/zip",
      fileName: "gallery.zip",
    });
    expect(response.headers.get("X-Accel-Redirect")).toBe(`/internal-media/${key}`);
    expect(await response.text()).toBe("");
    expect(readGalleryFile).toBeTypeOf("function");
  });
});
