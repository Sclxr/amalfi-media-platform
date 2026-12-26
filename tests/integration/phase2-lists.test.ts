import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { listListings } from "@/server/services/listings";
import { listQuoteChoices } from "@/server/services/quotes";
import { searchRecords } from "@/server/services/search";
import { getToday } from "@/server/services/today";

const prisma = new PrismaClient();
const stamp = `phase2-${Date.now()}`;

function actor(role: "ADMIN" | "STAFF", id: string, email: string) {
  return {
    id,
    email,
    name: role,
    role,
    clientId: null,
    permissions: new Set(ROLE_PERMISSIONS[role]),
  };
}

describe("phase 2 lists, search, and today", () => {
  let adminId = "";
  let staffId = "";
  let hiddenInvoice = "";

  beforeAll(async () => {
    const admin = await prisma.user.create({ data: { name: "Phase2 Admin", email: `${stamp}-admin@example.com`, role: "ADMIN" } });
    const staff = await prisma.user.create({ data: { name: "Phase2 Staff", email: `${stamp}-staff@example.com`, role: "STAFF" } });
    adminId = admin.id;
    staffId = staff.id;
    const client = await prisma.client.create({
      data: { firstName: "Phase", lastName: "Two", email: `${stamp}-client@example.com` },
    });
    await prisma.lead.create({
      data: { firstName: "Phase", lastName: "Realtor", email: `${stamp}-lead@example.com`, clientId: client.id, status: "CONVERTED" },
    });
    for (let index = 0; index < 51; index += 1) {
      await prisma.property.create({
        data: {
          clientId: client.id,
          addressLine1: `${stamp} Page ${String(index).padStart(2, "0")}`,
          city: "Orlando",
          zip: "32801",
          propertyType: "CONDO",
        },
      });
    }
    const property = await prisma.property.create({
      data: {
        clientId: client.id,
        addressLine1: `${stamp} Hidden Quote Lane`,
        city: "Orlando",
        zip: "32801",
        propertyType: "CONDO",
      },
    });
    for (let index = 0; index < 31; index += 1) {
      const quoteProperty = await prisma.property.create({
        data: {
          clientId: client.id,
          addressLine1: `${stamp} Quote ${index}`,
          city: "Orlando",
          zip: "32801",
          propertyType: "CONDO",
        },
      });
      const order = await prisma.order.create({
        data: { clientId: client.id, propertyId: quoteProperty.id, status: "QUOTED", totalCents: 12000, subtotalCents: 12000 },
      });
      await prisma.invoice.create({
        data: {
          number: `${stamp}-Q${index}`,
          clientId: client.id,
          orderId: order.id,
          status: "DRAFT",
          subtotalCents: 12000,
          totalCents: 12000,
          lineItems: { create: { description: "Photo", quantity: 1, unitPriceCents: 12000, totalCents: 12000 } },
        },
      });
    }
    const hiddenOrder = await prisma.order.create({
      data: { clientId: client.id, propertyId: property.id, status: "QUOTED", totalCents: 15000, subtotalCents: 15000 },
    });
    const invoice = await prisma.invoice.create({
      data: {
        number: `${stamp}-HIDDEN`,
        clientId: client.id,
        orderId: hiddenOrder.id,
        status: "DRAFT",
        subtotalCents: 15000,
        totalCents: 15000,
        updatedAt: new Date("2020-01-01T00:00:00.000Z"),
        lineItems: { create: { description: "Hidden", quantity: 1, unitPriceCents: 15000, totalCents: 15000 } },
      },
    });
    hiddenInvoice = invoice.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("paginates listings past the page size", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    const first = await listListings(admin, { q: `${stamp} Page`, page: 1 });
    const second = await listListings(admin, { q: `${stamp} Page`, page: 2 });
    expect(first.items).toHaveLength(50);
    expect(first.total).toBe(51);
    expect(second.items).toHaveLength(1);
    expect(first.items[0]).not.toHaveProperty("assets");
  });

  it("finds a sendable quote outside the first thirty", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    const initial = await listQuoteChoices(admin);
    expect(initial.some((choice) => choice.invoiceId === hiddenInvoice)).toBe(false);
    const found = await listQuoteChoices(admin, { q: "Hidden Quote Lane" });
    expect(found.some((choice) => choice.invoiceId === hiddenInvoice)).toBe(true);
  });

  it("scopes global search by permission", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    const staff = actor("STAFF", staffId, `${stamp}-staff@example.com`);
    const adminHits = await searchRecords(admin, `${stamp}-HIDDEN`);
    expect(adminHits.some((hit) => hit.kind === "invoice")).toBe(true);
    const realtorHits = await searchRecords(staff, "Phase Realtor");
    expect(realtorHits.some((hit) => hit.kind === "realtor")).toBe(true);
    const listingHits = await searchRecords(admin, "Hidden Quote Lane");
    expect(listingHits.some((hit) => hit.kind === "listing" && hit.href.startsWith("/admin/listings/"))).toBe(true);
  });

  it("separates needs-photos from galleries ready to send", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    const today = await getToday(admin);
    expect(today.needsPhotos.items.some((row) => row.address.includes(stamp))).toBe(true);
    expect(today.galleries.items.every((row) => row.detail !== "No photos yet")).toBe(true);
    expect(today.draftQuotes.count).toBeGreaterThan(0);
  });
});
