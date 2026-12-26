import "server-only";
import type { Actor } from "@/lib/actor";
import { can, parseRole, PERMISSIONS, ROLE_PERMISSIONS, type Permission, type Role } from "@/lib/permissions";
import { prisma } from "@/server/db/prisma";
import { writeAudit } from "@/server/audit";
import { pageWindow, parsePage, parsePageSize, toPageResult } from "@/lib/pagination";

export async function listStaff(actor: Actor) {
  if (!can(actor, "users.manage")) throw new Error("Forbidden");
  const users = await prisma.user.findMany({
    where: { role: { in: ["ADMIN", "STAFF"] } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    include: { permissions: true },
  });
  return users.map((user) => {
    const role = parseRole(user.role);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role,
      disabledAt: user.disabledAt,
      lastLoginAt: user.lastLoginAt,
      rolePermissions: ROLE_PERMISSIONS[role],
      overrides: user.permissions.map((row) => ({ key: row.permissionKey, granted: row.granted })),
    };
  });
}

export async function updateStaffRole(actor: Actor, userId: string, roleValue: string) {
  if (!can(actor, "users.manage")) throw new Error("Forbidden");
  if (roleValue !== "ADMIN" && roleValue !== "STAFF") return { error: "Choose admin or staff." as const };
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || (user.role !== "ADMIN" && user.role !== "STAFF")) return { error: "That staff account was not found." as const };
  if (user.role === "ADMIN" && roleValue === "STAFF") {
    const admins = await prisma.user.count({ where: { role: "ADMIN", disabledAt: null } });
    if (admins <= 1) return { error: "Keep at least one admin account." as const };
  }
  await prisma.user.update({ where: { id: userId }, data: { role: roleValue } });
  await writeAudit({
    actorId: actor.id,
    action: "staff.role",
    entityType: "User",
    entityId: userId,
    before: { role: user.role },
    after: { role: roleValue },
  });
  return { ok: true as const };
}

export async function setStaffPermission(actor: Actor, userId: string, permissionKey: string, granted: boolean | null) {
  if (!can(actor, "users.manage")) throw new Error("Forbidden");
  if (!PERMISSIONS.some((item) => item.key === permissionKey)) return { error: "That permission is not recognized." as const };
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || (user.role !== "ADMIN" && user.role !== "STAFF")) return { error: "That staff account was not found." as const };
  if (granted === null) {
    await prisma.userPermission.deleteMany({ where: { userId, permissionKey } });
  } else {
    await prisma.userPermission.upsert({
      where: { userId_permissionKey: { userId, permissionKey } },
      create: { userId, permissionKey, granted },
      update: { granted },
    });
  }
  await writeAudit({
    actorId: actor.id,
    action: "staff.permission",
    entityType: "User",
    entityId: userId,
    after: { permissionKey, granted },
  });
  return { ok: true as const };
}

export async function listAuditLogs(
  actor: Actor,
  query: { q?: string; action?: string; page?: string | number; pageSize?: string | number } = {},
) {
  if (!can(actor, "audit.read")) throw new Error("Forbidden");
  const q = query.q?.trim();
  const action = query.action?.trim();
  const where = {
    ...(action ? { action: { contains: action, mode: "insensitive" as const } } : {}),
    ...(q
      ? {
          OR: [
            { action: { contains: q, mode: "insensitive" as const } },
            { entityType: { contains: q, mode: "insensitive" as const } },
            { entityId: { contains: q, mode: "insensitive" as const } },
            { actor: { name: { contains: q, mode: "insensitive" as const } } },
            { actor: { email: { contains: q, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };
  const window = pageWindow(parsePage(query.page), parsePageSize(query.pageSize));
  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: window.skip,
      take: window.take,
      include: { actor: { select: { name: true, email: true } } },
    }),
  ]);
  return toPageResult(items, total, window.page, window.pageSize);
}

export async function listPhotographers(actor: Actor) {
  if (!can(actor, "bookings.read") && !can(actor, "orders.read")) throw new Error("Forbidden");
  return prisma.user.findMany({
    where: { role: { in: ["ADMIN", "STAFF"] }, disabledAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true, role: true },
  });
}

export async function assignPhotographer(actor: Actor, bookingId: string, photographerId: string | null) {
  if (!can(actor, "bookings.write")) throw new Error("Forbidden");
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { order: { select: { isMediaOnly: true, propertyId: true } } },
  });
  if (!booking) return { error: "That appointment was not found." as const };
  if (booking.order.isMediaOnly) return { error: "A media-only order does not take a photographer." as const };
  if (photographerId) {
    const photographer = await prisma.user.findFirst({
      where: { id: photographerId, role: { in: ["ADMIN", "STAFF"] }, disabledAt: null },
    });
    if (!photographer) return { error: "Choose a staff photographer." as const };
  }
  await prisma.booking.update({
    where: { id: bookingId },
    data: { photographerId },
  });
  await writeAudit({
    actorId: actor.id,
    action: photographerId ? "booking.photographer.assign" : "booking.photographer.unassign",
    entityType: "Booking",
    entityId: bookingId,
    before: { photographerId: booking.photographerId },
    after: { photographerId },
  });
  return { ok: true as const, propertyId: booking.order.propertyId };
}

export type { Permission, Role };
