import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { dateInputToUtc, formatDate } from "@/lib/dates";
import { createTask, logLeadActivity } from "@/server/services/outreach";

const prisma = new PrismaClient();
const stamp = `phase4-${Date.now()}`;

function actor(id: string) {
  return {
    id,
    email: `${stamp}-admin@example.com`,
    name: "Phase4 Admin",
    role: "ADMIN" as const,
    clientId: null,
    permissions: new Set(ROLE_PERMISSIONS.ADMIN),
  };
}

describe("phase 4 activity and follow-up dates", () => {
  let adminId = "";
  let leadId = "";

  beforeAll(async () => {
    const admin = await prisma.user.create({
      data: { name: "Phase4 Admin", email: `${stamp}-admin@example.com`, role: "ADMIN" },
    });
    adminId = admin.id;
    const lead = await prisma.lead.create({
      data: { firstName: "Phase", lastName: stamp, email: `${stamp}@example.com`, emailNormalized: `${stamp}@example.com` },
    });
    leadId = lead.id;
  });

  afterAll(async () => {
    await prisma.reminder.deleteMany({ where: { leadId } });
    await prisma.leadActivity.deleteMany({ where: { leadId } });
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.lead.deleteMany({ where: { id: leadId } });
    await prisma.user.deleteMany({ where: { id: adminId } });
    await prisma.$disconnect();
  });

  it("rejects an empty activity summary", async () => {
    const result = await logLeadActivity(actor(adminId), leadId, { type: "NOTE", summary: "   " });
    expect(result).toEqual({ error: "Enter what happened before saving the activity." });
    expect(await prisma.leadActivity.count({ where: { leadId } })).toBe(0);
  });

  it("stores a follow-up due date on the chosen Eastern day", async () => {
    const dueAt = dateInputToUtc("2026-03-09");
    if (!dueAt) throw new Error("Expected a stored date.");
    const task = await createTask(actor(adminId), { leadId, note: `Call ${stamp}`, dueAt });
    expect(formatDate(task.dueAt)).toBe("Mar 9, 2026");
    expect(task.dueAt.toISOString()).toBe("2026-03-09T17:00:00.000Z");
  });
});
