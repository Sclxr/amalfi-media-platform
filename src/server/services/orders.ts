import "server-only";
import type { OrderStatus } from "@prisma/client";
import type { Actor } from "@/lib/actor";
import { can } from "@/lib/permissions";
import { parseDollarsToCents } from "@/lib/money";
import { orderPriceLock, orderPriceTotals, parsePriceRows } from "@/lib/order-price";
import { nextOrderStatuses, type OrderStatus as StatusName } from "@/lib/order-status";
import { quoteTotals, slotDecision, travelFeeForZip, zonedDateTime, zonedParts } from "@/lib/scheduling";
import { normalizeAddressKey, validateBookingFields } from "@/lib/booking-request";
import { prisma } from "@/server/db/prisma";
import { writeAudit } from "@/server/audit";
import { consumeRateLimit } from "@/server/rate-limit";
import { leadIdForClient } from "@/server/services/identity";
import { syncUnpaidInvoiceFromOrder } from "@/server/services/ledger";

const PROPERTY_TYPES = [
  "SINGLE_FAMILY",
  "CONDO",
  "TOWNHOUSE",
  "MULTI_FAMILY",
  "LAND",
  "COMMERCIAL",
  "RENTAL",
  "OTHER",
] as const;

export async function listOrders(actor: Actor, view?: string) {
  if (!can(actor, "orders.read")) throw new Error("Forbidden");
  return prisma.order.findMany({
    where: { archivedAt: view === "archived" ? { not: null } : null },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      number: true,
      status: true,
      totalCents: true,
      archivedAt: true,
      property: { select: { id: true, addressLine1: true } },
      client: { select: { firstName: true, lastName: true } },
      invoices: {
        select: {
          amountPaidCents: true,
          amountRefundedCents: true,
          payments: { where: { status: "SUCCEEDED" }, select: { status: true }, take: 1 },
        },
      },
    },
  });
}

