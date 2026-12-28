import "server-only";
import type { Actor } from "@/lib/actor";
import { prisma } from "@/server/db/prisma";

export function clientScope(actor: Actor) {
  if (actor.role !== "CLIENT" || !actor.clientId) {
    throw new Error("Client data requires a client profile on the signed-in user.");
  }
  const clientId = actor.clientId;
  return {
    orders: {
      list: () =>
        prisma.order.findMany({
          where: { clientId, archivedAt: null, property: { archivedAt: null } },
          orderBy: { createdAt: "desc" },
          include: { property: true },
        }),
      get: (id: string) =>
        prisma.order.findFirst({
          where: { id, clientId, archivedAt: null, property: { archivedAt: null } },
        }),
      updateInstructions: (id: string, instructions: string) =>
        prisma.order.updateMany({ where: { id, clientId }, data: { instructions } }),
    },
    invoices: {
      list: () =>
        prisma.invoice.findMany({
          where: { clientId, status: { not: "DRAFT" } },
          orderBy: { createdAt: "desc" },
          include: { order: { include: { property: { select: { addressLine1: true } } } } },
        }),
      get: (id: string) => prisma.invoice.findFirst({ where: { id, clientId, status: { not: "DRAFT" } } }),
    },
    galleries: {
      list: () =>
        prisma.gallery.findMany({
          where: { clientId, status: "PUBLISHED", property: { archivedAt: null }, order: { archivedAt: null } },
          orderBy: { createdAt: "desc" },
          include: {
            property: { select: { addressLine1: true, city: true, state: true } },
            assets: { where: { status: "READY" }, orderBy: { sortOrder: "asc" }, take: 1, select: { id: true } },
          },
        }),
      get: (id: string) =>
        prisma.gallery.findFirst({
          where: { id, clientId, status: "PUBLISHED", property: { archivedAt: null }, order: { archivedAt: null } },
        }),
    },
    properties: {
      list: () => prisma.property.findMany({ where: { clientId, archivedAt: null }, orderBy: { createdAt: "desc" } }),
      get: (id: string) => prisma.property.findFirst({ where: { id, clientId } }),
    },
  };
}
