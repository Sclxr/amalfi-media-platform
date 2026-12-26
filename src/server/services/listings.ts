import "server-only";
import { Prisma, type PropertyType } from "@prisma/client";
import type { Actor } from "@/lib/actor";
import { normalizeEmail } from "@/lib/email";
import {
  listingStatus,
  listingStatusLabel,
  pickCover,
  pickListingOrder,
  pickShootDate,
  type ListingGallery,
  type ListingOrder,
  type ListingStatus,
} from "@/lib/listing";
import { hasFinancialHistory } from "@/lib/removal";
import { listingAccessMove } from "@/lib/preview-access";
import { can } from "@/lib/permissions";
import { paginateItems, parsePage, parsePageSize, type PageResult } from "@/lib/pagination";
import { prisma } from "@/server/db/prisma";
import { writeAudit } from "@/server/audit";
import { identityErrorMessage, linkRealtorToClient } from "@/server/services/identity";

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

const listingInclude = {
  lead: { include: { brokerage: true } },
  client: true,
  orders: {
    include: {
      bookings: { include: { photographer: true } },
      invoices: { include: { payments: true, lineItems: { orderBy: { sortOrder: "asc" as const } } } },
      items: { include: { service: true } },
      history: { orderBy: { createdAt: "desc" as const } },
    },
    orderBy: { updatedAt: "desc" as const },
  },
  galleries: {
    include: { assets: { orderBy: { sortOrder: "asc" as const } } },
    orderBy: { createdAt: "desc" as const },
  },
};

export type ListingRecord = NonNullable<Awaited<ReturnType<typeof loadListingDetail>>[number]>;

const listingListSelect = {
  id: true,
  addressLine1: true,
  city: true,
  state: true,
  zip: true,
  leadId: true,
  archivedAt: true,
  coverAssetId: true,
  createdAt: true,
  lead: { select: { firstName: true, lastName: true } },
  orders: {
    select: {
      id: true,
      status: true,
      updatedAt: true,
      preferredDate: true,
      totalCents: true,
      isMediaOnly: true,
      bookings: { select: { startAt: true } },
      invoices: {
        select: {
          id: true,
          status: true,
          totalCents: true,
          amountPaidCents: true,
          amountRefundedCents: true,
          payments: { where: { status: "SUCCEEDED" as const }, select: { status: true }, take: 1 },
        },
      },
    },
    orderBy: { updatedAt: "desc" as const },
  },
  galleries: {
    select: {
      id: true,
      orderId: true,
      status: true,
      createdAt: true,
      assets: {
        where: { kind: "PHOTO" as const, status: "READY" as const },
        orderBy: { sortOrder: "asc" as const },
        take: 1,
        select: { id: true, kind: true, status: true, sortOrder: true, previewKey: true, storageKey: true },
      },
    },
    orderBy: { createdAt: "desc" as const },
  },
} as const;

type ListingListRecord = Prisma.PropertyGetPayload<{ select: typeof listingListSelect }>;

function listingSearchWhere(q?: string): Prisma.PropertyWhereInput | undefined {
  const needle = q?.trim();
  if (!needle) return undefined;
  return {
    OR: [
      { addressLine1: { contains: needle, mode: "insensitive" } },
      { city: { contains: needle, mode: "insensitive" } },
      { zip: { contains: needle } },
      { lead: { firstName: { contains: needle, mode: "insensitive" } } },
      { lead: { lastName: { contains: needle, mode: "insensitive" } } },
      { lead: { email: { contains: needle, mode: "insensitive" } } },
    ],
  };
}

async function loadListingDetail(id: string) {
  return prisma.property.findMany({
    where: { id },
    include: listingInclude,
  });
}

async function loadListingCards(where: { leadId?: string; q?: string; archived?: boolean }) {
  return prisma.property.findMany({
    where: {
      leadId: where.leadId,
      archivedAt: where.archived ? { not: null } : null,
      ...listingSearchWhere(where.q),
    },
    select: listingListSelect,
    orderBy: { createdAt: "desc" },
  });
}

export type ListingCard = {
  id: string;
  addressLine1: string;
  city: string;
  state: string;
  zip: string;
  leadId: string | null;
  realtorName: string;
  status: ListingStatus;
  statusLabel: string;
  shootDate: Date | null;
  amountCents: number;
  paid: boolean;
  hasCover: boolean;
  archived: boolean;
  deletable: boolean;
  orderId: string | null;
  galleryId: string | null;
  invoiceId: string | null;
  hasPhotos: boolean;
  isMediaOnly: boolean;
};

