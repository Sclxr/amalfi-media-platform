import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { chooseInvoiceZelleAction, payInvoiceAction } from "@/app/(portal)/portal/(app)/invoices/[id]/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NoticeBanner } from "@/components/data/notice-banner";
import { StatusBadge } from "@/components/data/status-badge";
import { PortalCrumbs } from "@/components/portal/portal-crumbs";
import { formatCents } from "@/lib/money";
import { downloadAccessCopy } from "@/lib/gallery-access";
import { canPayInvoice, invoiceStatusCopy, portalInvoiceQuote } from "@/lib/portal-invoice";
import { getActor } from "@/server/auth/guards";
import { billingStatus } from "@/server/services/billing";
import { clientScope } from "@/server/db/scoped";
import { prisma } from "@/server/db/prisma";
import { getEnv } from "@/server/env";

export const metadata = { title: "Invoice" };

export default async function PortalInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; paid?: string; cancelled?: string; zelle?: string }>;
}) {
  const actor = await getActor();
  if (!actor?.clientId) redirect("/portal/login");
  const { id } = await params;
  const query = await searchParams;
  const scoped = await clientScope(actor).invoices.get(id);
  if (!scoped) notFound();
  const invoice = await prisma.invoice.findFirst({
    where: { id: scoped.id, clientId: actor.clientId, status: { not: "DRAFT" } },
    include: {
      lineItems: { orderBy: { sortOrder: "asc" } },
      payments: true,
      order: { include: { property: true, galleries: { where: { status: "PUBLISHED" }, take: 1 } } },
    },
  });
  if (!invoice) notFound();
  const stripe = billingStatus();
  const env = getEnv();
  const quote = portalInvoiceQuote({
    totalCents: invoice.totalCents,
    percentBps: env.cardFeePercentBps,
    fixedCents: env.cardFeeFixedCents,
  });
  const payable = canPayInvoice(invoice.status);
  const awaitingZelle = invoice.order?.collection === "AWAITING_ZELLE" && payable;
  const gallery = invoice.order?.galleries[0];
  const accessCopy = downloadAccessCopy(
    invoice.status === "PAID" && invoice.amountRefundedCents > 0 ? "PARTIALLY_REFUNDED" : invoice.status,
  );
  return (
    <div className="space-y-6">
      <PortalCrumbs
        items={[
          { href: "/portal", label: "Home" },
          { href: "/portal/invoices", label: "Invoices" },
          { label: invoice.number },
        ]}
      />
      <h1 className="text-3xl font-semibold tracking-tight">{invoice.number}</h1>
      <p className="text-sm text-muted-foreground">
        {formatCents(invoice.totalCents)} · <StatusBadge status={invoice.status} />
      </p>
      {query.cancelled ? <NoticeBanner>Checkout was cancelled. You can pay when you are ready.</NoticeBanner> : null}
      {query.paid && invoice.status === "PAID" ? <NoticeBanner>Payment received. This invoice is paid.</NoticeBanner> : null}
      {query.paid && invoice.status !== "PAID" ? <NoticeBanner>Payment is processing. Refresh in a moment.</NoticeBanner> : null}
      {query.notice ? <NoticeBanner>{query.notice}</NoticeBanner> : null}
      <p className="text-sm">{invoiceStatusCopy(invoice.status)}</p>
      {accessCopy ? <NoticeBanner>{accessCopy}</NoticeBanner> : null}
      {invoice.lineItems.map((line) => (
        <p key={line.id} className="text-sm">
          {line.description} · {formatCents(line.totalCents)}
        </p>
      ))}
      {invoice.amountRefundedCents > 0 ? <p className="text-sm">Amount refunded {formatCents(invoice.amountRefundedCents)}</p> : null}
      {invoice.cardFeeCents > 0 ? (
        <p className="text-sm">Card processing fee {formatCents(invoice.cardFeeCents)} on top of {formatCents(invoice.totalCents)}.</p>
      ) : null}
      {invoice.payments.map((payment) => (
        <p key={payment.id} className="text-sm">
          {payment.method === "zelle" ? "Paid by Zelle" : payment.method === "card" ? "Paid by card" : "Payment"} {formatCents(payment.amountCents)}
          {payment.feeCents > 0 ? ` · fee ${formatCents(payment.feeCents)}` : ""}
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
      {payable ? (
        <Card>
          <CardHeader>
            <CardTitle>Pay this invoice</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p>Listing price {formatCents(quote.listingCents)}</p>
            <p>Card processing fee {formatCents(quote.feeCents)}</p>
            <p className="text-base font-semibold">Card total {formatCents(quote.cardTotalCents)}</p>
            {env.zellePhone ? <p>Zelle, no card fee {formatCents(quote.zelleCents)}</p> : null}
            <div className="flex flex-wrap gap-2">
              {stripe.configured ? (
                <form action={payInvoiceAction.bind(null, invoice.id)}>
                  <Button type="submit">Pay with Stripe</Button>
                </form>
              ) : (
                <p className="text-sm">Stripe is not configured.</p>
              )}
              {env.zellePhone && invoice.orderId ? (
                <form action={chooseInvoiceZelleAction.bind(null, invoice.id)}>
                  <Button type="submit" variant="secondary">
                    Pay with Zelle, no card fee
                  </Button>
                </form>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              Paying confirms the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy</Link>.
            </p>
          </CardContent>
        </Card>
      ) : null}
      {awaitingZelle && env.zellePhone ? (
        <div className="space-y-2 rounded-md border border-border p-4" data-testid="zelle-instructions">
          <p className="font-medium">Pay with Zelle, no card fee</p>
          <p>
            Send {formatCents(quote.zelleCents)} via Zelle to {env.zellePhone}.
          </p>
          <p>Then text that number once you have sent it.</p>
          <p>
            Put {invoice.order?.property.addressLine1 ?? invoice.number} and invoice {invoice.number} in the memo.
          </p>
          <p className="text-muted-foreground">Downloads stay locked until Amalfi confirms the Zelle payment.</p>
        </div>
      ) : null}
      {gallery ? (
        <Link className="text-sm text-primary" href={`/portal/galleries/${gallery.id}`}>
          Open gallery
        </Link>
      ) : null}
    </div>
  );
}
