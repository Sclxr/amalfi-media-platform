import "server-only";
import type { Actor } from "@/lib/actor";
import { parseDollarsToCents } from "@/lib/money";
import { can } from "@/lib/permissions";
import type { z } from "zod";
import type {
  areaCreateSchema,
  areaUpdateSchema,
  packageCreateSchema,
  packageUpdateSchema,
  serviceCreateSchema,
  serviceUpdateSchema,
} from "@/schemas/catalog";
import { prisma } from "@/server/db/prisma";

function slugify(name: string) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return slug || "item";
}

async function uniqueSlug(kind: "package" | "service", name: string) {
  const base = slugify(name);
  for (let index = 0; index < 20; index += 1) {
    const slug = index === 0 ? base : `${base}-${index + 1}`;
    const existing =
      kind === "package"
        ? await prisma.package.findUnique({ where: { slug }, select: { id: true } })
        : await prisma.service.findUnique({ where: { slug }, select: { id: true } });
    if (!existing) return slug;
  }
  return `${base}-${Date.now()}`;
}

export async function listActivePackages(actor: Actor) {
  if (!can(actor, "orders.read")) throw new Error("Forbidden");
  return prisma.package.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, priceCents: true, slug: true },
  });
}

export async function getCatalog() {
  const [packages, services, areas] = await Promise.all([
    prisma.package.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { services: { include: { service: true } }, addOns: { include: { service: true } } },
    }),
    prisma.service.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.serviceArea.findMany({ orderBy: { name: "asc" } }),
  ]);
  return { packages, services, areas };
}

export async function updatePackage(actor: Actor, input: z.infer<typeof packageUpdateSchema>) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  const priceCents = parseDollarsToCents(input.price);
  if (priceCents === null) return { error: "Enter a price like 120.00." as const };
  const maxSqft = input.maxSqft ? Number(input.maxSqft) : null;
  if (input.maxSqft && (!Number.isInteger(maxSqft) || (maxSqft ?? 0) < 0)) {
    return { error: "Square footage must be a whole number." as const };
  }
  const before = await prisma.package.findUnique({ where: { id: input.id } });
  if (!before) return { error: "Package not found." as const };
  await prisma.$transaction(async (tx) => {
    await tx.package.update({
      where: { id: input.id },
      data: {
        name: input.name,
        description: input.description || null,
        priceCents,
        durationMin: input.durationMin,
        maxSqft,
        active: input.active === "true",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "package.update",
        entityType: "Package",
        entityId: input.id,
        before: { priceCents: before.priceCents, active: before.active },
        after: { priceCents, active: input.active === "true" },
      },
    });
  });
  return { id: input.id };
}

export async function updateService(actor: Actor, input: z.infer<typeof serviceUpdateSchema>) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  const priceCents = input.price ? parseDollarsToCents(input.price) : null;
  if (input.pricingMode === "FIXED" && priceCents === null) {
    return { error: "A fixed-price add-on needs a price, or switch it to quote." as const };
  }
  if (input.price && priceCents === null) return { error: "Enter a price like 75.00." as const };
  const before = await prisma.service.findUnique({ where: { id: input.id } });
  if (!before) return { error: "Service not found." as const };
  await prisma.$transaction(async (tx) => {
    await tx.service.update({
      where: { id: input.id },
      data: {
        name: input.name,
        pricingMode: input.pricingMode,
        priceCents: input.pricingMode === "QUOTE" ? null : priceCents,
        active: input.active === "true",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "service.update",
        entityType: "Service",
        entityId: input.id,
        before: { priceCents: before.priceCents, pricingMode: before.pricingMode },
        after: { priceCents, pricingMode: input.pricingMode },
      },
    });
  });
  return { id: input.id };
}

export async function updateServiceArea(actor: Actor, input: z.infer<typeof areaUpdateSchema>) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  const travelFeeCents = parseDollarsToCents(input.travelFee);
  if (travelFeeCents === null) return { error: "Enter a travel fee like 0.00 or 45.00." as const };
  const before = await prisma.serviceArea.findUnique({ where: { id: input.id } });
  if (!before) return { error: "Service area not found." as const };
  const zipCodes = input.zipCodes
    .split(/[\s,]+/)
    .map((zip) => zip.trim())
    .filter(Boolean);
  await prisma.$transaction(async (tx) => {
    await tx.serviceArea.update({
      where: { id: input.id },
      data: {
        name: input.name,
        zipCodes,
        travelFeeCents,
        active: input.active === "true",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "serviceArea.update",
        entityType: "ServiceArea",
        entityId: input.id,
        before: { travelFeeCents: before.travelFeeCents },
        after: { travelFeeCents },
      },
    });
  });
  return { id: input.id };
}

export async function createPackage(actor: Actor, input: z.infer<typeof packageCreateSchema>) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  const priceCents = parseDollarsToCents(input.price);
  if (priceCents === null) return { error: "Enter a price like 120.00." as const };
  const maxSqft = input.maxSqft ? Number(input.maxSqft) : null;
  if (input.maxSqft && (!Number.isInteger(maxSqft) || (maxSqft ?? 0) < 0)) {
    return { error: "Square footage must be a whole number." as const };
  }
  const slug = await uniqueSlug("package", input.name);
  const last = await prisma.package.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.package.create({
    data: {
      name: input.name,
      slug,
      description: input.description || null,
      priceCents,
      durationMin: input.durationMin,
      maxSqft,
      active: input.active === "true",
      sortOrder: (last._max.sortOrder ?? 0) + 1,
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "package.create",
      entityType: "Package",
      entityId: created.id,
      after: { name: created.name, priceCents, active: created.active },
    },
  });
  return { id: created.id };
}

export async function createService(actor: Actor, input: z.infer<typeof serviceCreateSchema>) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  const priceCents = input.price ? parseDollarsToCents(input.price) : null;
  if (input.pricingMode === "FIXED" && priceCents === null) {
    return { error: "A fixed-price add-on needs a price, or switch it to quote." as const };
  }
  if (input.price && priceCents === null) return { error: "Enter a price like 75.00." as const };
  const slug = await uniqueSlug("service", input.name);
  const last = await prisma.service.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.service.create({
    data: {
      name: input.name,
      slug,
      kind: "OTHER",
      pricingMode: input.pricingMode,
      priceCents: input.pricingMode === "QUOTE" ? null : priceCents,
      durationMin: 30,
      isAddOn: true,
      active: input.active === "true",
      sortOrder: (last._max.sortOrder ?? 0) + 1,
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "service.create",
      entityType: "Service",
      entityId: created.id,
      after: { name: created.name, pricingMode: created.pricingMode, priceCents: created.priceCents },
    },
  });
  return { id: created.id };
}

export async function createServiceArea(actor: Actor, input: z.infer<typeof areaCreateSchema>) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  const travelFeeCents = parseDollarsToCents(input.travelFee);
  if (travelFeeCents === null) return { error: "Enter a travel fee like 0.00 or 45.00." as const };
  const zipCodes = input.zipCodes
    .split(/[\s,]+/)
    .map((zip) => zip.trim())
    .filter(Boolean);
  const created = await prisma.serviceArea.create({
    data: {
      name: input.name,
      zipCodes,
      travelFeeCents,
      active: input.active === "true",
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId: actor.id,
      action: "serviceArea.create",
      entityType: "ServiceArea",
      entityId: created.id,
      after: { name: created.name, travelFeeCents },
    },
  });
  return { id: created.id };
}