export async function listInvoiceableOrders(actor: Actor) {
  if (!can(actor, "orders.read")) throw new Error("Forbidden");
  return prisma.order.findMany({
    where: {
      archivedAt: null,
      invoices: { none: { status: { not: "VOID" } } },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: { id: true, number: true, property: { select: { addressLine1: true } } },
  });
}

export async function listingPathForOrder(actor: Actor, orderId: string) {
  if (!can(actor, "orders.read")) throw new Error("Forbidden");
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      propertyId: true,
      bookings: { select: { startAt: true }, take: 1, orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) return null;
  const tab = order.status === "REQUESTED" || order.status === "QUOTED" || !order.bookings[0]?.startAt ? "bookings" : "billing";
  return `/admin/listings/${order.propertyId}?tab=${tab}&shoot=${order.id}`;
}

export async function getOrder(actor: Actor, id: string) {
  if (!can(actor, "orders.read")) throw new Error("Forbidden");
  return prisma.order.findUnique({
    where: { id },
    include: {
      client: true,
      property: true,
      items: { include: { service: true, package: true } },
      history: { orderBy: { createdAt: "asc" }, include: { actor: true } },
      bookings: true,
      invoices: { include: { payments: true } },
    },
  });
}

export async function requestBooking(
  actor: Actor,
  input: {
    addressLine1: string;
    city: string;
    zip: string;
    propertyType: string;
    packageId: string;
    addOnIds: string[];
    preferredDate: string;
    instructions?: string;
  },
) {
  if (actor.role !== "CLIENT" || !actor.clientId) return { error: "A client profile is required." as const };
  const throttle = await consumeRateLimit(`booking:${actor.clientId}`, { windowMs: 60 * 60 * 1000, max: 10 });
  if (!throttle.allowed) return { error: "Too many booking requests. Try again in an hour." as const };
  const [rules, blackouts] = await Promise.all([prisma.availabilityRule.findMany(), prisma.blackoutDate.findMany()]);
  const validated = validateBookingFields({
    addressLine1: input.addressLine1,
    city: input.city,
    zip: input.zip,
    preferredDate: input.preferredDate,
    packageId: input.packageId,
    rules,
    blackouts: blackouts.map((blackout) => ({ date: blackout.date.toISOString().slice(0, 10) })),
  });
  if (!validated.ok) return { error: validated.error, fieldErrors: validated.fieldErrors };
  const propertyType = (PROPERTY_TYPES as readonly string[]).includes(input.propertyType)
    ? (input.propertyType as (typeof PROPERTY_TYPES)[number])
    : "OTHER";
  const pkg = await prisma.package.findFirst({ where: { id: input.packageId, active: true } });
  if (!pkg) return { error: "Choose an active package." as const, fieldErrors: { packageId: "Choose an active package." } };
  const addOns = input.addOnIds.length
    ? await prisma.service.findMany({ where: { id: { in: input.addOnIds }, isAddOn: true, active: true } })
    : [];
  const areas = await prisma.serviceArea.findMany();
  const travel = travelFeeForZip(input.zip, areas);
  if (!travel.matched) {
    return {
      error: "That ZIP is outside the service area. Ask Amalfi for a quote.",
      fieldErrors: { zip: "That ZIP is outside the service area." },
    };
  }
  const addressLine1 = input.addressLine1.trim();
  const city = input.city.trim();
  const zip = input.zip.trim();
  const duplicateSince = new Date(Date.now() - 15 * 60 * 1000);
  const recent = await prisma.order.findFirst({
    where: {
      clientId: actor.clientId,
      createdAt: { gte: duplicateSince },
      property: { addressLine1, city, zip, archivedAt: null },
    },
    select: { id: true },
  });
  if (recent) return { error: "A request for this address was already sent. Open that order instead of sending it again." as const };
  const totals = quoteTotals({
    packageCents: pkg.priceCents,
    travelFeeCents: travel.travelFeeCents,
    lines: addOns.map((addOn) => ({
      pricingMode: addOn.pricingMode,
      quantity: 1,
      unitPriceCents: addOn.pricingMode === "FIXED" ? addOn.priceCents : null,
    })),
  });
  const preferred = new Date(`${validated.preferredDate}T00:00:00.000Z`);
  const addressKey = normalizeAddressKey({ addressLine1, city, zip });
  const order = await prisma.$transaction(async (tx) => {
    const leadId = await leadIdForClient(tx, actor.clientId!);
    const existing = await tx.property.findMany({
      where: { clientId: actor.clientId!, archivedAt: null },
      select: { id: true, addressLine1: true, city: true, zip: true },
    });
    const reused = existing.find((property) => normalizeAddressKey(property) === addressKey);
    const property =
      reused ??
      (await tx.property.create({
        data: {
          clientId: actor.clientId!,
          leadId,
          addressLine1,
          city,
          zip,
          propertyType,
          state: "FL",
        },
      }));
    const created = await tx.order.create({
      data: {
        clientId: actor.clientId!,
        propertyId: property.id,
        status: "REQUESTED",
        subtotalCents: totals.subtotalCents,
        travelFeeCents: totals.travelFeeCents,
        totalCents: totals.totalCents,
        preferredDate: preferred,
        instructions: input.instructions?.trim() || null,
        items: {
          create: [
            {
              packageId: pkg.id,
              label: pkg.name,
              quantity: 1,
              unitPriceCents: pkg.priceCents,
            },
            ...addOns.map((addOn) => ({
              serviceId: addOn.id,
              label: addOn.name,
              quantity: 1,
              unitPriceCents: addOn.pricingMode === "QUOTE" ? null : addOn.priceCents,
            })),
          ],
        },
        bookings: {
          create: {
            status: "REQUESTED",
            durationMin: pkg.durationMin + addOns.length * 30,
            travelFeeCents: totals.travelFeeCents,
          },
        },
        history: {
          create: { toStatus: "REQUESTED", actorId: actor.id, note: "Booking requested from the portal.", clientVisible: true },
        },
      },
    });
    return { created, reusedProperty: Boolean(reused) };
  });
  await writeAudit({
    actorId: actor.id,
    action: "order.request",
    entityType: "Order",
    entityId: order.created.id,
    after: { totalCents: order.created.totalCents, travelMatched: travel.matched, areaName: travel.areaName, reusedProperty: order.reusedProperty },
  });
  return { id: order.created.id, travel, openQuotes: totals.openQuotes, reusedProperty: order.reusedProperty };
}

export async function setQuotePrices(actor: Actor, orderId: string, prices: Record<string, string>) {
  if (!can(actor, "orders.write")) throw new Error("Forbidden");
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: { include: { service: true, package: true } }, invoices: { include: { payments: true } } },
  });
  if (!order) return { error: "That order was not found." as const };
  const paid = order.invoices.some(
    (invoice) => invoice.amountPaidCents > 0 || invoice.payments.some((payment) => payment.status === "SUCCEEDED"),
  );
  if (paid) return { error: "This order already has a recorded payment." as const };
  const packageCents = order.items
    .filter((item) => item.packageId)
    .reduce((sum, item) => sum + (item.unitPriceCents ?? 0) * item.quantity, 0);
  const addOnLines: { pricingMode: "FIXED" | "QUOTE"; quantity: number; unitPriceCents: number | null }[] = [];
  const updates: { id: string; unitPriceCents: number | null }[] = [];
  for (const item of order.items) {
    if (item.packageId) continue;
    const mode = (item.service?.pricingMode ?? "FIXED") as "FIXED" | "QUOTE";
    let unit = item.unitPriceCents;
    if (mode === "QUOTE" && prices[item.id]?.trim()) {
      const cents = parseDollarsToCents(prices[item.id] ?? "");
      if (cents === null) return { error: `Enter a dollar amount for ${item.label}.` as const };
      unit = cents;
    }
    updates.push({ id: item.id, unitPriceCents: unit });
    addOnLines.push({ pricingMode: mode, quantity: item.quantity, unitPriceCents: unit });
  }
  const totals = quoteTotals({ packageCents, travelFeeCents: order.travelFeeCents, lines: addOnLines });
  await prisma.$transaction(async (tx) => {
    for (const update of updates) {
      await tx.orderItem.update({ where: { id: update.id }, data: { unitPriceCents: update.unitPriceCents } });
    }
    await tx.order.update({
      where: { id: orderId },
      data: { subtotalCents: totals.subtotalCents, totalCents: totals.totalCents },
    });
    await syncUnpaidInvoiceFromOrder(tx, orderId);
  });
  await writeAudit({
    actorId: actor.id,
    action: "order.quote",
    entityType: "Order",
    entityId: orderId,
    after: { totalCents: totals.totalCents, openQuotes: totals.openQuotes },
  });
  return { ok: true as const, openQuotes: totals.openQuotes };
}

