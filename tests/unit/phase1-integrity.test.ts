import { describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { galleryDownloadDecision } from "@/lib/gallery-access";
import { createListing } from "@/server/services/listings";
import { requestBooking, setQuotePrices } from "@/server/services/orders";
import { getToday } from "@/server/services/today";
import { deleteGalleryPhoto } from "@/server/services/galleries";
import { attemptCampaignSend } from "@/server/services/campaigns";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { resetEnvCache } from "@/server/env";

const prisma = new PrismaClient();

function adminActor(user: { id: string; email: string; name: string }) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: "ADMIN" as const,
    clientId: null,
    permissions: new Set(ROLE_PERMISSIONS.ADMIN),
  };
}

describe("phase 1 identity", () => {
  it("refuses to attach a listing to a realtor whose email already belongs to another realtor", async () => {
    const stamp = `id-${Date.now()}`;
    const user = await prisma.user.create({ data: { name: "Identity", email: `${stamp}@example.com`, role: "ADMIN" } });
    const actor = adminActor(user);
    const email = `${stamp}-shared@example.com`;
    const owner = await prisma.lead.create({
      data: { firstName: "Owner", lastName: "Realtor", email, emailNormalized: email, status: "CONVERTED" },
    });
    const client = await prisma.client.create({ data: { firstName: "Owner", lastName: "Realtor", email } });
    await prisma.lead.update({ where: { id: owner.id }, data: { clientId: client.id } });
    const other = await prisma.lead.create({
      data: { firstName: "Other", lastName: "Realtor", status: "NEW" },
    });
    const result = await createListing(actor, {
      leadId: other.id,
      addressLine1: `${stamp} Conflict St`,
      city: "Orlando",
      zip: "32801",
      propertyType: "SINGLE_FAMILY",
      email,
    });
    expect(result).toMatchObject({ error: expect.stringContaining("already belongs to") });
    expect(await prisma.property.count({ where: { addressLine1: `${stamp} Conflict St` } })).toBe(0);
    expect((await prisma.lead.findUnique({ where: { id: other.id } }))?.clientId).toBeNull();
  });

  it("sets CONVERTED when a listing links a realtor to a client", async () => {
    const stamp = `conv-${Date.now()}`;
    const user = await prisma.user.create({ data: { name: "Convert", email: `${stamp}@example.com`, role: "ADMIN" } });
    const lead = await prisma.lead.create({
      data: { firstName: "New", lastName: "Client", email: `${stamp}-lead@example.com`, emailNormalized: `${stamp}-lead@example.com`, status: "NEW" },
    });
    const created = await createListing(adminActor(user), {
      leadId: lead.id,
      addressLine1: `${stamp} Convert Ave`,
      city: "Orlando",
      zip: "32801",
      propertyType: "SINGLE_FAMILY",
    });
    expect(created).toMatchObject({ id: expect.any(String) });
    const saved = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(saved?.status).toBe("CONVERTED");
    expect(saved?.clientId).toBeTruthy();
  });
});