function galleriesForCard(
  galleries: readonly {
    id: string;
    status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
    createdAt: Date;
    orderId?: string;
    assets: ListingGallery["assets"];
  }[],
): ListingGallery[] {
  return galleries.map((gallery) => ({
    id: gallery.id,
    status: gallery.status,
    createdAt: gallery.createdAt,
    assets: gallery.assets.map((asset) => ({
      id: asset.id,
      kind: asset.kind,
      status: asset.status,
      sortOrder: asset.sortOrder,
      previewKey: asset.previewKey,
      storageKey: asset.storageKey,
    })),
  }));
}

function toCard(property: ListingRecord | ListingListRecord, now = new Date()): ListingCard {
  const orders: ListingOrder[] = property.orders.map((order) => ({
    id: order.id,
    status: order.status,
    updatedAt: order.updatedAt,
    preferredDate: order.preferredDate,
    bookings: order.bookings.map((booking) => ({ startAt: booking.startAt })),
  }));
  const galleries = galleriesForCard(property.galleries);
  const order = pickListingOrder(orders);
  const cover = pickCover(galleries, property.coverAssetId);
  const source = order ? property.orders.find((item) => item.id === order.id) : undefined;
  const liveInvoices = source?.invoices.filter((item) => item.status !== "VOID") ?? [];
  const paidInvoice = liveInvoices.find((item) => item.status === "PAID" || (item.totalCents > 0 && item.amountPaidCents >= item.totalCents));
  const pricedInvoice = paidInvoice ?? liveInvoices.find((item) => item.totalCents > 0) ?? liveInvoices[0];
  const amountCents = pricedInvoice?.totalCents ?? source?.totalCents ?? 0;
  const galleryForOrder = order
    ? property.galleries.find((gallery) => gallery.orderId === order.id) ?? property.galleries[0]
    : property.galleries[0];
  const hasPhotos = property.galleries.some((gallery) => gallery.assets.length > 0);
  return {
    id: property.id,
    addressLine1: property.addressLine1,
    city: property.city,
    state: property.state,
    zip: property.zip,
    leadId: property.leadId,
    realtorName: property.lead ? `${property.lead.firstName ?? ""} ${property.lead.lastName ?? ""}`.trim() || "Unassigned" : "Unassigned",
    status: listingStatus(order),
    statusLabel: listingStatusLabel(listingStatus(order), Boolean(source?.isMediaOnly)),
    isMediaOnly: Boolean(source?.isMediaOnly),
    shootDate: pickShootDate(order, now),
    amountCents,
    paid: Boolean(paidInvoice),
    hasCover: Boolean(cover) || Boolean(property.coverAssetId),
    archived: Boolean(property.archivedAt),
    deletable: !hasFinancialHistory(property.orders.flatMap((item) => item.invoices)),
    orderId: order?.id ?? null,
    galleryId: galleryForOrder?.id ?? cover?.galleryId ?? null,
    invoiceId: pricedInvoice?.id ?? null,
    hasPhotos,
  };
}

function matchesQueue(card: ListingCard, queue?: string) {
  if (!queue) return true;
  if (queue === "open") return card.status !== "DELIVERED" && card.status !== "CANCELLED" && card.status !== "ARCHIVED";
  if (queue === "requested") return card.status === "REQUESTED" && !card.isMediaOnly;
  if (queue === "photos") return !card.hasPhotos;
  if (queue === "ready") return card.hasPhotos && card.status !== "DELIVERED";
  return true;
}

export async function listListings(
  actor: Actor,
  query: { q?: string; status?: string; leadId?: string; view?: string; queue?: string; page?: string | number; pageSize?: string | number },
): Promise<PageResult<ListingCard>> {
  if (!can(actor, "orders.read")) throw new Error("Forbidden");
  const rows = await loadListingCards({ q: query.q, leadId: query.leadId, archived: query.view === "archived" });
  let cards = rows.map((row) => toCard(row));
  if (query.status) cards = cards.filter((card) => card.status === query.status);
  if (query.queue) cards = cards.filter((card) => matchesQueue(card, query.queue));
  return paginateItems(cards, parsePage(query.page), parsePageSize(query.pageSize, query.leadId ? 200 : undefined));
}

