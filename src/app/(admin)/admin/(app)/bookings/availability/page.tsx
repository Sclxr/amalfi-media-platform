import Link from "next/link";
import { redirect } from "next/navigation";
import {
  addBlackoutAction,
  addRuleAction,
  deleteBlackoutAction,
  deleteRuleAction,
  updateBlackoutAction,
  updateRuleAction,
} from "@/app/(admin)/admin/(app)/orders/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { can } from "@/lib/permissions";
import { getActor } from "@/server/auth/guards";
import { listAvailability } from "@/server/services/scheduling";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function minutes(value: number) {
  const hour = Math.floor(value / 60);
  const minute = value % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export const metadata = { title: "Availability" };

export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const query = await searchParams;
  const { rules, blackouts } = await listAvailability(actor);
  const canManage = can(actor, "settings.manage");
  return (
    <div className="space-y-6">
      <Link className="text-sm text-primary" href="/admin/bookings">
        Bookings
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Availability</h1>
      {query.notice ? <p className="rounded-md border border-border px-4 py-3 text-sm">{query.notice}</p> : null}
      <Card>
        <CardHeader>
          <CardTitle>Working hours</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {rules.map((rule) =>
            canManage ? (
              <div key={rule.id} className="border-t border-border py-3">
              <p>
                {DAYS[rule.weekday]} {minutes(rule.startMin)}–{minutes(rule.endMin)}
              </p>
              <form action={updateRuleAction} className="mt-3 grid gap-3 md:grid-cols-5">
                <input type="hidden" name="id" value={rule.id} />
                <label className="text-sm">
                  Weekday
                  <select name="weekday" className="mt-1 h-12 w-full rounded-xl border border-border bg-card px-3" defaultValue={rule.weekday} aria-label={`Weekday for ${DAYS[rule.weekday]} hours`}>
                    {DAYS.map((day, index) => (
                      <option key={day} value={index}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="space-y-2">
                  <Label htmlFor={`start-${rule.id}`}>Start</Label>
                  <Input id={`start-${rule.id}`} name="start" type="time" defaultValue={minutes(rule.startMin)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`end-${rule.id}`}>End</Label>
                  <Input id={`end-${rule.id}`} name="end" type="time" defaultValue={minutes(rule.endMin)} required />
                </div>
                <Button className="self-end" type="submit" variant="secondary">
                  Save hours
                </Button>
                <Button className="self-end" type="submit" variant="destructive" formAction={deleteRuleAction}>
                  Delete hours
                </Button>
              </form>
              </div>
            ) : (
              <p key={rule.id}>
                {DAYS[rule.weekday]} {minutes(rule.startMin)}–{minutes(rule.endMin)}
              </p>
            ),
          )}
          <form action={addRuleAction} className="grid gap-3 md:grid-cols-4">
            <label className="text-sm">
              Weekday
              <select name="weekday" className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3" defaultValue="1">
                {DAYS.map((day, index) => (
                  <option key={day} value={index}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-2">
              <Label htmlFor="start">Start</Label>
              <Input id="start" name="start" type="time" defaultValue="09:00" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end">End</Label>
              <Input id="end" name="end" type="time" defaultValue="17:00" required />
            </div>
            <Button className="self-end" type="submit" variant="secondary">
              Add hours
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Blackout dates</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {blackouts.length === 0 ? <p className="text-muted-foreground">No blackout dates.</p> : null}
          {blackouts.map((blackout) =>
            canManage ? (
              <div key={blackout.id} className="border-t border-border py-3">
              <p>
                {blackout.date.toISOString().slice(0, 10)} {blackout.reason ? `· ${blackout.reason}` : ""}
              </p>
              <form action={updateBlackoutAction} className="mt-3 flex flex-wrap items-end gap-3">
                <input type="hidden" name="id" value={blackout.id} />
                <div className="space-y-2">
                  <Label htmlFor={`date-${blackout.id}`}>Date</Label>
                  <Input id={`date-${blackout.id}`} name="date" type="date" defaultValue={blackout.date.toISOString().slice(0, 10)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`reason-${blackout.id}`}>Reason</Label>
                  <Input id={`reason-${blackout.id}`} name="reason" defaultValue={blackout.reason ?? ""} />
                </div>
                <Button type="submit" variant="secondary">
                  Save blackout
                </Button>
                <Button type="submit" variant="destructive" formAction={deleteBlackoutAction}>
                  Delete blackout
                </Button>
              </form>
              </div>
            ) : (
              <p key={blackout.id}>
                {blackout.date.toISOString().slice(0, 10)} {blackout.reason ? `· ${blackout.reason}` : ""}
              </p>
            ),
          )}
          <form action={addBlackoutAction} className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="date">Date</Label>
              <Input id="date" name="date" type="date" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reason">Reason</Label>
              <Input id="reason" name="reason" placeholder="Holiday" />
            </div>
            <Button type="submit" variant="secondary">
              Add blackout
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
