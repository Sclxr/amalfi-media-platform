import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { NoticeBanner } from "@/components/data/notice-banner";
import { StatusBadge } from "@/components/data/status-badge";
import { SetCrumb } from "@/components/shell/crumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import { getActor } from "@/server/auth/guards";
import { billingStatus, getInvoice } from "@/server/services/billing";

export const metadata = { title: "Invoice" };

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const { id } = await params;
  const query = await searchParams;
  const invoice = await getInvoice(actor, id);
  if (!invoice) notFound();
  const stripe = billingStatus();
  return (
    <div className="space-y-6">
      <SetCrumb id={invoice.id} label={invoice.number} />
      <Link className="text-sm text-primary" href="/admin/billing">
        Billing
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">{invoice.number}</h1>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          {invoice.client.firstName} {invoice.client.lastName} · {formatCents(invoice.totalCents)}
        </span>
        <StatusBadge status={invoice.status} />
      </p>
      <div className="flex flex-wrap gap-4 text-sm">
        {invoice.order?.property ? (
          <Link className="text-primary" href={`/admin/listings/${invoice.order.property.id}?tab=billing`}>
            Open listing
          </Link>
        ) : null}
        {invoice.order?.property?.leadId ? (
          <Link className="text-primary" href={`/admin/crm/leads/${invoice.order.property.leadId}`}>
            Open realtor
          </Link>
        ) : (
          <Link className="text-primary" href="/admin/clients">
            {invoice.client.firstName} {invoice.client.lastName}
          </Link>
        )}
        {invoice.order ? (
          <Link className="text-primary" href={`/admin/listings/${invoice.order.propertyId}?tab=billing&shoot=${invoice.order.id}`}>
            Order {invoice.order.number}
          </Link>
        ) : null}
      </div>
      {query.notice ? <NoticeBanner>{query.notice}</NoticeBanner> : null}
      {!stripe.configured ? <p className="text-sm">Stripe is not configured.</p> : null}
      <Card>
        <CardHeader>
          <CardTitle>Lines</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {invoice.lineItems.map((line) => (
            <p key={line.id}>
              {line.description} · {formatCents(line.totalCents)}
            </p>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Receipts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {invoice.payments.length === 0 ? <p className="text-muted-foreground">No receipt yet.</p> : null}
          {invoice.cardFeeCents > 0 ? <p>Card processing fee {formatCents(invoice.cardFeeCents)} on top of {formatCents(invoice.totalCents)}.</p> : null}
          {invoice.payments.map((payment) => (
            <p key={payment.id}>
              {payment.method === "zelle" ? "Zelle" : payment.method === "card" ? "Card" : "Payment"} {formatCents(payment.amountCents)}
              {payment.feeCents > 0 ? ` · fee ${formatCents(payment.feeCents)} · listing ${formatCents(payment.baseCents)}` : ""}
              {payment.note ? ` · ${payment.note}` : ""}
              {payment.receiptUrl ? (
                <>
                  {" "}
                  <a className="text-primary" href={payment.receiptUrl}>
                    Receipt
                  </a>
                </>
              ) : null}
            </p>
          ))}
        </CardContent>
      </Card>
      {invoice.status === "OPEN" || invoice.status === "DRAFT" ? (
        <p className="text-sm text-muted-foreground">
          The realtor pays from the portal invoice. Staff do not start checkout from admin.
          {" "}
          <Link className="text-primary" href={`/portal/invoices/${invoice.id}`}>
            Open portal invoice
          </Link>
        </p>
      ) : null}
      {invoice.order?.property ? (
        <p className="text-sm">
          <Link className="text-primary" href={`/admin/listings/${invoice.order.property.id}?tab=billing`}>
            Open listing billing
          </Link>
        </p>
      ) : null}
    </div>
  );
}