export type OrderPriceInput =
  | { mode: "package"; packageId: string }
  | { mode: "custom"; label: string; amount: string }
  | { mode: "lines"; rows: { label: string; quantity: string; amount: string }[] };

/** Replaces the uninvoiced lines on an order with a package, one custom amount, or line items. */
export async function setOrderPrice(actor: Actor, propertyId: string, orderId: string, input: OrderPriceInput) {
  if (!can(actor, "orders.write")) throw new Error("Forbidden");
  const order = await prisma.order.findFirst({
    where: { id: orderId, propertyId },
    include: { invoices: { include: { payments: true } } },
  });
  if (!order) return { error: "That order was not found." as const };
  const lock = orderPriceLock(order.invoices);
  if (lock) return { error: lock };
  const resolved = await resolvePriceLines(input);
  if (!resolved.ok) return { error: resolved.error };
  const totals = orderPriceTotals({
    lines: resolved.lines,
    travelFeeCents: order.travelFeeCents,
    discountCents: order.discountCents,
  });
  if (!totals) return { error: "That total is too large." as const };
  await prisma.$transaction(async (tx) => {
    await tx.orderItem.deleteMany({ where: { orderId: order.id } });
    await tx.orderItem.createMany({
      data: resolved.lines.map((line) => ({
        orderId: order.id,
        packageId: line.packageId,
        label: line.label,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
      })),
    });
    await tx.order.update({
      where: { id: order.id },
      data: { subtotalCents: totals.subtotalCents, totalCents: totals.totalCents },
    });
    await syncUnpaidInvoiceFromOrder(tx, order.id);
  });
  await writeAudit({
    actorId: actor.id,
    action: "order.price",
    entityType: "Order",
    entityId: order.id,
    after: { totalCents: totals.totalCents, lines: resolved.lines.map((line) => line.label) },
  });
  return { ok: true as const, totalCents: totals.totalCents };
}

async function resolvePriceLines(input: OrderPriceInput): Promise<
  | { ok: true; lines: { label: string; quantity: number; unitPriceCents: number; packageId: string | null }[] }
  | { ok: false; error: string }
> {
  if (input.mode === "package") {
    const pkg = await prisma.package.findFirst({ where: { id: input.packageId, active: true } });
    if (!pkg) return { ok: false, error: "Choose an active package." };
    return { ok: true, lines: [{ label: pkg.name, quantity: 1, unitPriceCents: pkg.priceCents, packageId: pkg.id }] };
  }
  if (input.mode === "custom") {
    const parsed = parsePriceRows([{ label: input.label, quantity: "1", amount: input.amount }]);
    if (!parsed.ok) return parsed;
    return { ok: true, lines: parsed.lines.map((line) => ({ ...line, packageId: null })) };
  }
  const parsed = parsePriceRows(input.rows);
  if (!parsed.ok) return parsed;
  return { ok: true, lines: parsed.lines.map((line) => ({ ...line, packageId: null })) };
}

