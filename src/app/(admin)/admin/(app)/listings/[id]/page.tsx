import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { assignPhotographerAction, createListingInvoiceAction, listingQuoteAction, listingStatusAction, markZellePaidAction, rescheduleListingBookingAction, reverseZellePaymentAction, voidListingInvoiceAction } from "@/app/(admin)/admin/(app)/listings/actions";
import { NoticeBanner } from "@/components/data/notice-banner";
import { StatusBadge } from "@/components/data/status-badge";
import { GalleryManager } from "@/components/listings/gallery-manager";
import { ListingActions } from "@/components/listings/listing-actions";
import { ListingHeader } from "@/components/listings/listing-header";
import { SetCrumb } from "@/components/shell/crumbs";
import { ListingPrice } from "@/components/listings/listing-price";
import { ArchivedBanner } from "@/components/removal/archive-view";
import { ConfirmDialog, DialogClose, Modal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { controlClass } from "@/components/ui/control";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/dates";
import { canVoidInvoice } from "@/lib/invoice-void";
import { orderPriceLock } from "@/lib/order-price";
import { hasFinancialHistory } from "@/lib/removal";
import { canMarkOrderDelivered, pickUploadOrder, propertyTypeLabel } from "@/lib/listing";
import { listingNextAction } from "@/lib/listing-next";
import { formatCents } from "@/lib/money";
import { adminOrderLabel, nextOrderStatuses, type OrderStatus } from "@/lib/order-status";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { getActor } from "@/server/auth/guards";
import { billingStatus } from "@/server/services/billing";
import { listActivePackages } from "@/server/services/catalog";
import { getListing, listRealtorOptions } from "@/server/services/listings";
import { listPhotographers } from "@/server/services/staff";
import { quoteChoiceForProperty } from "@/server/services/quotes";

export const metadata = { title: "Listing" };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "gallery", label: "Gallery" },
  { id: "bookings", label: "Shoots" },
  { id: "billing", label: "Orders & Billing" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function detail(value: number | null | undefined, label: string) {
  if (value === null || value === undefined) return null;
  return `${value} ${label}`;
}

export default async function ListingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; tab?: string; shoot?: string; booked?: string; reused?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const { id } = await params;
  const query = await searchParams;
  const listing = await getListing(actor, id);
  if (!listing) notFound();
  const { property, card } = listing;
  const tab: TabId = TABS.some((item) => item.id === query.tab) ? (query.tab as TabId) : "overview";
  const canEdit = can(actor, "orders.write");
  const canMedia = can(actor, "media.write");
  const canSeeMoney = can(actor, "billing.read");
  const canRecordZelle = can(actor, "billing.write");
  const stripe = billingStatus();
  const realtors = canEdit ? await listRealtorOptions(actor) : [];
  const packages = canEdit ? await listActivePackages(actor) : [];
  const photographers = can(actor, "bookings.write") ? await listPhotographers(actor) : [];
  const active = pickUploadOrder(property.orders);
  const shoot = property.orders.find((order) => order.id === query.shoot) ?? active ?? property.orders[0] ?? null;
  const shootGalleries = shoot ? property.galleries.filter((gallery) => gallery.orderId === shoot.id) : [];
  const deliverGallery = shootGalleries[0] ?? null;
  const current = property.orders.find((order) => order.id === card.orderId) ?? null;
  const currentGallery = current ? property.galleries.find((gallery) => gallery.orderId === current.id) : null;
  const currentInvoice = current?.invoices[0];
  const quote = canEdit ? await quoteChoiceForProperty(actor, property.id) : null;
  const sentWhen = currentInvoice?.quoteSentAt
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(currentInvoice.quoteSentAt)
    : null;
  const orderGalleries = current ? property.galleries.filter((gallery) => gallery.orderId === current.id) : property.galleries;
  const readyPhotos = orderGalleries.reduce(
    (count, gallery) => count + gallery.assets.filter((asset) => asset.kind === "PHOTO" && asset.status === "READY").length,
    0,
  );
  const published = orderGalleries.some((gallery) => gallery.status === "PUBLISHED");
  const paid = Boolean(
    currentInvoice && (currentInvoice.status === "PAID" || (currentInvoice.totalCents > 0 && currentInvoice.amountPaidCents >= currentInvoice.totalCents)),
  );
  const next = listingNextAction({
    status: card.status,
    readyPhotos,
    published,
    paid,
    canSendQuote: Boolean(quote) && canEdit,
    quoteSent: Boolean(currentInvoice?.quoteSentAt),
    canMarkZelle: canRecordZelle && currentInvoice?.status === "OPEN" && !paid,
  });
  const propertyFacts = [detail(property.beds, "beds"), detail(property.bathsHalf, "half baths"), detail(property.sqft, "sq ft")].filter(Boolean);
  const missingDetails = property.beds == null || property.bathsHalf == null || property.sqft == null || !property.accessNotes?.trim();

  return (
    <div className="space-y-6">
      <SetCrumb id={property.id} label={property.addressLine1} />
      <Link className="text-sm text-primary" href="/admin/listings">
        Listings
      </Link>
      {property.archivedAt ? <ArchivedBanner>This listing is archived. Restore it to put it back on the active list.</ArchivedBanner> : null}
      <ListingHeader
        addressLine1={property.addressLine1}
        cityLine={`${property.city}, ${property.state} ${property.zip}`}
        realtor={property.lead ? { id: property.lead.id, name: card.realtorName } : null}
        status={card.status}
        shootLabel={card.shootDate ? formatDateTime(card.shootDate) : "Not scheduled"}
        coverSrc={card.hasCover ? `/admin/listings/${property.id}/cover` : null}
        actions={
          <ListingActions
            propertyId={property.id}
            address={property.addressLine1}
            next={next}
            canEdit={canEdit}
            canMedia={canMedia}
            quote={quote}
            delivery={
              deliverGallery && shoot
                ? {
                    galleryId: deliverGallery.id,
                    title: deliverGallery.title,
                    statusLabel: deliverGallery.status === "PUBLISHED" ? "Published" : deliverGallery.status === "ARCHIVED" ? "Archived" : "Draft",
                    canMarkDelivered: canMarkOrderDelivered(shoot.status),
                    orderLabel: `Order ${shoot.number} · ${adminOrderLabel(shoot.status)}`,
                  }
                : null
            }
            zelle={
              canRecordZelle && currentInvoice && currentInvoice.status === "OPEN"
                ? { invoiceId: currentInvoice.id, amount: (currentInvoice.totalCents / 100).toFixed(2), number: currentInvoice.number }
                : null
            }
            editor={{
              leadId: property.leadId ?? "",
              addressLine1: property.addressLine1,
              addressLine2: property.addressLine2 ?? "",
              city: property.city,
              state: property.state,
              zip: property.zip,
              propertyType: property.propertyType,
              sqft: property.sqft?.toString() ?? "",
              beds: property.beds?.toString() ?? "",
              bathsHalf: property.bathsHalf?.toString() ?? "",
              accessNotes: property.accessNotes ?? "",
            }}
            scheduleHref={
              !current
                ? `/admin/bookings/new?propertyId=${property.id}${property.leadId ? `&leadId=${property.leadId}` : ""}`
                : `/admin/listings/${property.id}?tab=overview#schedule`
            }
            realtors={realtors.map((realtor) => ({
              id: realtor.id,
              name: `${realtor.firstName ?? ""} ${realtor.lastName ?? ""}`.trim() || realtor.email || "Realtor",
            }))}
            removal={{
              archived: Boolean(property.archivedAt),
              canArchive: canEdit,
              canPermanent: can(actor, "records.delete"),
              deletable: !hasFinancialHistory(property.orders.flatMap((order) => order.invoices)),
            }}
          />
        }
      />
      {query.booked === "1" ? (
        <section data-testid="shoot-booked" className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow)] sm:p-5">
          <h2 className="text-lg font-semibold tracking-tight">Shoot booked</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {query.reused === "1"
              ? "That email was already on file, so the existing realtor was used. The time is on the calendar and the quote is a draft. Nothing was emailed."
              : "The time is on the calendar and the quote is a draft. Nothing was emailed."}
          </p>
        </section>
      ) : null}
      {query.notice ? <NoticeBanner>{query.notice}</NoticeBanner> : null}
      <nav aria-label="Listing sections" role="tablist" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <Link
            key={item.id}
            role="tab"
            id={`listing-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`listing-panel-${item.id}`}
            href={`/admin/listings/${property.id}?tab=${item.id}${shoot ? `&shoot=${shoot.id}` : ""}`}
            className={cn(
              "inline-flex min-h-12 items-center rounded-full border px-4 text-sm",
              tab === item.id ? "border-[#111111] bg-[#111111] font-medium text-[#d4bc8c]" : "border-border text-muted-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" ? (
        <div id="listing-panel-overview" role="tabpanel" aria-labelledby="listing-tab-overview" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Property</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>{property.addressLine1}{property.addressLine2 ? `, ${property.addressLine2}` : ""}</p>
              <p>{property.city}, {property.state} {property.zip}</p>
              <p>{propertyTypeLabel(property.propertyType)}</p>
              {propertyFacts.length > 0 ? <p>{propertyFacts.join(" · ")}</p> : null}
              {property.accessNotes?.trim() ? <p>Access notes: {property.accessNotes}</p> : null}
              {canEdit && missingDetails ? (
                <p><a className="text-muted-foreground underline-offset-4 hover:underline" href="#listing-edit">Add details</a></p>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Realtor</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>{card.realtorName}</p>
              <p>{property.lead?.email ?? property.client.email}</p>
              {property.lead?.phone?.trim() || property.client.phone?.trim() ? <p>{property.lead?.phone?.trim() || property.client.phone}</p> : null}
              {property.lead?.brokerage?.name ? <p>{property.lead.brokerage.name}</p> : null}
            </CardContent>
          </Card>
          <Card id="schedule">
            <CardHeader>
              <CardTitle>This shoot</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {current ? (
                <>
                  <p>
                    <Link className="text-primary" href={`/admin/listings/${property.id}?tab=billing&shoot=${current.id}`}>
                      Order {current.number}
                    </Link>{" "}
                    · {current.isMediaOnly ? "Media-only order" : adminOrderLabel(current.status)}
                    {canSeeMoney ? ` · ${formatCents(current.totalCents)}` : ""}
                  </p>
                  <p>Shoot date: {card.shootDate ? formatDateTime(card.shootDate) : "Not scheduled"}</p>
                  {canEdit
                    ? nextOrderStatuses(current.status).map((value) => (
                        <form key={value} action={listingStatusAction.bind(null, property.id, current.id)} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="status" value={value} />
                          <input type="hidden" name="tab" value="overview" />
                          {value === "SCHEDULED" ? (
                            <label className="text-sm">
                              Start
                              <input name="startLocal" type="datetime-local" required aria-label="Start" className={`mt-1 block ${controlClass}`} />
                            </label>
                          ) : null}
                          <Input name="note" aria-label={`Note for ${adminOrderLabel(value as OrderStatus)}`} placeholder="Internal note" />
                          <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" name="clientVisible" />
                            Show note to client
                          </label>
                          {value === "CANCELLED" ? null : (
                            <Button type="submit" variant="secondary" size="sm">
                              Mark {adminOrderLabel(value as OrderStatus)}
                            </Button>
                          )}
                        </form>
                      ))
                    : null}
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-muted-foreground">No shoot yet.</p>
                  {canEdit ? (
                    <Link
                      className="inline-flex min-h-12 items-center text-sm font-medium text-gold"
                      href={`/admin/bookings/new?propertyId=${property.id}${property.leadId ? `&leadId=${property.leadId}` : ""}`}
                    >
                      Schedule shoot
                    </Link>
                  ) : null}
                </div>
              )}
              {canEdit && current ? (
                <Link
                  className="inline-flex min-h-12 items-center text-sm font-medium text-gold"
                  href={`/admin/bookings/new?propertyId=${property.id}${property.leadId ? `&leadId=${property.leadId}` : ""}`}
                >
                  Book another shoot
                </Link>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Delivery and payment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                {currentGallery
                  ? currentGallery.status === "PUBLISHED"
                    ? "Published for the client."
                    : currentGallery.status === "ARCHIVED"
                      ? "Gallery archived."
                      : "Gallery draft. Not shared yet."
                  : current && (current.status === "DELIVERED" || current.status === "ARCHIVED" || current.status === "READY_FOR_DELIVERY")
                    ? "Delivered. Photos have not been added to a gallery."
                    : "No gallery yet."}
              </p>
              {currentInvoice ? (
                <>
                  <p>
                    <Link className="text-primary" href={`/admin/billing/${currentInvoice.id}`}>
                      {currentInvoice.number}
                    </Link>{" "}
                    · <StatusBadge status={currentInvoice.status} />
                    {canSeeMoney ? ` · ${formatCents(currentInvoice.totalCents)}` : ""}
                  </p>
                  {sentWhen && currentInvoice.quoteSentTo ? (
                    <p data-testid="quote-sent">Sent to {currentInvoice.quoteSentTo} at {sentWhen}</p>
                  ) : null}
                </>
              ) : (
                <p className="text-muted-foreground">No invoice</p>
              )}
              <Link className="text-primary" href={`/admin/listings/${property.id}?tab=billing`}>
                Orders and billing
              </Link>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === "gallery" ? (
        <div id="listing-panel-gallery" role="tabpanel" aria-labelledby="listing-tab-gallery" className="space-y-4">
          {property.orders.length > 0 ? (
            <div className="flex min-w-0 gap-2 overflow-x-auto pb-1 text-sm">
              {property.orders.map((order) => (
                <Link
                  key={order.id}
                  href={`/admin/listings/${property.id}?tab=gallery&shoot=${order.id}`}
                  className={cn(
                    "whitespace-nowrap rounded-full border px-3 py-1",
                    shoot?.id === order.id ? "border-primary bg-primary/10" : "border-border text-muted-foreground",
                  )}
                >
                  Order {order.number} · {order.isMediaOnly ? "Media-only" : adminOrderLabel(order.status)}
                </Link>
              ))}
            </div>
          ) : null}
          <GalleryManager
            propertyId={property.id}
            orderId={shoot && shoot.status !== "CANCELLED" ? shoot.id : null}
            cancelled={shoot?.status === "CANCELLED"}
            canWrite={canMedia}
            canDeleteGallery={Boolean(shoot) && can(actor, "records.delete") && !hasFinancialHistory(shoot?.invoices ?? [])}
            galleries={shootGalleries.map((gallery) => ({
              id: gallery.id,
              title: gallery.title,
              status: gallery.status,
              requirePaid: gallery.requirePaid,
              photos: gallery.assets
                .filter((asset) => asset.kind === "PHOTO" && asset.status === "READY")
                .map((asset) => ({
                  id: asset.id,
                  fileName: asset.fileName,
                  src: `/admin/listings/${property.id}/photos/${asset.id}`,
                  cover: property.coverAssetId === asset.id,
                })),
            }))}
          />
        </div>
      ) : null}

      {tab === "bookings" ? (
        <div id="listing-panel-bookings" role="tabpanel" aria-labelledby="listing-tab-bookings" className="space-y-4">
          <div className="flex justify-end">
            <Link className="text-sm text-primary" href="/admin/bookings">
              Open calendar
            </Link>
          </div>
          {property.orders.every((order) => order.bookings.length === 0) ? (
            <p className="text-sm text-muted-foreground">No appointments yet.</p>
          ) : null}
          {property.orders.flatMap((order) =>
            order.bookings.map((booking) => (
              <Card key={booking.id}>
                <CardHeader>
                  <CardTitle>
                    Order {order.number} · <StatusBadge status={booking.status} />
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{booking.startAt ? formatDateTime(booking.startAt) : "Not scheduled"}</p>
                  <p>{booking.photographer ? booking.photographer.name : "No photographer assigned"}</p>
                  {can(actor, "bookings.write") && !order.isMediaOnly ? (
                    <form action={assignPhotographerAction.bind(null, property.id)} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="bookingId" value={booking.id} />
                      <label className="text-sm">
                        Photographer
                        <select
                          name="photographerId"
                          defaultValue={booking.photographerId ?? ""}
                          aria-label={`Photographer for order ${order.number}`}
                          className={`mt-1 block ${controlClass}`}
                        >
                          <option value="">Unassigned</option>
                          {photographers.map((person) => (
                            <option key={person.id} value={person.id}>
                              {person.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Button type="submit" variant="secondary" size="sm">
                        Save photographer
                      </Button>
                    </form>
                  ) : null}
                  {canEdit && booking.startAt ? (
                    <form action={rescheduleListingBookingAction.bind(null, property.id)} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="bookingId" value={booking.id} />
                      <label className="text-sm">
                        New time
                        <input name="startLocal" type="datetime-local" required aria-label={`New time for order ${order.number}`} className={`mt-1 block ${controlClass}`} />
                      </label>
                      <Button type="submit" variant="secondary" size="sm">
                        Change time
                      </Button>
                    </form>
                  ) : null}
                  {canEdit && nextOrderStatuses(order.status).includes("CANCELLED") ? (
                    <ConfirmDialog
                      title="Cancel this shoot"
                      body={`Cancel order ${order.number} at ${property.addressLine1}? The history of the order is kept.`}
                      confirmLabel="Cancel shoot"
                      destructive
                      action={listingStatusAction.bind(null, property.id, order.id)}
                      hidden={{ status: "CANCELLED", note: "Cancelled from the listing.", tab: "bookings" }}
                      trigger={<Button type="button" variant="destructive" size="sm">Cancel shoot</Button>}
                    />
                  ) : null}
                </CardContent>
              </Card>
            )),
          )}
        </div>
      ) : null}

      {tab === "billing" ? (
        <div id="listing-panel-billing" role="tabpanel" aria-labelledby="listing-tab-billing" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {stripe.configured
              ? "Refunds run through Stripe. Recorded payments stay unchanged on this page."
              : "Refunds run through Stripe. Stripe is not configured."}
          </p>
          {property.orders.length === 0 ? <p className="text-sm text-muted-foreground">No orders yet.</p> : null}
          {property.orders.map((order) => {
            const paid = order.invoices.some(
              (invoice) => invoice.amountPaidCents > 0 || invoice.payments.some((payment) => payment.status === "SUCCEEDED"),
            );
            const priceLock = orderPriceLock(order.invoices);
            const liveInvoice = order.invoices.some((invoice) => invoice.status !== "VOID");
            const quoteItems = order.items.filter((item) => item.service?.pricingMode === "QUOTE");
            return (
              <Card key={order.id}>
                <CardHeader>
                  <CardTitle>
                    {order.invoices.find((invoice) => invoice.status !== "VOID") ? (
                      <Link className="text-primary" href={`/admin/billing/${order.invoices.find((invoice) => invoice.status !== "VOID")!.id}`}>
                        Order {order.number}
                      </Link>
                    ) : (
                      <>Order {order.number}</>
                    )}{" "}
                    · {order.isMediaOnly ? "Media-only order" : adminOrderLabel(order.status)}
                    {canSeeMoney ? ` · ${formatCents(order.totalCents)}` : ""}
                    {order.collection === "AWAITING_ZELLE" ? " · Awaiting Zelle" : ""}
                    {order.cardFeeCents > 0 && canSeeMoney ? ` · card fee ${formatCents(order.cardFeeCents)}` : ""}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {canEdit ? (
                    <ListingPrice
                      propertyId={property.id}
                      orderId={order.id}
                      orderNumber={order.number}
                      packages={packages}
                      totalCents={order.totalCents}
                      lines={order.items.map((item) => ({
                        id: item.id,
                        label: item.label,
                        quantity: item.quantity,
                        unitPriceCents: item.unitPriceCents,
                      }))}
                      locked={priceLock !== null}
                    />
                  ) : (
                    <>
                      {order.items.length === 0 ? <p className="text-muted-foreground">No price yet.</p> : null}
                      {order.items.map((item) => (
                        <p key={item.id}>
                          {item.label}
                          {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                          {canSeeMoney ? ` · ${item.unitPriceCents === null ? "Quote" : formatCents(item.unitPriceCents)}` : ""}
                        </p>
                      ))}
                    </>
                  )}
                  {canEdit && priceLock ? (
                    <p className="text-muted-foreground">{priceLock}</p>
                  ) : null}
                  {canEdit && !priceLock && liveInvoice ? (
                    <p className="text-muted-foreground">Unpaid invoice totals update when the price changes.</p>
                  ) : null}
                  {canEdit && !paid && quoteItems.length > 0 ? (
                    <form action={listingQuoteAction.bind(null, property.id, order.id)} className="grid gap-2">
                      {quoteItems.map((item) => (
                        <label key={item.id} className="grid gap-1">
                          Price for {item.label}
                          <Input name={`price:${item.id}`} aria-label={`Price for ${item.label}`} placeholder="0.00" />
                        </label>
                      ))}
                      <Button type="submit" variant="secondary" size="sm">
                        Save quote
                      </Button>
                    </form>
                  ) : null}
                  {order.history.slice(0, 4).map((entry) => (
                    <p key={entry.id} className="text-muted-foreground">
                      {entry.fromStatus ? `${adminOrderLabel(entry.fromStatus)} → ` : ""}
                      {adminOrderLabel(entry.toStatus)}
                      {entry.note ? ` · ${entry.note}` : ""}
                    </p>
                  ))}
                  {order.invoices.length === 0 ? <p className="text-muted-foreground">No invoice</p> : null}
                  {order.invoices.map((invoice) => (
                    <div key={invoice.id} className="flex flex-wrap items-center gap-3">
                      <Link className="text-primary" href={`/admin/billing/${invoice.id}`}>
                        {invoice.number}
                      </Link>
                      <StatusBadge status={invoice.status} />
                      {canSeeMoney ? (
                        <span>
                          {formatCents(invoice.amountPaidCents)} paid of {formatCents(invoice.totalCents)}
                          {invoice.cardFeeCents > 0 ? ` · card fee ${formatCents(invoice.cardFeeCents)}` : ""}
                          {invoice.payments.some((payment) => payment.method === "zelle" && payment.status === "SUCCEEDED") ? " · Zelle" : ""}
                        </span>
                      ) : null}
                      {canRecordZelle && invoice.status === "OPEN" ? (
                        <Modal
                          title="Mark paid (Zelle)"
                          description="Record the Zelle payment and unlock the original downloads. This does not charge a card fee."
                          trigger={<Button type="button" variant="secondary" size="sm">Mark paid (Zelle)</Button>}
                        >
                          <form action={markZellePaidAction.bind(null, property.id)} className="grid gap-3">
                            <input type="hidden" name="invoiceId" value={invoice.id} />
                            <label className="grid gap-1 text-sm">
                              Amount
                              <Input name="amount" defaultValue={(invoice.totalCents / 100).toFixed(2)} aria-label={`Zelle amount for ${invoice.number}`} />
                            </label>
                            <label className="grid gap-1 text-sm">
                              Note
                              <Input name="note" aria-label={`Zelle note for ${invoice.number}`} placeholder="Optional reference" />
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <Button type="submit">Confirm Zelle payment</Button>
                              <DialogClose className="inline-flex h-12 items-center rounded-xl border border-border bg-surface px-4 text-sm font-medium">
                                Cancel
                              </DialogClose>
                            </div>
                          </form>
                        </Modal>
                      ) : null}
                      {canRecordZelle && invoice.payments.some((payment) => payment.method === "zelle" && payment.status === "SUCCEEDED") ? (
                        <ConfirmDialog
                          title="Undo Zelle payment"
                          body="Reverse this manual Zelle payment? Downloads lock again. A card payment is not changed."
                          confirmLabel="Undo Zelle payment"
                          destructive
                          action={reverseZellePaymentAction.bind(null, property.id)}
                          hidden={{ invoiceId: invoice.id, note: "Reversed from the listing." }}
                          trigger={<Button type="button" variant="secondary" size="sm">Undo Zelle payment</Button>}
                        />
                      ) : null}
                      {canEdit && canVoidInvoice(invoice) ? (
                        <ConfirmDialog
                          title="Void invoice"
                          body={`Void ${invoice.number}? An unpaid invoice can be replaced. A recorded payment cannot be changed here.`}
                          confirmLabel="Void invoice"
                          destructive
                          action={voidListingInvoiceAction.bind(null, property.id)}
                          hidden={{ invoiceId: invoice.id }}
                          trigger={<Button type="button" variant="secondary" size="sm">Void</Button>}
                        />
                      ) : null}
                    </div>
                  ))}
                  {canEdit && !liveInvoice && order.items.some((item) => item.unitPriceCents !== null) && order.items.every((item) => item.unitPriceCents !== null) ? (
                    <form action={createListingInvoiceAction.bind(null, property.id)}>
                      <input type="hidden" name="orderId" value={order.id} />
                      <Button type="submit" variant="secondary" size="sm">
                        Create invoice
                      </Button>
                    </form>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
