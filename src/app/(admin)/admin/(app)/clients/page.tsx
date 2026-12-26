import Link from "next/link";
import { forbidden, redirect } from "next/navigation";
import { trustedAction } from "@/app/(admin)/admin/(app)/billing/actions";
import { EmptyState } from "@/components/data/empty-state";
import { NoticeBanner } from "@/components/data/notice-banner";
import { Pagination } from "@/components/data/pagination";
import { ArchiveView } from "@/components/removal/archive-view";
import { RecordMenu } from "@/components/removal/record-menu";
import { SelectBox, SelectMode } from "@/components/selection/select-mode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { can } from "@/lib/permissions";
import { clientRemoval } from "@/lib/removal";
import { getActor } from "@/server/auth/guards";
import { listClients } from "@/server/services/galleries";

export const metadata = { title: "Clients" };

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; notice?: string; q?: string; page?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  if (!can(actor, "settings.manage")) forbidden();
  const params = await searchParams;
  const clients = await listClients(actor, params);
  const returnTo = params.view === "archived" ? "/admin/clients?view=archived" : "/admin/clients";
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Clients</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Trusted clients may download before an invoice is paid. Everyone else is blocked on the server.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ArchiveView href="/admin/clients" view={params.view} />
      </div>
      {params.notice ? <NoticeBanner>{params.notice}</NoticeBanner> : null}
      <form className="flex min-w-0 flex-wrap gap-3" method="get">
        {params.view ? <input type="hidden" name="view" value={params.view} /> : null}
        <Input name="q" defaultValue={params.q ?? ""} placeholder="Search name, email, or address" aria-label="Search clients" className="min-w-0 flex-1" />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <SelectMode kind="client" returnTo={returnTo} canArchive={can(actor, "crm.write")}>
      <div className="space-y-3">
        {clients.items.length === 0 ? <EmptyState title="No clients match" body="Try another search. Portal accounts appear here after a realtor is invited." /> : null}
        {clients.items.map((client) => (
          <div key={client.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <SelectBox kind="client" id={client.id} label={`Select ${client.firstName} ${client.lastName}`} />
            <RecordMenu
              kind="client"
              id={client.id}
              name={`${client.firstName} ${client.lastName}`}
              archived={Boolean(client.archivedAt)}
              canArchive={can(actor, "crm.write")}
              canPermanent={can(actor, "records.delete")}
              deletable={clientRemoval(client._count).canDelete}
              returnTo={returnTo}
            />
            <form action={trustedAction} className="flex flex-1 flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">
                <Link className="text-primary" href={`/admin/clients/${client.id}`}>
                  {client.firstName} {client.lastName}
                </Link>
              </p>
              <p className="text-muted-foreground">{client.email}</p>
            </div>
            <input type="hidden" name="clientId" value={client.id} />
            <label className="flex items-center gap-2">
              <input type="checkbox" name="allow" defaultChecked={client.allowUnpaidDownloads} />
              Allow unpaid downloads
            </label>
            <Button type="submit" variant="secondary" size="sm">
              Save
            </Button>
            </form>
          </div>
        ))}
      </div>
      </SelectMode>
      <Pagination pathname="/admin/clients" params={{ q: params.q, view: params.view }} result={clients} />
    </div>
  );
}
