"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { getActor } from "@/server/auth/guards";
import { chooseZellePayment, startCheckout } from "@/server/services/billing";
import { prisma } from "@/server/db/prisma";

export async function payInvoiceAction(invoiceId: string) {
  const actor = await getActor();
  if (!actor?.clientId) redirect("/portal/login");
  try {
    const result = await startCheckout(actor, invoiceId);
    if ("url" in result && result.url) redirect(result.url);
    const message = "error" in result ? result.error : "Stripe is not configured.";
    redirect(`/portal/invoices/${invoiceId}?notice=${encodeURIComponent(message ?? "Stripe is not configured.")}`);
  } catch (error) {
    unstable_rethrow(error);
    redirect(`/portal/invoices/${invoiceId}?notice=${encodeURIComponent("Checkout did not start.")}`);
  }
}

export async function chooseInvoiceZelleAction(invoiceId: string) {
  const actor = await getActor();
  if (!actor?.clientId) redirect("/portal/login");
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, clientId: actor.clientId, status: "OPEN" },
    select: { id: true, orderId: true },
  });
  if (!invoice?.orderId) {
    redirect(`/portal/invoices/${invoiceId}?notice=${encodeURIComponent("This invoice cannot be paid with Zelle.")}`);
  }
  const result = await chooseZellePayment(actor, invoice.orderId);
  const notice = "error" in result && result.error ? result.error : "Awaiting Zelle";
  redirect(`/portal/invoices/${invoiceId}?zelle=1&notice=${encodeURIComponent(notice)}`);
}