export async function getListing(actor: Actor, id: string) {
  if (!can(actor, "orders.read")) throw new Error("Forbidden");
  const row = (await loadListingDetail(id))[0];
  if (!row) return null;
  return { property: row, card: toCard(row) };
}

export async function listRealtorOptions(actor: Actor) {
  if (!can(actor, "orders.read")) throw new Error("Forbidden");
  return prisma.lead.findMany({
    where: { deletedAt: null },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: { id: true, firstName: true, lastName: true, email: true },
  });
}

async function clientIdForLead(
  tx: Prisma.TransactionClient,
  lead: {
    id: string;
    clientId: string | null;
    email: string | null;
    emailNormalized: string | null;
    firstName: string | null;
    lastName: string | null;
    phone: string | null;
    brokerageId: string | null;
    convertedAt: Date | null;
    status: import("@prisma/client").LeadStatus;
  },
  fallbackEmail: string | null,
) {
  return linkRealtorToClient(tx, lead, fallbackEmail);
}

export async function createListing(
  actor: Actor,
  input: {
    leadId: string;
    addressLine1: string;
    city: string;
    zip: string;
    propertyType: string;
    email?: string;
  },
) {
  if (!can(actor, "orders.write")) throw new Error("Forbidden");
  const propertyType = (PROPERTY_TYPES as readonly string[]).includes(input.propertyType)
    ? (input.propertyType as PropertyType)
    : "SINGLE_FAMILY";
  const addressLine1 = input.addressLine1.trim();
  const city = input.city.trim();
  const zip = input.zip.trim();
  if (!addressLine1 || !city || !zip) return { error: "Address, city, and ZIP are required." as const };

  let created: { id: string } | { error: string };
  try {
    created = await prisma.$transaction(async (tx) => {
      const lead = await tx.lead.findFirst({ where: { id: input.leadId, deletedAt: null } });
      if (!lead) return { error: "Choose a realtor from the CRM." as const };
      const clientId = await clientIdForLead(tx, lead, normalizeEmail(input.email));
      if (!clientId) return { error: "Add an email for this realtor before creating a listing." as const };
      const property = await tx.property.create({
        data: {
          clientId,
          leadId: lead.id,
          addressLine1,
          city,
          state: "FL",
          zip,
          propertyType,
        },
      });
      return { id: property.id };
    });
  } catch (error) {
    const conflict = identityErrorMessage(error);
    if (conflict) return { error: conflict };
    throw error;
  }

  if ("error" in created) return created;
  await writeAudit({
    actorId: actor.id,
    action: "listing.create",
    entityType: "Property",
    entityId: created.id,
    after: { addressLine1, leadId: input.leadId },
  });
  return created;
}

function optionalCount(value: string, label: string): { error: string } | { value: number | null } {
  const trimmed = value.trim();
  if (!trimmed) return { value: null };
  if (!/^\d+$/.test(trimmed)) return { error: `${label} must be a whole number.` };
  return { value: Number(trimmed) };
}

