import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import type { Actor } from "@/lib/actor";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { createInvoiceForOrder } from "@/server/services/billing";
import { prismaCheckoutWriter } from "@/server/billing/checkout-writer";
import { portalOrderForClient, requestBooking } from "@/server/services/orders";
import { clientScope } from "@/server/db/scoped";

const prisma = new PrismaClient();

function weekdayDate(offsetDays: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

async function clientActor(stamp: string) {
  const user = await prisma.user.create({
    data: { name: "Phase Two", email: `${stamp}@example.com`, role: "CLIENT", emailVerified: true },
  });
  const client = await prisma.client.create({
    data: { userId: user.id, firstName: "Phase", lastName: "Two", email: user.email },
  });
  const actor: Actor = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: "CLIENT",
    clientId: client.id,
    permissions: new Set(ROLE_PERMISSIONS.CLIENT),
  };
  return { user, client, actor };
}

async function ensureCatalog(stamp: string) {
  const pkg = await prisma.package.create({
    data: { name: "Intro", slug: stamp, priceCents: 12000, durationMin: 60, active: true, sortOrder: 100 },
  });
  await prisma.serviceArea.create({
    data: { name: `${stamp}-core`, zipCodes: ["32801"], travelFeeCents: 0, active: true },
  });
  await prisma.serviceArea.create({
    data: { name: `${stamp}-fallback`, zipCodes: [], travelFeeCents: 4500, active: true },
  });
  const createdRules: string[] = [];
  for (const weekday of [1, 2, 3, 4, 5]) {
    const existing = await prisma.availabilityRule.findFirst({ where: { weekday } });
    if (existing) continue;
    const rule = await prisma.availabilityRule.create({ data: { weekday, startMin: 9 * 60, endMin: 17 * 60 } });
    createdRules.push(rule.id);
  }
  return { pkg, createdRules };
}

async function cleanupCatalog(stamp: string, pkgId: string, createdRules: string[]) {
  await prisma.package.delete({ where: { id: pkgId } }).catch(() => undefined);
  await prisma.serviceArea.deleteMany({ where: { name: { startsWith: stamp } } });
  if (createdRules.length > 0) {
    await prisma.availabilityRule.deleteMany({ where: { id: { in: createdRules } } });
  }
}

