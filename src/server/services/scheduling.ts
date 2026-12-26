import "server-only";
import type { Actor } from "@/lib/actor";
import { calendarRange } from "@/lib/calendar";
import { can } from "@/lib/permissions";
import { prisma } from "@/server/db/prisma";
import { writeAudit } from "@/server/audit";

export { calendarRange };

export async function listCalendar(actor: Actor, view: string, anchor: Date) {
  if (!can(actor, "bookings.read")) throw new Error("Forbidden");
  const range = calendarRange(view, anchor);
  const bookings = await prisma.booking.findMany({
    where: {
      AND: [
        {
          OR: [
            { startAt: { gte: range.start, lt: range.end } },
            { startAt: null, order: { preferredDate: { gte: range.start, lt: range.end } } },
          ],
        },
        { order: { archivedAt: null, isMediaOnly: false, property: { archivedAt: null } } },
      ],
    },
    select: {
      id: true,
      startAt: true,
      orderId: true,
      photographer: { select: { id: true, name: true } },
      order: {
        select: {
          property: {
            select: {
              id: true,
              addressLine1: true,
              lead: { select: { firstName: true, lastName: true } },
            },
          },
          client: { select: { firstName: true, lastName: true } },
        },
      },
    },
    orderBy: { startAt: "asc" },
  });
  return { range, bookings };
}

export async function listAvailability(actor: Actor) {
  if (!can(actor, "bookings.read")) throw new Error("Forbidden");
  const [rules, blackouts] = await Promise.all([
    prisma.availabilityRule.findMany({ orderBy: [{ weekday: "asc" }, { startMin: "asc" }] }),
    prisma.blackoutDate.findMany({ orderBy: { date: "asc" } }),
  ]);
  return { rules, blackouts };
}

export async function addAvailabilityRule(actor: Actor, input: { weekday: number; startMin: number; endMin: number }) {
  if (!can(actor, "bookings.write")) throw new Error("Forbidden");
  if (input.weekday < 0 || input.weekday > 6 || input.startMin >= input.endMin) {
    return { error: "Choose a weekday and a start time before the end time." as const };
  }
  await prisma.availabilityRule.create({ data: input });
  return { ok: true as const };
}

export async function addBlackout(actor: Actor, input: { date: string; reason: string }) {
  if (!can(actor, "bookings.write")) throw new Error("Forbidden");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Choose a date." as const };
  const created = await prisma.blackoutDate.create({
    data: { date: new Date(`${input.date}T00:00:00.000Z`), reason: input.reason.trim() || null },
  });
  await writeAudit({
    actorId: actor.id,
    action: "blackout.create",
    entityType: "BlackoutDate",
    entityId: created.id,
    after: { date: input.date, reason: input.reason.trim() || null },
  });
  return { ok: true as const };
}

function parseMinutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export async function updateAvailabilityRule(
  actor: Actor,
  input: { id: string; weekday: number; startMin: number; endMin: number },
) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  if (input.weekday < 0 || input.weekday > 6 || input.startMin >= input.endMin) {
    return { error: "Choose a weekday and a start time before the end time." as const };
  }
  const before = await prisma.availabilityRule.findUnique({ where: { id: input.id } });
  if (!before) return { error: "Those hours were not found." as const };
  await prisma.availabilityRule.update({
    where: { id: input.id },
    data: { weekday: input.weekday, startMin: input.startMin, endMin: input.endMin },
  });
  await writeAudit({
    actorId: actor.id,
    action: "availability.update",
    entityType: "AvailabilityRule",
    entityId: input.id,
    before: { weekday: before.weekday, startMin: before.startMin, endMin: before.endMin },
    after: { weekday: input.weekday, startMin: input.startMin, endMin: input.endMin },
  });
  return { ok: true as const };
}

export async function deleteAvailabilityRule(actor: Actor, id: string) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  const before = await prisma.availabilityRule.findUnique({ where: { id } });
  if (!before) return { error: "Those hours were not found." as const };
  await prisma.availabilityRule.delete({ where: { id } });
  await writeAudit({
    actorId: actor.id,
    action: "availability.delete",
    entityType: "AvailabilityRule",
    entityId: id,
    before: { weekday: before.weekday, startMin: before.startMin, endMin: before.endMin },
  });
  return { ok: true as const };
}

export async function updateBlackout(actor: Actor, input: { id: string; date: string; reason: string }) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Choose a date." as const };
  const before = await prisma.blackoutDate.findUnique({ where: { id: input.id } });
  if (!before) return { error: "That blackout was not found." as const };
  await prisma.blackoutDate.update({
    where: { id: input.id },
    data: { date: new Date(`${input.date}T00:00:00.000Z`), reason: input.reason.trim() || null },
  });
  await writeAudit({
    actorId: actor.id,
    action: "blackout.update",
    entityType: "BlackoutDate",
    entityId: input.id,
    before: { date: before.date.toISOString().slice(0, 10), reason: before.reason },
    after: { date: input.date, reason: input.reason.trim() || null },
  });
  return { ok: true as const };
}

export async function deleteBlackout(actor: Actor, id: string) {
  if (!can(actor, "settings.manage")) throw new Error("Forbidden");
  const before = await prisma.blackoutDate.findUnique({ where: { id } });
  if (!before) return { error: "That blackout was not found." as const };
  await prisma.blackoutDate.delete({ where: { id } });
  await writeAudit({
    actorId: actor.id,
    action: "blackout.delete",
    entityType: "BlackoutDate",
    entityId: id,
    before: { date: before.date.toISOString().slice(0, 10), reason: before.reason },
  });
  return { ok: true as const };
}

export { parseMinutes };
