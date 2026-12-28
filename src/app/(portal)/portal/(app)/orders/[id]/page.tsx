import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { NoticeBanner } from "@/components/data/notice-banner";
import { PortalCrumbs } from "@/components/portal/portal-crumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { clientOrderLabel } from "@/lib/order-status";
import { getActor } from "@/server/auth/guards";
import { portalOrderForClient } from "@/server/services/orders";

export const metadata = { title: "Order" };

export default async function PortalOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ requested?: string; reused?: string }>;
}) {
  const actor = await getActor();
  if (!actor?.clientId) redirect("/portal/login");
  const { id } = await params;
  const query = await searchParams;
  const order = await portalOrderForClient(actor.clientId, id);
  if (!order) notFound();
  const booking = order.bookings[0];
  const photographer = booking?.photographer?.name.trim().split(/\s+/)[0];
  const canCalendar = Boolean(booking?.startAt || order.preferredDate) && !order.isMediaOnly;
  const invoice = order.invoices[0];
  const gallery = order.galleries[0];
  return (
    <div className="space-y-6">
      <PortalCrumbs
        items={[
          { href: "/portal", label: "Home" },
          { href: "/portal/orders", label: "Orders" },
          { label: order.property.addressLine1 },
        ]}
      />
      {query.requested ? (
        <div data-testid="request-received">
          <NoticeBanner>
            Request received. Amalfi will confirm the shoot time.
            {query.reused ? " This listing was already on file, so the new request was added to it." : ""}
          </NoticeBanner>
        </div>
      ) : null}
      <div>
        <h1 className="break-words text-[1.75rem] font-semibold leading-tight tracking-tight sm:text-4xl">{order.property.addressLine1}</h1>
        <p className="mt-2 text-muted-foreground">
          {order.isMediaOnly ? "Photos only" : clientOrderLabel(order.status)} · {formatCents(order.totalCents)}
          {order.isMediaOnly ? "" : ` · travel ${formatCents(order.travelFeeCents)}`}
        </p>
        {booking?.startAt ? <p className="mt-1 text-sm">Scheduled {formatDateTime(booking.startAt)}</p> : null}
        {photographer ? <p className="text-sm">Photographer {photographer}</p> : null}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {order.items.map((item) => (
            <p key={item.id}>
              {item.label}
              {item.unitPriceCents === null ? " · quote" : ` · ${formatCents(item.unitPriceCents)}`}
            </p>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {order.history.map((entry) => (
            <p key={entry.id}>
              {clientOrderLabel(entry.toStatus)}
              {entry.clientVisible && entry.note ? ` · ${entry.note}` : ""}
            </p>
          ))}
        </CardContent>
      </Card>
      <div className="flex flex-wrap gap-4 text-sm">
        {canCalendar ? (
          <Link className="text-primary" href={`/portal/orders/${order.id}/calendar`}>
            Download calendar
          </Link>
        ) : null}
        {invoice ? (
          <Link className="text-primary" href={`/portal/invoices/${invoice.id}`}>
            Invoice {invoice.number}
          </Link>
        ) : null}
        {gallery ? (
          <Link className="text-primary" href={`/portal/galleries/${gallery.id}`}>
            Open gallery
          </Link>
        ) : null}
      </div>
    </div>
  );
}