describe("phase 1 portal and today", () => {
  it("links a portal request to the realtor and shows it on Today", async () => {
    const stamp = `portal-${Date.now()}`;
    const user = await prisma.user.create({ data: { name: "Portal", email: `${stamp}@example.com`, role: "CLIENT" } });
    const client = await prisma.client.create({
      data: { firstName: "Jordan", lastName: "Portal", email: `${stamp}-c@example.com`, userId: user.id },
    });
    const lead = await prisma.lead.create({
      data: {
        firstName: "Jordan",
        lastName: "Portal",
        email: client.email,
        emailNormalized: client.email,
        clientId: client.id,
        status: "CONVERTED",
      },
    });
    const pkg = await prisma.package.create({
      data: { name: "Intro", slug: stamp, priceCents: 12000, durationMin: 60, active: true, sortOrder: 100 },
    });
    await prisma.serviceArea.create({
      data: { name: `${stamp}-core`, zipCodes: ["32801"], travelFeeCents: 0, active: true },
    });
    const existingWednesday = await prisma.availabilityRule.findFirst({ where: { weekday: 3 } });
    const createdRule = existingWednesday
      ? null
      : await prisma.availabilityRule.create({ data: { weekday: 3, startMin: 9 * 60, endMin: 17 * 60 } });
    const actor = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: "CLIENT" as const,
      clientId: client.id,
      permissions: new Set(ROLE_PERMISSIONS.CLIENT),
    };
    try {
      const booked = await requestBooking(actor, {
        addressLine1: `${stamp} Request Rd`,
        city: "Orlando",
        zip: "32801",
        propertyType: "SINGLE_FAMILY",
        packageId: pkg.id,
        addOnIds: [],
        preferredDate: "2027-06-16",
      });
      expect(booked).toMatchObject({ id: expect.any(String) });
      const property = await prisma.property.findFirst({ where: { addressLine1: `${stamp} Request Rd` } });
      expect(property?.leadId).toBe(lead.id);
      const adminUser = await prisma.user.create({ data: { name: "Today", email: `${stamp}-admin@example.com`, role: "ADMIN" } });
      const today = await getToday(adminActor(adminUser));
      expect(today.requests.items.some((row) => row.address === `${stamp} Request Rd`)).toBe(true);
      await prisma.user.delete({ where: { id: adminUser.id } });
    } finally {
      await prisma.order.deleteMany({ where: { clientId: client.id } });
      await prisma.property.deleteMany({ where: { clientId: client.id } });
      await prisma.package.delete({ where: { id: pkg.id } });
      await prisma.serviceArea.deleteMany({ where: { name: `${stamp}-core` } });
      if (createdRule) await prisma.availabilityRule.delete({ where: { id: createdRule.id } });
      await prisma.lead.delete({ where: { id: lead.id } }).catch(() => undefined);
      await prisma.client.delete({ where: { id: client.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});

describe("phase 1 ledger", () => {
  it("rewrites an unpaid invoice when quote prices change", async () => {
    const stamp = `quote-${Date.now()}`;
    const user = await prisma.user.create({ data: { name: "Quote", email: `${stamp}@example.com`, role: "ADMIN" } });
    const client = await prisma.client.create({ data: { firstName: "Quote", lastName: "Test", email: `${stamp}-c@example.com` } });
    const property = await prisma.property.create({
      data: { clientId: client.id, addressLine1: `${stamp} Quote St`, city: "Orlando", zip: "32801", propertyType: "SINGLE_FAMILY" },
    });
    const service = await prisma.service.create({
      data: { name: "Drone", slug: stamp, kind: "DRONE", pricingMode: "QUOTE", isAddOn: true, active: true },
    });
    const order = await prisma.order.create({
      data: {
        clientId: client.id,
        propertyId: property.id,
        status: "REQUESTED",
        subtotalCents: 12000,
        totalCents: 12000,
        items: {
          create: [
            { label: "Photos", quantity: 1, unitPriceCents: 12000 },
            { serviceId: service.id, label: "Drone", quantity: 1, unitPriceCents: null },
          ],
        },
      },
      include: { items: true },
    });
    const drone = order.items.find((item) => item.label === "Drone")!;
    const invoice = await prisma.invoice.create({
      data: {
        number: `INV-Q-${stamp}`,
        clientId: client.id,
        orderId: order.id,
        status: "DRAFT",
        subtotalCents: 12000,
        totalCents: 12000,
        lineItems: { create: [{ description: "Photos", quantity: 1, unitPriceCents: 12000, totalCents: 12000 }] },
      },
    });
    const saved = await setQuotePrices(adminActor(user), order.id, { [drone.id]: "150.00" });
    expect(saved).toMatchObject({ ok: true });
    const updated = await prisma.invoice.findUnique({ where: { id: invoice.id }, include: { lineItems: true } });
    expect(updated?.totalCents).toBe(27000);
    expect(updated?.lineItems.some((line) => line.description === "Drone" && line.unitPriceCents === 15000)).toBe(true);
  });
});

describe("phase 1 media and marketing", () => {
  it("deletes stored photo files with the database row", async () => {
    const stamp = `media-${Date.now()}`;
    const root = path.join("/tmp", `amalfi-phase1-${stamp}`);
    mkdirSync(root, { recursive: true });
    process.env.MEDIA_ROOT = root;
    resetEnvCache();
    const user = await prisma.user.create({ data: { name: "Media", email: `${stamp}@example.com`, role: "ADMIN" } });
    const client = await prisma.client.create({ data: { firstName: "Media", lastName: "Test", email: `${stamp}-c@example.com` } });
    const property = await prisma.property.create({
      data: { clientId: client.id, addressLine1: `${stamp} Media St`, city: "Orlando", zip: "32801", propertyType: "SINGLE_FAMILY" },
    });
    const order = await prisma.order.create({ data: { clientId: client.id, propertyId: property.id, status: "SCHEDULED" } });
    const gallery = await prisma.gallery.create({
      data: { orderId: order.id, clientId: client.id, propertyId: property.id, title: "Media" },
    });
    const key = `uploads/${stamp}/front.jpg`;
    mkdirSync(path.join(root, "uploads", stamp), { recursive: true });
    writeFileSync(path.join(root, key), "photo");
    const asset = await prisma.mediaAsset.create({
      data: {
        galleryId: gallery.id,
        kind: "PHOTO",
        status: "READY",
        storageKey: key,
        fileName: "front.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 5,
        uploadedById: user.id,
      },
    });
    const deleted = await deleteGalleryPhoto(adminActor(user), property.id, asset.id);
    expect(deleted).toEqual({ ok: true });
    expect(existsSync(path.join(root, key))).toBe(false);
  });

  it("keeps campaign sending unavailable", async () => {
    const stamp = `send-${Date.now()}`;
    const user = await prisma.user.create({ data: { name: "Send", email: `${stamp}@example.com`, role: "ADMIN" } });
    const campaign = await prisma.campaign.create({
      data: {
        name: "Unavailable",
        subject: "Hello",
        body: "Body",
        fromName: "Amalfi",
        fromEmail: "preview@amalfimedia.xyz",
        createdById: user.id,
        status: "APPROVED",
      },
    });
    const result = await attemptCampaignSend(adminActor(user), campaign.id);
    expect(result).toMatchObject({ sent: false, reason: expect.stringContaining("unavailable") });
  });
});

describe("phase 1 downloads", () => {
  it("keeps downloads open after a partial refund and locked after a full refund unless trusted", () => {
    expect(galleryDownloadDecision({ requirePaid: true, allowUnpaidDownloads: false, invoiceStatus: "PARTIALLY_REFUNDED" }).allowed).toBe(true);
    expect(galleryDownloadDecision({ requirePaid: true, allowUnpaidDownloads: false, invoiceStatus: "REFUNDED" }).allowed).toBe(false);
    expect(galleryDownloadDecision({ requirePaid: true, allowUnpaidDownloads: true, invoiceStatus: "REFUNDED" }).allowed).toBe(false);
    expect(galleryDownloadDecision({ requirePaid: true, allowUnpaidDownloads: true, trustedAfterRefund: true, invoiceStatus: "REFUNDED" }).reason).toBe("trusted-client");
  });
});
