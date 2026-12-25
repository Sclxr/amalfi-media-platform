import "server-only";
import type { Prisma } from "@prisma/client";

const SYNCABLE = new Set(["DRAFT", "OPEN"]);

/** Rewrites unpaid draft/open invoice lines from the current order. Paid invoices are left unchanged. */
export async function syncUnpaidInvoiceFromOrder(tx: Prisma.TransactionClient, orderId: string) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      items: { orderBy: { id: "asc" } },
      invoices: { include: { payments: true, lineItems: true } },
    },
  });
  if (!order) return { synced: false as const, reason: "missing" as const };

  const live = order.invoices.filter((invoice) => invoice.status !== "VOID");
  if (live.length === 0) return { synced: false as const, reason: "none" as const };

  const invoice = [...live].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0]!;
  const paid =
    invoice.amountPaidCents > 0 ||
    invoice.payments.some((payment) => payment.status === "SUCCEEDED") ||
    invoice.status === "PAID" ||
    invoice.status === "PARTIALLY_PAID" ||
    invoice.status === "PARTIALLY_REFUNDED" ||
    invoice.status === "REFUNDED";
  if (paid || !SYNCABLE.has(invoice.status)) {
    return { synced: false as const, reason: "locked" as const };
  }
  if (order.items.some((item) => item.unitPriceCents === null)) {
    return { synced: false as const, reason: "unpriced" as const };
  }

  const lines = [
    ...order.items.map((item, index) => ({
      description: item.label,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents ?? 0,
      totalCents: (item.unitPriceCents ?? 0) * item.quantity,
      sortOrder: index,
    })),
    ...(order.travelFeeCents > 0
      ? [
          {
            description: "Travel",
            quantity: 1,
            unitPriceCents: order.travelFeeCents,
            totalCents: order.travelFeeCents,
            sortOrder: order.items.length,
          },
        ]
      : []),
  ];

  await tx.invoiceLineItem.deleteMany({ where: { invoiceId: invoice.id } });
  if (lines.length > 0) {
    await tx.invoiceLineItem.createMany({
      data: lines.map((line) => ({ ...line, invoiceId: invoice.id })),
    });
  }
  await tx.invoice.update({
    where: { id: invoice.id },
    data: {
      subtotalCents: order.subtotalCents,
      totalCents: order.totalCents,
    },
  });
  return { synced: true as const, invoiceId: invoice.id, totalCents: order.totalCents };
}