export async function updateListing(
  actor: Actor,
  id: string,
  input: {
    leadId: string;
    addressLine1: string;
    addressLine2: string;
    city: string;
    state: string;
    zip: string;
    propertyType: string;
    sqft: string;
    beds: string;
    bathsHalf: string;
    accessNotes: string;
  },
) {
  if (!can(actor, "orders.write")) throw new Error("Forbidden");
  const addressLine1 = input.addressLine1.trim();
  const city = input.city.trim();
  const zip = input.zip.trim();
  const state = input.state.trim().toUpperCase();
  if (!addressLine1 || !city || !zip) return { error: "Address, city, and ZIP are required." as const };
  if (!/^[A-Z]{2}$/.test(state)) return { error: "State is a two-letter abbreviation." as const };
  const propertyType = (PROPERTY_TYPES as readonly string[]).includes(input.propertyType) ? (input.propertyType as PropertyType) : null;
  if (!propertyType) return { error: "Choose a property type." as const };
  const sqft = optionalCount(input.sqft, "Square feet");
  const beds = optionalCount(input.beds, "Beds");
  const bathsHalf = optionalCount(input.bathsHalf, "Half baths");
  if ("error" in sqft) return { error: sqft.error };
  if ("error" in beds) return { error: beds.error };
  if ("error" in bathsHalf) return { error: bathsHalf.error };
  const current = await prisma.property.findUnique({ where: { id } });
  if (!current) return { error: "That listing was not found." as const };
  const lead = await prisma.lead.findFirst({ where: { id: input.leadId, deletedAt: null } });
  if (!lead) return { error: "Choose a realtor from the CRM." as const };
  const data = {
    leadId: lead.id,
    addressLine1,
    addressLine2: input.addressLine2.trim() || null,
    city,
    state,
    zip,
    propertyType,
    sqft: sqft.value,
    beds: beds.value,
    bathsHalf: bathsHalf.value,
    accessNotes: input.accessNotes.trim() || null,
  };
  let saved: { clientId: string } | { error: string };
  try {
    saved = await prisma.$transaction(async (tx) => {
    let clientId = current.clientId;
    if (lead.clientId !== current.clientId || lead.id !== current.leadId) {
      const nextClientId = lead.clientId ?? (await clientIdForLead(tx, lead, null));
      if (!nextClientId) return { error: "Add an email for this realtor before moving the listing." as const };
      clientId = nextClientId;
    }
    if (clientId !== current.clientId) {
      const [orders, galleries, invoices] = await Promise.all([
        tx.order.findMany({ where: { propertyId: id }, select: { id: true } }),
        tx.gallery.findMany({ where: { propertyId: id }, select: { id: true } }),
        tx.invoice.findMany({ where: { order: { propertyId: id } }, select: { id: true } }),
      ]);
      const move = listingAccessMove({
        orderIds: orders.map((order) => order.id),
        galleryIds: galleries.map((gallery) => gallery.id),
        invoiceIds: invoices.map((invoice) => invoice.id),
      });
      if (move.orders.length) await tx.order.updateMany({ where: { id: { in: move.orders } }, data: { clientId } });
      if (move.galleries.length) await tx.gallery.updateMany({ where: { id: { in: move.galleries } }, data: { clientId } });
      if (move.invoices.length) await tx.invoice.updateMany({ where: { id: { in: move.invoices } }, data: { clientId } });
    }
    await tx.property.update({ where: { id }, data: { ...data, clientId } });
    return { clientId };
    });
  } catch (error) {
    const conflict = identityErrorMessage(error);
    if (conflict) return { error: conflict };
    throw error;
  }
  if ("error" in saved) return saved;
  await writeAudit({
    actorId: actor.id,
    action: "listing.update",
    entityType: "Property",
    entityId: id,
    before: {
      leadId: current.leadId,
      addressLine1: current.addressLine1,
      addressLine2: current.addressLine2,
      city: current.city,
      state: current.state,
      zip: current.zip,
      propertyType: current.propertyType,
      sqft: current.sqft,
      beds: current.beds,
      bathsHalf: current.bathsHalf,
      accessNotes: current.accessNotes,
      clientId: current.clientId,
    },
    after: { ...data, clientId: saved.clientId },
  });
  return { id };
}

export async function updateListingAddress(
  actor: Actor,
  id: string,
  input: { addressLine1: string; city: string; zip: string },
) {
  const current = await prisma.property.findUnique({ where: { id } });
  if (!current?.leadId) return { error: "Assign a realtor before saving." as const };
  return updateListing(actor, id, {
    leadId: current.leadId,
    addressLine1: input.addressLine1,
    addressLine2: current.addressLine2 ?? "",
    city: input.city,
    state: current.state,
    zip: input.zip,
    propertyType: current.propertyType,
    sqft: current.sqft?.toString() ?? "",
    beds: current.beds?.toString() ?? "",
    bathsHalf: current.bathsHalf?.toString() ?? "",
    accessNotes: current.accessNotes ?? "",
  });
}

export async function setListingCover(actor: Actor, propertyId: string, assetId: string | null) {
  if (!can(actor, "media.write")) throw new Error("Forbidden");
  const property = await prisma.property.findUnique({ where: { id: propertyId } });
  if (!property) return { error: "That listing was not found." as const };
  if (assetId) {
    const asset = await prisma.mediaAsset.findFirst({
      where: { id: assetId, kind: "PHOTO", status: "READY", gallery: { propertyId } },
    });
    if (!asset) return { error: "Choose a ready photo from this listing." as const };
  }
  await prisma.property.update({ where: { id: propertyId }, data: { coverAssetId: assetId } });
  await writeAudit({
    actorId: actor.id,
    action: "listing.cover",
    entityType: "Property",
    entityId: propertyId,
    before: { coverAssetId: property.coverAssetId },
    after: { coverAssetId: assetId },
  });
  return { ok: true as const };
}
