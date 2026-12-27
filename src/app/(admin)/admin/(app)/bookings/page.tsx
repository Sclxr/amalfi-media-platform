import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/data/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { controlClass } from "@/components/ui/control";
import { calendarHref, parseCalendarDate, parseCalendarView, shiftCalendarDate } from "@/lib/calendar";
import { formatDateTime } from "@/lib/dates";
import { getActor } from "@/server/auth/guards";
import { listCalendar } from "@/server/services/scheduling";

export const metadata = { title: "Shoots" };

function realtorName(booking: {
  order: {
    property: { lead: { firstName: string | null; lastName: string | null } | null };
    client: { firstName: string | null; lastName: string | null };
  };
}) {
  const lead = booking.order.property.lead;
  const name = `${lead?.firstName ?? booking.order.client.firstName ?? ""} ${lead?.lastName ?? booking.order.client.lastName ?? ""}`.trim();
  return name || "Realtor";
}

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const query = await searchParams;
  const view = parseCalendarView(query.view);
  const date = parseCalendarDate(query.date);
  const { range, bookings } = await listCalendar(actor, view, new Date(`${date}T15:00:00.000Z`));
  const previous = shiftCalendarDate(date, view, -1);
  const next = shiftCalendarDate(date, view, 1);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Shoots</h1>
          <p className="mt-2 text-muted-foreground">{range.label} · Orlando time</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Button asChild className="border border-[#d4bc8c] bg-[#111111] text-[#d4bc8c] hover:bg-[#1c1c1c]">
            <Link href="/admin/bookings/new">New shoot</Link>
          </Button>
          <Link className="text-primary" href={calendarHref("day", date)}>
            Day
          </Link>
          <Link className="text-primary" href={calendarHref("week", date)}>
            Week
          </Link>
          <Link className="text-primary" href={calendarHref("month", date)}>
            Month
          </Link>
          <Link className="text-primary" href="/admin/bookings/availability">
            Availability
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Button asChild variant="secondary">
          <Link href={calendarHref(view, previous)}>Previous</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href={calendarHref(view, parseCalendarDate(null))}>Today</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href={calendarHref(view, next)}>Next</Link>
        </Button>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="view" value={view} />
          <label className="text-sm">
            Date
            <input
              type="date"
              name="date"
              defaultValue={date}
              aria-label="Calendar date"
              className={`mt-1 block ${controlClass}`}
            />
          </label>
          <Button type="submit" variant="secondary">
            Go
          </Button>
        </form>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{view[0]?.toUpperCase()}{view.slice(1)}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {bookings.length === 0 ? <EmptyState title="Nothing on the calendar" body="No shoots fall in this range. Book a new shoot or pick another date." /> : null}
          {bookings.map((booking) => (
            <div key={booking.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link className="font-medium text-primary" href={`/admin/listings/${booking.order.property.id}?tab=bookings`}>
                  {booking.order.property.addressLine1}
                </Link>
                <p className="text-muted-foreground">
                  {booking.startAt ? formatDateTime(booking.startAt) : "Preferred date, not scheduled"} · {realtorName(booking)}
                  {booking.photographer ? ` · ${booking.photographer.name}` : " · No photographer assigned"}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
