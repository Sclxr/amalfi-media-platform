import "server-only";
import type { Actor } from "@/lib/actor";
import { calendarRange } from "@/lib/calendar";
import { can } from "@/lib/permissions";
import { prisma } from "@/server/db/prisma";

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
        { order: { archivedAt: null, property: { archivedAt: null } } },
      ],
    },
    select: {
      id: true,
      startAt: true,
      orderId: true,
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
  await prisma.blackoutDate.create({
    data: { date: new Date(`${input.date}T00:00:00.000Z`), reason: input.reason.trim() || null },
  });
  return { ok: true as const };
}
