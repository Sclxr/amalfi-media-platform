import "server-only";
import type { Actor } from "@/lib/actor";
import { can } from "@/lib/permissions";
import { prisma } from "@/server/db/prisma";

export type SearchHit = {
  id: string;
  kind: "realtor" | "listing" | "invoice" | "order";
  title: string;
  detail: string;
  href: string;
};

export async function searchRecords(actor: Actor, rawQuery: string): Promise<SearchHit[]> {
  const q = rawQuery.trim();
  if (q.length < 2) return [];
  const hits: SearchHit[] = [];
  const tokens = q.split(/\s+/).filter((token) => token.length >= 2);

  if (can(actor, "crm.read")) {
    const realtors = await prisma.lead.findMany({
      where: {
        deletedAt: null,
        OR: [
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q, mode: "insensitive" } },
          ...(tokens.length > 1
            ? [
                {
                  AND: tokens.map((token) => ({
                    OR: [
                      { firstName: { contains: token, mode: "insensitive" as const } },
                      { lastName: { contains: token, mode: "insensitive" as const } },
                    ],
                  })),
                },
              ]
            : []),
        ],
      },
      take: 6,
      orderBy: { updatedAt: "desc" },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    for (const realtor of realtors) {
      const name = `${realtor.firstName ?? ""} ${realtor.lastName ?? ""}`.trim() || "Realtor";
      hits.push({
        id: realtor.id,
        kind: "realtor",
        title: name,
        detail: realtor.email ?? "Realtor",
        href: `/admin/crm/leads/${realtor.id}`,
      });
    }
  }

  if (can(actor, "orders.read")) {
    const listings = await prisma.property.findMany({
      where: {
        archivedAt: null,
        OR: [
          { addressLine1: { contains: q, mode: "insensitive" } },
          { city: { contains: q, mode: "insensitive" } },
          { zip: { contains: q } },
        ],
      },
      take: 6,
      orderBy: { createdAt: "desc" },
      select: { id: true, addressLine1: true, city: true, zip: true },
    });
    for (const listing of listings) {
      hits.push({
        id: listing.id,
        kind: "listing",
        title: listing.addressLine1,
        detail: `${listing.city} ${listing.zip}`,
        href: `/admin/listings/${listing.id}`,
      });
    }

    const orderNumber = Number(q.replace(/^#/, ""));
    const orders = await prisma.order.findMany({
      where: {
        archivedAt: null,
        property: { archivedAt: null },
        OR: [
          ...(Number.isInteger(orderNumber) && orderNumber > 0 ? [{ number: orderNumber }] : []),
          { property: { addressLine1: { contains: q, mode: "insensitive" } } },
        ],
      },
      take: 6,
      orderBy: { updatedAt: "desc" },
      select: { id: true, number: true, property: { select: { id: true, addressLine1: true } } },
    });
    for (const order of orders) {
      hits.push({
        id: order.id,
        kind: "order",
        title: `Order ${order.number}`,
        detail: order.property.addressLine1,
        href: `/admin/listings/${order.property.id}?tab=billing&shoot=${order.id}`,
      });
    }
  }

  if (can(actor, "billing.read")) {
    const invoices = await prisma.invoice.findMany({
      where: {
        OR: [
          { number: { contains: q, mode: "insensitive" } },
          { client: { firstName: { contains: q, mode: "insensitive" } } },
          { client: { lastName: { contains: q, mode: "insensitive" } } },
          { order: { property: { addressLine1: { contains: q, mode: "insensitive" } } } },
        ],
      },
      take: 6,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        number: true,
        status: true,
        order: { select: { property: { select: { id: true, addressLine1: true } } } },
        client: { select: { firstName: true, lastName: true } },
      },
    });
    for (const invoice of invoices) {
      const property = invoice.order?.property;
      hits.push({
        id: invoice.id,
        kind: "invoice",
        title: invoice.number,
        detail: property?.addressLine1 ?? `${invoice.client.firstName ?? ""} ${invoice.client.lastName ?? ""}`.trim(),
        href: property ? `/admin/listings/${property.id}?tab=billing` : `/admin/billing/${invoice.id}`,
      });
    }
  }

  return hits;
}