describe("portal phase 2 booking and orders", () => {
  it("rejects invalid requests and creates no order", async () => {
    const stamp = `p2-invalid-${Date.now()}`;
    const { user, client, actor } = await clientActor(stamp);
    const { pkg, createdRules } = await ensureCatalog(stamp);
    const preferredDate = weekdayDate(4);
    try {
      const before = await prisma.order.count({ where: { clientId: client.id } });
      await expect(
        requestBooking(actor, {
          addressLine1: "   ",
          city: "Orlando",
          zip: "32801",
          propertyType: "SINGLE_FAMILY",
          packageId: pkg.id,
          addOnIds: [],
          preferredDate,
        }),
      ).resolves.toMatchObject({ error: "Enter the property address." });
      await expect(
        requestBooking(actor, {
          addressLine1: "10 Oak",
          city: "Orlando",
          zip: "abc",
          propertyType: "SINGLE_FAMILY",
          packageId: pkg.id,
          addOnIds: [],
          preferredDate,
        }),
      ).resolves.toMatchObject({ error: "Enter a 5-digit ZIP code." });
      await expect(
        requestBooking(actor, {
          addressLine1: "10 Oak",
          city: "Orlando",
          zip: "32801",
          propertyType: "SINGLE_FAMILY",
          packageId: pkg.id,
          addOnIds: [],
          preferredDate: "2020-01-06",
        }),
      ).resolves.toMatchObject({ error: "Choose a date that is today or later." });
      const blackout = weekdayDate(10);
      await prisma.blackoutDate.create({ data: { date: new Date(`${blackout}T00:00:00.000Z`), reason: "closed" } });
      await expect(
        requestBooking(actor, {
          addressLine1: "10 Oak",
          city: "Orlando",
          zip: "32801",
          propertyType: "SINGLE_FAMILY",
          packageId: pkg.id,
          addOnIds: [],
          preferredDate: blackout,
        }),
      ).resolves.toMatchObject({ error: "That date is blocked out." });
      expect(await prisma.order.count({ where: { clientId: client.id } })).toBe(before);
    } finally {
      await prisma.blackoutDate.deleteMany({ where: { reason: "closed" } });
      await prisma.order.deleteMany({ where: { clientId: client.id } });
      await prisma.property.deleteMany({ where: { clientId: client.id } });
      await cleanupCatalog(stamp, pkg.id, createdRules);
      await prisma.client.delete({ where: { id: client.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it("hides archived orders, reuses a property, and rate-limits the 11th request", async () => {
    const stamp = `p2-book-${Date.now()}`;
    const { user, client, actor } = await clientActor(stamp);
    const { pkg, createdRules } = await ensureCatalog(stamp);
    const preferredDate = weekdayDate(5);
    try {
      const first = await requestBooking(actor, {
        addressLine1: `${stamp} Oak`,
        city: "Orlando",
        zip: "32801",
        propertyType: "MULTI_FAMILY",
        packageId: pkg.id,
        addOnIds: [],
        preferredDate,
      });
      expect(first).toHaveProperty("id");
      if (!("id" in first) || !first.id) throw new Error("booking failed");
      const order = await prisma.order.findUnique({ where: { id: first.id }, include: { property: true } });
      expect(order?.property.propertyType).toBe("MULTI_FAMILY");
      await prisma.order.update({ where: { id: first.id }, data: { createdAt: new Date(Date.now() - 20 * 60 * 1000) } });
      const second = await requestBooking(actor, {
        addressLine1: `${stamp} Oak`,
        city: "Orlando",
        zip: "32801",
        propertyType: "RENTAL",
        packageId: pkg.id,
        addOnIds: [],
        preferredDate,
      });
      expect(second).toMatchObject({ reusedProperty: true });
      expect(await prisma.property.count({ where: { clientId: client.id } })).toBe(1);

      await prisma.order.update({ where: { id: first.id }, data: { archivedAt: new Date() } });
      expect(await portalOrderForClient(client.id, first.id)).toBeNull();
      expect(await clientScope(actor).orders.get(first.id)).toBeNull();
      await prisma.order.update({ where: { id: first.id }, data: { archivedAt: null } });
      expect(await portalOrderForClient(client.id, first.id)).not.toBeNull();

      await prisma.rateLimit.deleteMany({ where: { key: `amalfi:booking:${client.id}` } });
      for (let index = 0; index < 10; index += 1) {
        const result = await requestBooking(actor, {
          addressLine1: `${stamp} Rate ${index}`,
          city: "Orlando",
          zip: "32801",
          propertyType: "CONDO",
          packageId: pkg.id,
          addOnIds: [],
          preferredDate,
        });
        expect(result).toHaveProperty("id");
      }
      const blocked = await requestBooking(actor, {
        addressLine1: `${stamp} Rate 11`,
        city: "Orlando",
        zip: "32801",
        propertyType: "CONDO",
        packageId: pkg.id,
        addOnIds: [],
        preferredDate,
      });
      expect(blocked).toMatchObject({ error: "Too many booking requests. Try again in an hour." });
      expect(await prisma.order.count({ where: { clientId: client.id, property: { addressLine1: `${stamp} Rate 11` } } })).toBe(0);
    } finally {
      await prisma.order.deleteMany({ where: { clientId: client.id } });
      await prisma.property.deleteMany({ where: { clientId: client.id } });
      await cleanupCatalog(stamp, pkg.id, createdRules);
      await prisma.rateLimit.deleteMany({ where: { key: `amalfi:booking:${client.id}` } });
      await prisma.client.delete({ where: { id: client.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it("keeps staff notes off the client order and invoices travel plus discount", async () => {
    const stamp = `p2-invoice-${Date.now()}`;
    const adminUser = await prisma.user.create({ data: { name: "Admin", email: `${stamp}-admin@example.com`, role: "ADMIN" } });
    const admin: Actor = {
      id: adminUser.id,
      email: adminUser.email,
      name: adminUser.name,
      role: "ADMIN",
      clientId: null,
      permissions: new Set(ROLE_PERMISSIONS.ADMIN),
    };
    const { user, client } = await clientActor(stamp);
    const property = await prisma.property.create({
      data: { clientId: client.id, addressLine1: `${stamp} Invoice`, city: "Orlando", zip: "32801", propertyType: "SINGLE_FAMILY" },
    });
    const order = await prisma.order.create({
      data: {
        clientId: client.id,
        propertyId: property.id,
        status: "REQUESTED",
        subtotalCents: 12000,
        travelFeeCents: 2500,
        discountCents: 1000,
        totalCents: 13500,
        items: { create: { label: "Photos", quantity: 1, unitPriceCents: 12000 } },
      },
    });
    try {
      await prisma.orderStatusHistory.create({
        data: { orderId: order.id, fromStatus: "REQUESTED", toStatus: "QUOTED", actorId: adminUser.id, note: "call photographer", clientVisible: false },
      });
      await prisma.orderStatusHistory.create({
        data: { orderId: order.id, fromStatus: "QUOTED", toStatus: "CONFIRMED", actorId: adminUser.id, note: "See you Tuesday", clientVisible: true },
      });
      const detail = await portalOrderForClient(client.id, order.id);
      expect(detail?.history.some((entry) => entry.note === "call photographer" && entry.clientVisible)).toBe(false);
      expect(detail?.history.some((entry) => entry.note === "See you Tuesday" && entry.clientVisible)).toBe(true);

      const created = await createInvoiceForOrder(admin, order.id);
      expect(created).toHaveProperty("id");
      if (!("id" in created) || !created.id) throw new Error("invoice missing");
      const invoice = await prisma.invoice.findUnique({ where: { id: created.id }, include: { lineItems: { orderBy: { sortOrder: "asc" } } } });
      expect(invoice?.lineItems.map((line) => line.description)).toEqual(["Photos", "Travel", "Discount"]);
      expect(invoice?.lineItems.reduce((sum, line) => sum + line.totalCents, 0)).toBe(13500);

      await prisma.order.update({ where: { id: order.id }, data: { collection: "PAID" } });
      await prisma.invoice.update({
        where: { id: created.id },
        data: { status: "PAID", amountPaidCents: 13500, stripeCheckoutSessionId: `${stamp}-cs` },
      });
      await expect(
        prismaCheckoutWriter.applyDispute({
          id: `${stamp}-dispute`,
          type: "charge.dispute.created",
          invoiceId: created.id,
          amountCents: 13500,
          amountRefundedCents: null,
          currency: "usd",
          paymentStatus: "paid",
          paymentIntentId: null,
          chargeId: null,
          receiptUrl: null,
          checkoutSessionId: `${stamp}-cs`,
          disputeStatus: "needs_response",
        }),
      ).resolves.toBe("locked");
      expect((await prisma.invoice.findUnique({ where: { id: created.id } }))?.status).toBe("UNCOLLECTIBLE");
      expect((await prisma.order.findUnique({ where: { id: order.id } }))?.collection).toBe("UNPAID");
      await prisma.invoice.update({ where: { id: created.id }, data: { status: "PAID", amountPaidCents: 13500, amountRefundedCents: 0 } });
      await expect(
        prismaCheckoutWriter.applyDispute({
          id: `${stamp}-won`,
          type: "charge.dispute.closed",
          invoiceId: created.id,
          amountCents: 13500,
          amountRefundedCents: null,
          currency: "usd",
          paymentStatus: "paid",
          paymentIntentId: null,
          chargeId: null,
          receiptUrl: null,
          checkoutSessionId: `${stamp}-cs`,
          disputeStatus: "won",
        }),
      ).resolves.toBe("restored");
      expect((await prisma.order.findUnique({ where: { id: order.id } }))?.collection).toBe("PAID");
    } finally {
      await prisma.stripeEvent.deleteMany({ where: { id: { startsWith: stamp } } });
      await prisma.invoice.deleteMany({ where: { orderId: order.id } });
      await prisma.order.delete({ where: { id: order.id } });
      await prisma.property.delete({ where: { id: property.id } });
      await prisma.client.delete({ where: { id: client.id } });
      await prisma.user.deleteMany({ where: { id: { in: [user.id, adminUser.id] } } });
    }
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});
