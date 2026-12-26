import "server-only";
import type { Prisma } from "@prisma/client";
import type { Actor } from "@/lib/actor";
import { startOfEasternDay } from "@/lib/crumbs";
import { can } from "@/lib/permissions";
import { prisma } from "@/server/db/prisma";
import { listDueFollowUps } from "@/server/services/outreach";

export type TodayShoot = {
  id: string;
  when: Date;
  address: string;
  who: string;
  detail: string;
  href: string;
  imageSrc: string | null;
};

export type TodayMoney = {
  id: string;
  address: string;
  amountCents: number;
  href: string;
  imageSrc: string | null;
  email: string;
  sentAt: string | null;
  sentTo: string | null;
  status: string;
};

export type TodayGallery = {
  id: string;
  address: string;
  detail: string;
  href: string;
  imageSrc: string | null;
};

export type TodayQueue<T> = {
  items: T[];
  count: number;
  viewAllHref: string;
};

function nameOf(person: { firstName: string | null; lastName: string | null } | null | undefined) {
  const name = `${person?.firstName ?? ""} ${person?.lastName ?? ""}`.trim();
  return name || "Client";
}

function coverSrc(propertyId: string, coverAssetId: string | null, photoId?: string | null) {
  if (coverAssetId || photoId) return `/admin/listings/${propertyId}/cover`;
  return null;
}

const PREVIEW = 6;

