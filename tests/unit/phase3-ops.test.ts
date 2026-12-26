import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { nextOrderStatuses } from "@/lib/order-status";
import { isGalleryPhoto, GALLERY_PHOTO_ONLY_COPY } from "@/lib/gallery-media";
import { openSecret, sealSecret } from "@/lib/secret-box";
import { canMarkOrderDelivered } from "@/lib/listing";
import {
  addAvailabilityRule,
  addBlackout,
  deleteAvailabilityRule,
  deleteBlackout,
  updateAvailabilityRule,
  updateBlackout,
} from "@/server/services/scheduling";
import { createPackage, createService, createServiceArea } from "@/server/services/catalog";
import { createListingInvite } from "@/server/services/invites";
import { listFollowUpQueue } from "@/server/services/outreach";
import { prepareListingGallery } from "@/server/services/galleries";

const prisma = new PrismaClient();
const stamp = `phase3-${Date.now()}`;

function actor(role: "ADMIN" | "STAFF", id: string, email: string, name = role) {
  return {
    id,
    email,
    name,
    role,
    clientId: null,
    permissions: new Set(ROLE_PERMISSIONS[role]),
  };
}

describe("phase 3 order lifecycle", () => {
  it("lets editing move to ready for delivery and still to delivered", () => {
    expect(nextOrderStatuses("EDITING")).toEqual(["READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"]);
    expect(nextOrderStatuses("READY_FOR_DELIVERY")).toContain("DELIVERED");
    expect(canMarkOrderDelivered("EDITING")).toBe(true);
    expect(canMarkOrderDelivered("READY_FOR_DELIVERY")).toBe(true);
  });
});

describe("phase 3 photo-only gallery", () => {
  it("accepts photos and rejects video and documents", () => {
    expect(isGalleryPhoto({ mimeType: "image/png", fileName: "front.png" })).toBe(true);
    expect(isGalleryPhoto({ mimeType: "video/mp4", fileName: "tour.mp4" })).toBe(false);
    expect(isGalleryPhoto({ mimeType: "application/pdf", fileName: "floor.pdf" })).toBe(false);
    expect(GALLERY_PHOTO_ONLY_COPY).toMatch(/photos only/i);
  });
});

describe("phase 3 secret box", () => {
  it("round-trips an invite token", () => {
    const sealed = sealSecret("invite-token", "test-only-encryption-key-32chars!");
    expect(openSecret(sealed, "test-only-encryption-key-32chars!")).toBe("invite-token");
    expect(openSecret(sealed, "wrong-key-wrong-key-wrong-key-12")).toBeNull();
  });
});

