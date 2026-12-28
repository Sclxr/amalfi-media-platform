import Link from "next/link";
import { forbidden, notFound, redirect } from "next/navigation";
import { trustedAction } from "@/app/(admin)/admin/(app)/billing/actions";
import { NoticeBanner } from "@/components/data/notice-banner";
import { StatusBadge } from "@/components/data/status-badge";
import { SetCrumb } from "@/components/shell/crumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import { adminOrderLabel } from "@/lib/order-status";
import { can } from "@/lib/permissions";
import { getActor } from "@/server/auth/guards";
import { getClientRecord } from "@/server/services/galleries";

export const metadata = { title: "Client" };

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  if (!can(actor, "settings.manage")) forbidden();
  const { id } = await params;
  const query = await searchParams;
  const client = await getClientRecord(actor, id);
  if (!client) notFound();
  const name = `${client.firstName} ${client.lastName}`.trim();
  const realtors = [
    ...(client.lead ? [client.lead] : []),
    ...client.properties.map((property) => property.lead).filter((lead): lead is NonNullable<typeof lead> => Boolean(lead)),
  ].filter((lead, index, all) => all.findIndex((item) => item.id === lead.id) === index);
  const refunded = client.invoices.some((invoice) => invoice.status === "REFUNDED");
  const portalStatus = client.user
    ? client.user.disabledAt
      ? "Portal account disabled"
      : client.user.emailVerified
        ? "Portal account claimed"
        : "Portal account created, email not verified"
    : "No portal account yet";
  return (
    <div className="space-y-6">
      <SetCrumb id={client.id} label={name} />
      <Link className="text-sm text-primary" href="/admin/clients">
        Clients
      </Link>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>
        <p className="mt-2 text-muted-foreground">{client.email}</p>
      </div>
      {query.notice ? <NoticeBanner>{query.notice}</NoticeBanner> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Portal and downloads</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p data-testid="portal-status">{portalStatus}</p>
            <form action={trustedAction} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="clientId" value={client.id} />
              <input type="hidden" name="returnTo" value={`/admin/clients/${client.id}`} />
              <label className="flex items-center gap-2">
                <input type="checkbox" name="allow" defaultChecked={client.allowUnpaidDownloads} />
                Allow unpaid downloads
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="trustedAfterRefund" defaultChecked={client.trustedAfterRefund} />
                Allow downloads after a full refund
              </label>
              <Button type="submit" variant="secondary" size="sm">
                Save
              </Button>
            </form>
            <p className="text-muted-foreground">
              Trusted flag: {client.allowUnpaidDownloads ? "on" : "off"}
              {client.trustedAfterRefund ? " · after refund: on" : " · after refund: off"}
            </p>
            {refunded ? (
              <p className="text-sm text-destructive" data-testid="refund-trusted-warning">
                This client has a refunded invoice. Trusted downloads stay locked after a full refund unless you also allow downloads after a refund.
              </p>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Linked realtors</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {realtors.length === 0 ? <p className="text-muted-foreground">No realtor linked.</p> : null}
            {realtors.map((realtor) => (
              <p key={realtor.id}>
                <Link className="text-primary" href={`/admin/crm/leads/${realtor.id}`}>
                  {`${realtor.firstName ?? ""} ${realtor.lastName ?? ""}`.trim() || "Realtor"}
                </Link>
              </p>
            ))}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Listings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {client.properties.length === 0 ? <p className="text-muted-foreground">No listings.</p> : null}
          {client.properties.map((property) => (
            <p key={property.id}>
              <Link className="text-primary" href={`/admin/listings/${property.id}`}>
                {property.addressLine1}
              </Link>
              {` · ${property.city} ${property.zip}`}
            </p>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {client.invoices.length === 0 ? <p className="text-muted-foreground">No invoices.</p> : null}
          {client.invoices.map((invoice) => (
            <p key={invoice.id}>
              <Link className="text-primary" href={`/admin/billing/${invoice.id}`}>
                {invoice.number}
              </Link>{" "}
              · <StatusBadge status={invoice.status} />
              {can(actor, "billing.read") ? ` · ${formatCents(invoice.totalCents)}` : ""}
              {invoice.order?.property.addressLine1 ? ` · ${invoice.order.property.addressLine1}` : ""}
            </p>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Galleries</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {client.galleries.length === 0 ? <p className="text-muted-foreground">No galleries.</p> : null}
          {client.galleries.map((gallery) => (
            <p key={gallery.id}>
              <Link className="text-primary" href={`/admin/listings/${gallery.property.id}?tab=gallery`}>
                {gallery.title}
              </Link>{" "}
              · {gallery.status.toLowerCase()} · {gallery.property.addressLine1}
            </p>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Orders</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {client.orders.length === 0 ? <p className="text-muted-foreground">No orders.</p> : null}
          {client.orders.map((order) => (
            <p key={order.id}>
              <Link className="text-primary" href={`/admin/listings/${order.property.id}?tab=billing`}>
                Order {order.number}
              </Link>{" "}
              · {order.isMediaOnly ? "Media-only" : adminOrderLabel(order.status)} · {order.property.addressLine1}
            </p>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