export async function getToday(actor: Actor, now = new Date()) {
  const start = startOfEasternDay(now);
  const bookingWhere = {
    cancelledAt: null,
    status: { notIn: ["CANCELLED", "NO_SHOW"] as ("CANCELLED" | "NO_SHOW")[] },
    startAt: { gte: start },
    order: { archivedAt: null, isMediaOnly: false, property: { archivedAt: null } },
  };
  const shootInclude = {
    order: {
      include: {
        client: { select: { firstName: true, lastName: true } },
        items: { take: 1, select: { label: true } },
        property: {
          select: {
            id: true,
            addressLine1: true,
            coverAssetId: true,
            lead: { select: { firstName: true, lastName: true } },
          },
        },
      },
    },
  } as const;
  const requestInclude = {
    order: {
      include: {
        property: {
          select: {
            id: true,
            addressLine1: true,
            coverAssetId: true,
            lead: { select: { firstName: true, lastName: true } },
          },
        },
        client: { select: { firstName: true, lastName: true } },
      },
    },
  } as const;
  type ShootRow = Prisma.BookingGetPayload<{ include: typeof shootInclude }>;
  type RequestRow = Prisma.BookingGetPayload<{ include: typeof requestInclude }>;
  const requestWhere = {
    cancelledAt: null,
    status: "REQUESTED" as const,
    startAt: null,
    order: { archivedAt: null, isMediaOnly: false, status: "REQUESTED" as const, property: { archivedAt: null } },
  };
  const unpaidWhere = {
    status: { in: ["OPEN", "PARTIALLY_PAID"] as ("OPEN" | "PARTIALLY_PAID")[] },
    order: { is: { archivedAt: null, property: { archivedAt: null } } },
  };
  const draftQuoteWhere = {
    status: "DRAFT" as const,
    totalCents: { gt: 0 },
    order: { is: { archivedAt: null, property: { archivedAt: null } } },
  };
  const readyWhere = {
    status: "DRAFT" as const,
    property: { archivedAt: null },
    assets: { some: { kind: "PHOTO" as const, status: "READY" as const } },
  };
  const photosWhere = {
    archivedAt: null,
    galleries: { none: { assets: { some: { kind: "PHOTO" as const, status: "READY" as const } } } },
  };

  const [
    bookings,
    shootCount,
    requests,
    requestCount,
    invoices,
    unpaidCount,
    draftQuotes,
    draftQuoteCount,
    drafts,
    readyCount,
    bareListings,
    photosCount,
    followUps,
  ] = await Promise.all([
    can(actor, "bookings.read")
      ? prisma.booking.findMany({
          where: bookingWhere,
          orderBy: { startAt: "asc" },
          take: PREVIEW,
          include: shootInclude,
        })
      : Promise.resolve([] as ShootRow[]),
    can(actor, "bookings.read") ? prisma.booking.count({ where: bookingWhere }) : Promise.resolve(0),
    can(actor, "bookings.read")
      ? prisma.booking.findMany({
          where: requestWhere,
          orderBy: { createdAt: "desc" },
          take: PREVIEW,
          include: requestInclude,
        })
      : Promise.resolve([] as RequestRow[]),
    can(actor, "bookings.read") ? prisma.booking.count({ where: requestWhere }) : Promise.resolve(0),
    can(actor, "billing.read")
      ? prisma.invoice.findMany({
          where: unpaidWhere,
          orderBy: { createdAt: "desc" },
          take: PREVIEW,
          include: {
            client: { select: { email: true } },
            order: {
              include: {
                property: { select: { id: true, addressLine1: true, coverAssetId: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    can(actor, "billing.read") ? prisma.invoice.count({ where: unpaidWhere }) : Promise.resolve(0),
    can(actor, "billing.read")
      ? prisma.invoice.findMany({
          where: draftQuoteWhere,
          orderBy: { updatedAt: "desc" },
          take: PREVIEW,
          include: {
            client: { select: { email: true, firstName: true, lastName: true } },
            order: { include: { property: { select: { id: true, addressLine1: true, coverAssetId: true } } } },
          },
        })
      : Promise.resolve([]),
    can(actor, "billing.read") ? prisma.invoice.count({ where: draftQuoteWhere }) : Promise.resolve(0),
    can(actor, "media.read")
      ? prisma.gallery.findMany({
          where: readyWhere,
          orderBy: { createdAt: "desc" },
          take: PREVIEW,
          include: {
            property: { select: { id: true, addressLine1: true, coverAssetId: true } },
            assets: { where: { kind: "PHOTO", status: "READY" }, orderBy: { sortOrder: "asc" }, take: 1, select: { id: true } },
            _count: { select: { assets: { where: { kind: "PHOTO", status: "READY" } } } },
          },
        })
      : Promise.resolve([]),
    can(actor, "media.read") ? prisma.gallery.count({ where: readyWhere }) : Promise.resolve(0),
    can(actor, "media.read")
      ? prisma.property.findMany({
          where: photosWhere,
          orderBy: { createdAt: "desc" },
          take: PREVIEW,
          select: { id: true, addressLine1: true, coverAssetId: true },
        })
      : Promise.resolve([]),
    can(actor, "media.read") ? prisma.property.count({ where: photosWhere }) : Promise.resolve(0),
    can(actor, "crm.read") ? listDueFollowUps(actor, now) : Promise.resolve({ leads: [], tasks: [], count: 0 }),
  ]);

  const shoots: TodayShoot[] = bookings.flatMap((booking) => {
    if (!booking.startAt) return [];
    const property = booking.order.property;
    return [
      {
        id: booking.id,
        when: booking.startAt,
        address: property.addressLine1,
        who: nameOf(property.lead ?? booking.order.client),
        detail: booking.order.items[0]?.label ?? "Shoot",
        href: `/admin/listings/${property.id}?tab=bookings`,
        imageSrc: coverSrc(property.id, property.coverAssetId),
      },
    ];
  });

  const unpaid: TodayMoney[] = invoices.flatMap((invoice) => {
    const property = invoice.order?.property;
    if (!property) return [];
    return [
      {
        id: invoice.id,
        address: property.addressLine1,
        amountCents: Math.max(0, invoice.totalCents - invoice.amountPaidCents),
        href: `/admin/listings/${property.id}?tab=billing`,
        imageSrc: coverSrc(property.id, property.coverAssetId),
        email: invoice.client.email ?? "",
        sentAt: invoice.quoteSentAt?.toISOString() ?? null,
        sentTo: invoice.quoteSentTo,
        status: invoice.status,
      },
    ];
  });

  const pendingRequests = requests.map((booking) => {
    const property = booking.order.property;
    return {
      id: booking.id,
      address: property.addressLine1,
      who: nameOf(property.lead ?? booking.order.client),
      href: `/admin/listings/${property.id}?tab=bookings`,
    };
  });

  const quotes = draftQuotes.flatMap((invoice) => {
    const property = invoice.order?.property;
    if (!property) return [];
    return [
      {
        id: invoice.id,
        address: property.addressLine1,
        detail: invoice.quoteSentAt ? "Draft quote" : "Quote not sent",
        href: `/admin/listings/${property.id}?tab=billing`,
        imageSrc: coverSrc(property.id, property.coverAssetId),
      },
    ];
  });

  const galleries: TodayGallery[] = drafts.map((gallery) => ({
    id: gallery.id,
    address: gallery.property.addressLine1,
    detail: `${gallery._count.assets} ${gallery._count.assets === 1 ? "photo" : "photos"} · not sent`,
    href: `/admin/listings/${gallery.property.id}?tab=gallery`,
    imageSrc: coverSrc(gallery.property.id, gallery.property.coverAssetId, gallery.assets[0]?.id),
  }));

  const needsPhotos: TodayGallery[] = bareListings.map((property) => ({
    id: property.id,
    address: property.addressLine1,
    detail: "No photos yet",
    href: `/admin/listings/${property.id}?tab=gallery`,
    imageSrc: null,
  }));

  return {
    shoots: { items: shoots, count: shootCount, viewAllHref: "/admin/bookings" } satisfies TodayQueue<TodayShoot>,
    requests: { items: pendingRequests, count: requestCount, viewAllHref: "/admin/listings?queue=requested" },
    unpaid: { items: unpaid, count: unpaidCount, viewAllHref: "/admin/billing?status=unpaid" },
    draftQuotes: { items: quotes, count: draftQuoteCount, viewAllHref: "/admin/billing?status=DRAFT" },
    galleries: { items: galleries, count: readyCount, viewAllHref: "/admin/listings?queue=ready" },
    needsPhotos: { items: needsPhotos, count: photosCount, viewAllHref: "/admin/listings?queue=photos" },
    showMoney: can(actor, "billing.read"),
    canMarkZelle: can(actor, "billing.write"),
    newShootHref: "/admin/bookings/new",
    uploadHref: needsPhotos[0]?.href ?? galleries[0]?.href ?? "/admin/listings",
    followUps,
  };
}