export async function changeOrderStatus(
  actor: Actor,
  orderId: string,
  toStatus: string,
  note: string,
  startLocal?: string,
  clientVisible = false,
) {
  if (!can(actor, "orders.write")) throw new Error("Forbidden");
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { bookings: true, items: { include: { service: true } } } });
  if (!order) return { error: "That order was not found." as const };
  const allowed = nextOrderStatuses(order.status as StatusName);
  if (!(allowed as readonly string[]).includes(toStatus)) {
    return { error: "That status change is not part of the order lifecycle." as const };
  }
  if (toStatus === "QUOTED") {
    const open = order.items.some((item) => item.service?.pricingMode === "QUOTE" && item.unitPriceCents === null);
    if (open) return { error: "Price every quote item before marking the order quoted." as const };
  }
  let startAt: Date | null = null;
  const openBooking = order.bookings.find((booking) => booking.status !== "CANCELLED" && !booking.cancelledAt);
  const durationMin = openBooking?.durationMin ?? 60;
  if (toStatus === "SCHEDULED") {
    startAt = startLocal ? zonedDateTime(startLocal) : null;
    if (!startAt) return { error: "Choose a start time in Orlando local time." as const };
    const [rules, blackouts] = await Promise.all([
      prisma.availabilityRule.findMany(),
      prisma.blackoutDate.findMany(),
    ]);
    const decision = slotDecision({
      start: startAt,
      durationMin,
      rules,
      blackouts: blackouts.map((blackout) => ({ date: blackout.date.toISOString().slice(0, 10) })),
    });
    if (!decision.ok) return { error: decision.reason };
  }
  await prisma.$transaction(async (tx) => {
    const preferred = startAt ? new Date(`${zonedParts(startAt).date}T00:00:00.000Z`) : undefined;
    await tx.order.update({
      where: { id: orderId },
      data: { status: toStatus as OrderStatus, ...(preferred ? { preferredDate: preferred } : {}) },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: order.status,
        toStatus: toStatus as OrderStatus,
        actorId: actor.id,
        note: note.trim() || null,
        clientVisible: Boolean(clientVisible && note.trim()),
      },
    });
    if (toStatus === "SCHEDULED" && startAt && !order.isMediaOnly) {
      const endAt = new Date(startAt.getTime() + durationMin * 60 * 1000);
      if (openBooking) {
        await tx.booking.update({
          where: { id: openBooking.id },
          data: { status: "SCHEDULED", startAt, endAt },
        });
      } else {
        await tx.booking.create({
          data: {
            orderId,
            status: "SCHEDULED",
            startAt,
            endAt,
            durationMin,
            travelFeeCents: order.travelFeeCents,
          },
        });
      }
    }
    if (toStatus === "CANCELLED") {
      await tx.booking.updateMany({ where: { orderId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: note || null } });
    }
  });
  await writeAudit({
    actorId: actor.id,
    action: "order.status",
    entityType: "Order",
    entityId: orderId,
    before: { status: order.status },
    after: { status: toStatus },
  });
  return { ok: true as const };
}

export async function rescheduleBooking(actor: Actor, bookingId: string, startLocal: string) {
  if (!can(actor, "orders.write")) throw new Error("Forbidden");
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { order: true } });
  if (!booking) return { error: "That appointment was not found." as const };
  const startAt = zonedDateTime(startLocal);
  if (!startAt) return { error: "Choose a start time in Orlando local time." as const };
  const [rules, blackouts] = await Promise.all([prisma.availabilityRule.findMany(), prisma.blackoutDate.findMany()]);
  const decision = slotDecision({
    start: startAt,
    durationMin: booking.durationMin,
    rules,
    blackouts: blackouts.map((blackout) => ({ date: blackout.date.toISOString().slice(0, 10) })),
  });
  if (!decision.ok) return { error: decision.reason };
  const endAt = new Date(startAt.getTime() + booking.durationMin * 60 * 1000);
  await prisma.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: booking.id }, data: { startAt, endAt, status: "SCHEDULED" } });
    await tx.orderStatusHistory.create({
      data: { orderId: booking.orderId, fromStatus: booking.order.status, toStatus: booking.order.status, actorId: actor.id, note: "Shoot time changed." },
    });
  });
  await writeAudit({
    actorId: actor.id,
    action: "booking.reschedule",
    entityType: "Booking",
    entityId: booking.id,
    before: { startAt: booking.startAt?.toISOString() ?? null },
    after: { startAt: startAt.toISOString() },
  });
  return { ok: true as const };
}

export async function portalOrderForClient(clientId: string, orderId: string) {
  return prisma.order.findFirst({
    where: { id: orderId, clientId, archivedAt: null, property: { archivedAt: null } },
    include: {
      property: true,
      items: true,
      history: { orderBy: { createdAt: "asc" } },
      bookings: {
        where: { cancelledAt: null },
        orderBy: { createdAt: "desc" },
        include: { photographer: { select: { name: true } } },
      },
      invoices: {
        where: { status: { not: "DRAFT" } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, number: true, status: true },
      },
      galleries: {
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true },
      },
    },
  });
}

export async function orderCalendarEvent(orderId: string, clientId?: string) {
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      clientId,
      archivedAt: null,
      property: { archivedAt: null },
    },
    include: { property: true, bookings: true },
  });
  return order;
}
