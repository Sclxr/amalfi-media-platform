import Link from "next/link";
import { redirect } from "next/navigation";
import { Camera } from "lucide-react";
import { EmptyState } from "@/components/data/empty-state";
import { NoticeBanner } from "@/components/data/notice-banner";
import { StatusBadge } from "@/components/data/status-badge";
import { ArchiveView } from "@/components/removal/archive-view";
import { RecordMenu } from "@/components/removal/record-menu";
import { SelectBox, SelectMode } from "@/components/selection/select-mode";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/control";
import { Input } from "@/components/ui/input";
import { LISTING_STATUSES, listingStatusLabel } from "@/lib/listing";
import { listingCardNote } from "@/lib/listing-next";
import { can } from "@/lib/permissions";
import { Pagination } from "@/components/data/pagination";
import { getActor } from "@/server/auth/guards";
import { listListings } from "@/server/services/listings";

export const metadata = { title: "Listings" };

export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; view?: string; queue?: string; page?: string; notice?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const params = await searchParams;
  const listings = await listListings(actor, params);
  const returnTo = params.view === "archived" ? "/admin/listings?view=archived" : "/admin/listings";
  const showAmount = can(actor, "billing.read");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Listings</h1>
          <p className="mt-2 text-muted-foreground">
            {params.queue === "open"
              ? "Open jobs. Each row opens the listing hub."
              : params.queue === "requested"
                ? "Requests that still need a schedule."
                : params.queue === "photos"
                  ? "Listings that still need photos."
                  : params.queue === "ready"
                    ? "Galleries with photos that are not sent yet."
                    : "One property record for the shoot, gallery, and invoice."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ArchiveView href="/admin/listings" view={params.view} />
          {can(actor, "orders.write") ? (
            <Button asChild>
              <Link href="/admin/listings/new">Add listing</Link>
            </Button>
          ) : null}
        </div>
      </div>
      {params.notice ? <NoticeBanner>{params.notice}</NoticeBanner> : null}
      <form className="grid gap-3 md:grid-cols-[1fr_220px_auto]" method="get">
        {params.queue ? <input type="hidden" name="queue" value={params.queue} /> : null}
        {params.view ? <input type="hidden" name="view" value={params.view} /> : null}
        <Input name="q" defaultValue={params.q ?? ""} placeholder="Search address or realtor" aria-label="Search listings" />
        <select
          name="status"
          defaultValue={params.status ?? ""}
          aria-label="Status"
          className={controlClass}
        >
          <option value="">All statuses</option>
          {LISTING_STATUSES.map((status) => (
            <option key={status} value={status}>
              {listingStatusLabel(status)}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      {listings.items.length === 0 ? (
        <EmptyState title="No listings match" body="Try another search, or add a listing for a realtor." />
      ) : (
        <SelectMode kind="listing" returnTo={returnTo} canArchive={can(actor, "orders.write")}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {listings.items.map((listing) => {
            const note = listingCardNote({
              status: listing.status,
              shootDate: listing.shootDate,
              paid: listing.paid,
              amountCents: listing.amountCents,
              showAmount,
            });
            return (
            <article key={listing.id} className="relative rounded-2xl border border-border bg-card">
              <Link href={`/admin/listings/${listing.id}`} className="block">
                <div className="relative h-40 overflow-hidden rounded-t-2xl bg-accent">
                  {listing.hasCover ? (
                    // Staff preview of the stored file. next/image would re-process it.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/admin/listings/${listing.id}/cover`} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-muted-foreground" aria-hidden>
                      <Camera className="size-8" strokeWidth={1.5} />
                    </div>
                  )}
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="break-words text-base font-semibold leading-snug">{listing.addressLine1}</h2>
                    {listing.status === "NO_SHOOT" ? (
                      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">No shoot</span>
                    ) : (
                      <StatusBadge status={listing.status} />
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {listing.city}, {listing.state} {listing.zip}
                  </p>
                  <p className="text-sm">
                    {listing.leadId ? (
                      <span className="text-primary">{listing.realtorName}</span>
                    ) : (
                      <span className="text-muted-foreground">Unassigned</span>
                    )}
                  </p>
                  {note.kind === "none" ? null : (
                    <p className={note.kind === "unpaid" ? "text-sm font-medium text-gold" : "text-sm text-muted-foreground"}>{note.text}</p>
                  )}
                </div>
              </Link>
              <div className="absolute left-2 top-2 z-10">
                <SelectBox kind="listing" id={listing.id} label={`Select ${listing.addressLine1}`} overlay />
              </div>
              <div className="absolute right-2 top-2 z-10">
                <RecordMenu
                  appearance="icon"
                  kind="listing"
                  id={listing.id}
                  name={listing.addressLine1}
                  archived={listing.archived}
                  canArchive={can(actor, "orders.write")}
                  canPermanent={can(actor, "records.delete")}
                  deletable={listing.deletable}
                  returnTo={returnTo}
                />
              </div>
            </article>
            );
          })}
        </div>
        </SelectMode>
      )}
      <Pagination
        pathname="/admin/listings"
        params={{ q: params.q, status: params.status, view: params.view, queue: params.queue }}
        result={listings}
      />
    </div>
  );
}