describe("phase 3 services", () => {
  let adminId = "";
  let staffId = "";
  let otherStaffId = "";

  beforeAll(async () => {
    const admin = await prisma.user.create({ data: { name: "Phase3 Admin", email: `${stamp}-admin@example.com`, role: "ADMIN" } });
    const staff = await prisma.user.create({ data: { name: "Phase3 Staff", email: `${stamp}-staff@example.com`, role: "STAFF" } });
    const other = await prisma.user.create({ data: { name: "Phase3 Other", email: `${stamp}-other@example.com`, role: "STAFF" } });
    adminId = admin.id;
    staffId = staff.id;
    otherStaffId = other.id;
  });

  afterAll(async () => {
    await prisma.reminder.deleteMany({ where: { userId: { in: [adminId, staffId, otherStaffId] } } });
    await prisma.listingInvite.deleteMany({ where: { property: { addressLine1: { startsWith: stamp } } } });
    await prisma.gallery.deleteMany({ where: { property: { addressLine1: { startsWith: stamp } } } });
    await prisma.order.deleteMany({ where: { property: { addressLine1: { startsWith: stamp } } } });
    await prisma.property.deleteMany({ where: { addressLine1: { startsWith: stamp } } });
    await prisma.client.deleteMany({ where: { email: { startsWith: stamp } } });
    await prisma.package.deleteMany({ where: { name: { startsWith: stamp } } });
    await prisma.service.deleteMany({ where: { name: { startsWith: stamp } } });
    await prisma.serviceArea.deleteMany({ where: { name: { startsWith: stamp } } });
    await prisma.availabilityRule.deleteMany({ where: { weekday: 0, startMin: 8 * 60 } });
    await prisma.blackoutDate.deleteMany({ where: { reason: stamp } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: [adminId, staffId, otherStaffId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, staffId, otherStaffId] } } });
    await prisma.$disconnect();
  });

  it("edits and deletes availability hours and blackouts", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    expect(await addAvailabilityRule(admin, { weekday: 0, startMin: 8 * 60, endMin: 12 * 60 })).toEqual({ ok: true });
    const rule = await prisma.availabilityRule.findFirst({ where: { weekday: 0, startMin: 8 * 60 } });
    expect(rule).toBeTruthy();
    expect(await updateAvailabilityRule(admin, { id: rule!.id, weekday: 0, startMin: 10 * 60, endMin: 14 * 60 })).toEqual({ ok: true });
    expect((await prisma.availabilityRule.findUnique({ where: { id: rule!.id } }))?.startMin).toBe(10 * 60);
    expect(await deleteAvailabilityRule(admin, rule!.id)).toEqual({ ok: true });
    expect(await prisma.availabilityRule.findUnique({ where: { id: rule!.id } })).toBeNull();

    expect(await addBlackout(admin, { date: "2027-01-15", reason: stamp })).toEqual({ ok: true });
    const blackout = await prisma.blackoutDate.findFirst({ where: { reason: stamp } });
    expect(blackout).toBeTruthy();
    expect(await updateBlackout(admin, { id: blackout!.id, date: "2027-01-16", reason: stamp })).toEqual({ ok: true });
    expect(await deleteBlackout(admin, blackout!.id)).toEqual({ ok: true });
    await expect(deleteBlackout(actor("STAFF", staffId, `${stamp}-staff@example.com`), blackout!.id)).rejects.toThrow("Forbidden");
  });

  it("creates a package, add-on, and travel zone", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    const pack = await createPackage(admin, {
      name: `${stamp} twilight`,
      description: "Evening",
      price: "240.00",
      durationMin: 90,
      maxSqft: "",
      active: "true",
    });
    expect(pack).toHaveProperty("id");
    const addOn = await createService(admin, { name: `${stamp} drone`, pricingMode: "FIXED", price: "75.00", active: "true" });
    expect(addOn).toHaveProperty("id");
    const area = await createServiceArea(admin, { name: `${stamp} zone`, zipCodes: "32801", travelFee: "15.00", active: "true" });
    expect(area).toHaveProperty("id");
    await expect(
      createPackage(actor("STAFF", staffId, `${stamp}-staff@example.com`), {
        name: `${stamp} blocked`,
        description: "",
        price: "10.00",
        durationMin: 60,
        maxSqft: "",
        active: "true",
      }),
    ).rejects.toThrow("Forbidden");
  });

  it("reuses an unused invite until a new one is forced", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    const client = await prisma.client.create({ data: { firstName: "Phase", lastName: "Invite", email: `${stamp}-invite@example.com` } });
    const property = await prisma.property.create({
      data: { clientId: client.id, addressLine1: `${stamp} Invite`, city: "Orlando", zip: "32801", propertyType: "SINGLE_FAMILY" },
    });
    const first = await createListingInvite(admin, property.id);
    const second = await createListingInvite(admin, property.id);
    expect(first).toHaveProperty("url");
    expect(second).toMatchObject({ url: "url" in first ? first.url : "", reused: true });
    const third = await createListingInvite(admin, property.id, { forceNew: true });
    expect(third).toHaveProperty("url");
    if ("url" in first && "url" in third) expect(third.url).not.toBe(first.url);
    expect(await prisma.listingInvite.count({ where: { propertyId: property.id, usedAt: null, expiresAt: { gt: new Date() } } })).toBe(1);
  });

  it("creates a media-only order that is not a schedulable shoot", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    const client = await prisma.client.create({ data: { firstName: "Phase", lastName: "Media", email: `${stamp}-media@example.com` } });
    const property = await prisma.property.create({
      data: { clientId: client.id, addressLine1: `${stamp} Media`, city: "Orlando", zip: "32801", propertyType: "SINGLE_FAMILY" },
    });
    const prepared = await prepareListingGallery(admin, property.id, { createOrder: true });
    expect(prepared).toHaveProperty("id");
    const order = await prisma.order.findFirst({ where: { propertyId: property.id } });
    expect(order?.isMediaOnly).toBe(true);
    expect(await prisma.booking.count({ where: { orderId: order!.id } })).toBe(0);
  });

  it("scopes tasks to the signed-in user unless an admin asks for everyone", async () => {
    const admin = actor("ADMIN", adminId, `${stamp}-admin@example.com`);
    const staff = actor("STAFF", staffId, `${stamp}-staff@example.com`);
    await prisma.reminder.create({ data: { userId: staffId, dueAt: new Date(), note: `${stamp} staff task` } });
    await prisma.reminder.create({ data: { userId: otherStaffId, dueAt: new Date(), note: `${stamp} other task` } });
    const mine = await listFollowUpQueue(staff);
    expect(mine.tasks.some((task) => task.note === `${stamp} staff task`)).toBe(true);
    expect(mine.tasks.some((task) => task.note === `${stamp} other task`)).toBe(false);
    const adminMine = await listFollowUpQueue(admin, { owner: "mine" });
    expect(adminMine.tasks.some((task) => task.note === `${stamp} staff task`)).toBe(false);
    const all = await listFollowUpQueue(admin, { owner: "all" });
    expect(all.tasks.some((task) => task.note === `${stamp} staff task`)).toBe(true);
    expect(all.tasks.some((task) => task.note === `${stamp} other task`)).toBe(true);
  });
});
