import Link from "next/link";
import { redirect } from "next/navigation";
import { createInvoiceAction } from "@/app/(admin)/admin/(app)/billing/actions";
import { EmptyState } from "@/components/data/empty-state";
import { NoticeBanner } from "@/components/data/notice-banner";
import { Pagination } from "@/components/data/pagination";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { controlClass } from "@/components/ui/control";
import { Input } from "@/components/ui/input";
import { formatCents } from "@/lib/money";
import { getActor } from "@/server/auth/guards";
import { billingStatus, listInvoices } from "@/server/services/billing";
import { listInvoiceableOrders } from "@/server/services/orders";

export const metadata = { title: "Billing" };

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; q?: string; status?: string; page?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const query = await searchParams;
  const [invoices, orders, stripe] = await Promise.all([
    listInvoices(actor, query),
    listInvoiceableOrders(actor),
    Promise.resolve(billingStatus()),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Billing</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {stripe.configured
            ? "Checkout uses Stripe. Card numbers stay at Stripe."
            : "Stripe is not configured. Invoices can still be created. Checkout stays off until keys are set."}
        </p>
      </div>
      {query.notice ? <NoticeBanner>{query.notice}</NoticeBanner> : null}
      <form className="grid gap-3 md:grid-cols-[1fr_180px_auto]" method="get">
        <Input name="q" defaultValue={query.q ?? ""} placeholder="Search invoice, realtor, or address" aria-label="Search billing" />
        <select name="status" defaultValue={query.status ?? ""} aria-label="Invoice status" className={controlClass}>
          <option value="">All invoices</option>
          <option value="DRAFT">Draft</option>
          <option value="OPEN">Open</option>
          <option value="unpaid">Unpaid</option>
          <option value="PAID">Paid</option>
          <option value="VOID">Void</option>
        </select>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {invoices.items.length === 0 ? <EmptyState title="No invoices match" body="Try another search, or create an invoice from a listing." /> : null}
          {invoices.items.map((invoice) => {
            const address = invoice.order?.property?.addressLine1;
            const listingHref = invoice.order?.property ? `/admin/listings/${invoice.order.property.id}?tab=billing` : null;
            return (
              <article key={invoice.id} className="rounded-2xl border border-border p-4">
                <Link className="block min-h-12" href={`/admin/billing/${invoice.id}`}>
                  <span className="block break-words text-base font-medium text-primary">{address ?? `${invoice.client.firstName} ${invoice.client.lastName}`}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{invoice.number}</span>
                </Link>
                <p className="mt-2">
                  {formatCents(invoice.totalCents)} · <StatusBadge status={invoice.status} />
                </p>
                {listingHref ? (
                  <Link className="mt-2 inline-flex min-h-12 items-center text-sm text-primary" href={listingHref}>
                    Open listing billing
                  </Link>
                ) : null}
              </article>
            );
          })}
        </CardContent>
      </Card>
      <Pagination pathname="/admin/billing" params={{ q: query.q, status: query.status }} result={invoices} />
      {orders.length > 0 ? (
        <form action={createInvoiceAction} className="flex flex-wrap items-end gap-3">
          <label className="block w-full min-w-0 text-sm">
            Order
            <select name="orderId" className={`mt-1 block ${controlClass}`} required>
              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.property.addressLine1}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary">
            Create invoice
          </Button>
        </form>
      ) : null}
    </div>
  );
}
