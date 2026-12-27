import Link from "next/link";
import { redirect } from "next/navigation";
import { completeTaskAction } from "@/app/(admin)/admin/(app)/crm/growth-actions";
import { EmptyState } from "@/components/data/empty-state";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { controlClass } from "@/components/ui/control";
import { formatDate } from "@/lib/dates";
import { getActor } from "@/server/auth/guards";
import { listFollowUpQueue } from "@/server/services/outreach";

export const metadata = { title: "Follow-ups" };

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<{ owner?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const params = await searchParams;
  const { leads, tasks, owners, scope } = await listFollowUpQueue(actor, { owner: params.owner });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Follow-ups</h1>
        <p className="mt-2 text-muted-foreground">Realtors due in the next seven days, including anything overdue, and open tasks.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Queue</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {leads.length === 0 ? <EmptyState title="Nothing is due" body="Realtors with a follow-up in the next seven days appear here." /> : null}
          {leads.map((lead) => (
            <div key={lead.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <Link className="font-medium text-primary" href={`/admin/crm/leads/${lead.id}`}>
                  {lead.firstName} {lead.lastName}
                </Link>
                <p className="text-muted-foreground">
                  {formatDate(lead.nextFollowUpAt)} · {lead.brokerage?.name ?? "No brokerage"}
                </p>
              </div>
              <StatusBadge status={lead.status} />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Tasks</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {actor.role === "ADMIN" ? (
            <form method="get" className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                Show
                <select name="owner" defaultValue={scope} aria-label="Task owner filter" className={`mt-1 block ${controlClass}`}>
                  <option value="mine">My tasks</option>
                  <option value="all">All users</option>
                  {owners.map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" variant="secondary">
                Filter
              </Button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">Showing my tasks.</p>
          )}
          {tasks.length === 0 ? <EmptyState title="No open tasks" body="Add a follow-up from a realtor page." /> : null}
          {tasks.map((task) => (
            <form key={task.id} action={completeTaskAction} className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <p className="font-medium">{task.note}</p>
                <p className="text-muted-foreground">
                  {formatDate(task.dueAt)}
                  {task.lead ? ` · ${task.lead.firstName} ${task.lead.lastName}` : ""}
                  {` · ${task.user.name}`}
                </p>
              </div>
              <input type="hidden" name="id" value={task.id} />
              <Button type="submit" variant="secondary" size="sm">
                Complete
              </Button>
            </form>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
