import { forbidden, redirect } from "next/navigation";
import { EmptyState } from "@/components/data/empty-state";
import { Pagination } from "@/components/data/pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { getActor } from "@/server/auth/guards";
import { listAuditLogs } from "@/server/services/staff";

export const metadata = { title: "Audit log" };

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; action?: string; page?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  if (!can(actor, "audit.read")) forbidden();
  const params = await searchParams;
  const logs = await listAuditLogs(actor, params);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Audit log</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Who changed a record, what they did, and when.</p>
      </div>
      <form className="flex min-w-0 flex-wrap gap-3" method="get">
        <Input name="q" defaultValue={params.q ?? ""} placeholder="Search actor, action, or record" aria-label="Search audit log" className="min-w-0 flex-1" />
        <Input name="action" defaultValue={params.action ?? ""} placeholder="Action" aria-label="Filter by action" />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <div className="space-y-3 text-sm">
        {logs.items.length === 0 ? <EmptyState title="No audit entries match" body="Try another search, or clear the action filter." /> : null}
        {logs.items.map((entry) => (
          <div key={entry.id} className="rounded-xl border border-border p-3">
            <p className="font-medium">{entry.action}</p>
            <p className="text-muted-foreground">
              {entry.actor?.name ?? "System"} · {entry.entityType} {entry.entityId} · {formatDateTime(entry.createdAt)}
            </p>
          </div>
        ))}
      </div>
      <Pagination pathname="/admin/settings/audit" params={{ q: params.q, action: params.action }} result={logs} />
    </div>
  );
}
