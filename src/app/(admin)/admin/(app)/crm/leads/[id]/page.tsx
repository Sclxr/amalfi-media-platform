import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { NoteForm } from "@/components/forms/record-form";
import { StatusBadge } from "@/components/data/status-badge";
import { ArchivedBanner } from "@/components/removal/archive-view";
import { RecordMenu } from "@/components/removal/record-menu";
import { SetCrumb } from "@/components/shell/crumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { addNoteAction } from "@/app/(admin)/admin/(app)/crm/actions";
import { createTaskAction, logActivityAction } from "@/app/(admin)/admin/(app)/crm/growth-actions";
import { formatDate, formatDateTime } from "@/lib/dates";
import { realtorContactLine, realtorName } from "@/lib/realtor-contact";
import { can } from "@/lib/permissions";
import { previewRemoval } from "@/server/services/removal";
import { getActor } from "@/server/auth/guards";
import { getLead } from "@/server/services/leads";
import { listListings } from "@/server/services/listings";

export const metadata = { title: "Realtor" };

export default async function LeadDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; tab?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const { id } = await params;
  const query = await searchParams;
  const lead = await getLead(actor, id);
  if (!lead) notFound();
  const tab = query.tab === "listings" ? "listings" : "details";
  const listings = can(actor, "orders.read") ? (await listListings(actor, { leadId: lead.id, pageSize: 200 })).items : [];
  const removal = can(actor, "crm.write") || can(actor, "records.delete") ? await previewRemoval(actor, "lead", lead.id) : null;
  const leadName = realtorName(lead);
  const noteAction = addNoteAction.bind(null, lead.id);
  const activityAction = logActivityAction.bind(null, lead.id);
  const taskAction = createTaskAction.bind(null, lead.id);
  return (
    <div className="space-y-6">
      <SetCrumb id={lead.id} label={leadName} />
      {lead.deletedAt ? <ArchivedBanner>This realtor is archived. Restore them to put them back on the active list.</ArchivedBanner> : null}
      <div className="flex flex-wrap items-center gap-3">
        <RecordMenu
          kind="lead"
          id={lead.id}
          name={removal && "name" in removal ? removal.name : leadName}
          archived={Boolean(lead.deletedAt)}
          canArchive={can(actor, "crm.write")}
          canPermanent={can(actor, "records.delete")}
          deletable={Boolean(removal && "decision" in removal && removal.decision.canDelete)}
          returnTo={`/admin/crm/leads/${lead.id}`}
        />
      </div>
      {query.notice === "duplicate" ? (
        <p className="rounded-md border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
          That email is already on file. Showing the existing realtor instead of creating a duplicate.
        </p>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link className="text-sm text-primary" href="/admin/crm/leads">
            Realtors
          </Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            {lead.firstName} {lead.lastName}
          </h1>
          <p className="mt-2 text-muted-foreground">{realtorContactLine(lead)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Modal title="Add note" trigger={<Button type="button">Add note</Button>}>
            <NoteForm action={noteAction} />
          </Modal>
          <Modal title="Add follow-up" description="A follow-up shows on the follow-up list." trigger={<Button type="button" variant="secondary">Add follow-up</Button>}>
            <form action={taskAction} className="grid gap-3">
              <div className="space-y-2">
                <Label htmlFor="dueAt">Due</Label>
                <Input id="dueAt" name="dueAt" type="date" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="task-note">Follow-up</Label>
                <Input id="task-note" name="note" required placeholder="Call about the intro package" />
              </div>
              <Button type="submit" className="border border-[#d4bc8c] bg-[#111111] text-[#d4bc8c] hover:bg-[#1c1c1c]">
                Save follow-up
              </Button>
            </form>
          </Modal>
          <Modal title="Log activity" trigger={<Button type="button" variant="secondary">Log activity</Button>}>
            <form action={activityAction} className="grid gap-3">
              <Label htmlFor="activity-type">What happened</Label>
              <select id="activity-type" name="type" className="h-12 rounded-xl border border-border bg-card px-3 text-base">
                <option value="CALL">Call</option>
                <option value="EMAIL_SENT">Email</option>
                <option value="MEETING">Meeting</option>
                <option value="NOTE">Note</option>
              </select>
              <Textarea name="summary" aria-label="Activity summary" placeholder="What happened" required />
              <Button type="submit" variant="secondary">
                Save activity
              </Button>
            </form>
          </Modal>
          <Button asChild variant="secondary">
            <Link href={`/admin/crm/leads/${lead.id}/edit`}>Edit</Link>
          </Button>
        </div>
      </div>
      <div className="flex gap-2 text-sm">
        <Link
          href={`/admin/crm/leads/${lead.id}`}
          className={`rounded-md px-3 py-2 ${tab === "details" ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground"}`}
        >
          Details
        </Link>
        {can(actor, "orders.read") ? (
          <Link
            href={`/admin/crm/leads/${lead.id}?tab=listings`}
            className={`rounded-md px-3 py-2 ${tab === "listings" ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground"}`}
          >
            Listings
          </Link>
        ) : null}
      </div>
      {tab === "listings" ? (
        <div className="space-y-4">
          {can(actor, "orders.write") ? (
            <Button asChild>
              <Link href={`/admin/listings/new?leadId=${lead.id}`}>Add listing</Link>
            </Button>
          ) : null}
          {listings.length === 0 ? <p className="text-sm text-muted-foreground">No listings for this realtor yet.</p> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            {listings.map((listing) => (
              <Link key={listing.id} href={`/admin/listings/${listing.id}`} className="overflow-hidden rounded-lg border border-border">
                <div className="h-32 bg-accent">
                  {listing.hasCover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/admin/listings/${listing.id}/cover`} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-sm text-muted-foreground">No cover photo</div>
                  )}
                </div>
                <div className="space-y-1 p-4 text-sm">
                  <p className="font-medium">{listing.addressLine1}</p>
                  <p className="text-muted-foreground">
                    {listing.statusLabel}
                    {listing.shootDate ? ` · ${formatDate(listing.shootDate)}` : ""}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : (
      <>
      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <Info label="Status" value={<StatusBadge status={lead.status} />} />
          <Info label="Phone" value={lead.phone ?? "—"} />
          <Info label="City" value={lead.city ?? "—"} />
          <Info label="Brokerage" value={lead.brokerage?.name ?? "—"} />
          <Info label="Source" value={lead.source?.name ?? "—"} />
          <Info label="Follow-up" value={formatDate(lead.nextFollowUpAt)} />
          <Info label="Tags" value={lead.tags.length ? lead.tags.join(", ") : "—"} />
          <Info label="Owner" value={lead.owner?.name ?? "—"} />
        </CardContent>
      </Card>
      {can(actor, "orders.read") ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight">Listings</h2>
            {can(actor, "orders.write") ? (
              <Button asChild variant="secondary">
                <Link href={`/admin/listings/new?leadId=${lead.id}`}>Add listing</Link>
              </Button>
            ) : null}
          </div>
          {listings.length === 0 ? <p className="text-sm text-muted-foreground">No listings for this realtor yet.</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {listings.map((listing) => (
              <Link key={listing.id} href={`/admin/listings/${listing.id}`} className="rounded-2xl border border-border p-4">
                <p className="font-medium">{listing.addressLine1}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {listing.statusLabel}
                  {listing.shootDate ? ` · ${formatDate(listing.shootDate)}` : ""}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>Timeline</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {lead.activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No notes yet.</p>
          ) : (
            lead.activities.map((activity) => (
              <article key={activity.id} className="border-b border-border pb-4 last:border-0">
                <p className="text-sm">{activity.summary}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activity.type.replaceAll("_", " ")} · {activity.actor?.name ?? "System"} · {formatDateTime(activity.createdAt)}
                </p>
              </article>
            ))
          )}
        </CardContent>
      </Card>
      </>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-muted-foreground">{label}</p>
      <div className="mt-1 font-medium">{value}</div>
    </div>
  );
}
