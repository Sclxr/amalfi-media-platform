"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { getActor } from "@/server/auth/guards";
import { createInvoiceForOrder, startCheckout } from "@/server/services/billing";
import { setTrustedDownloads } from "@/server/services/galleries";

async function actorOr(path: string) {
  const actor = await getActor();
  if (!actor) redirect(path);
  return actor;
}

export async function createInvoiceAction(formData: FormData) {
  const actor = await actorOr("/admin/login");
  const result = await createInvoiceForOrder(actor, String(formData.get("orderId") ?? ""));
  if ("error" in result && result.error) redirect(`/admin/billing?notice=${encodeURIComponent(result.error)}`);
  if ("id" in result) redirect(`/admin/billing/${result.id}`);
}

export async function checkoutAction(invoiceId: string) {
  const actor = await actorOr("/portal/login");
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

export async function trustedAction(formData: FormData) {
  const actor = await actorOr("/admin/login");
  await setTrustedDownloads(
    actor,
    String(formData.get("clientId") ?? ""),
    formData.get("allow") === "on",
    formData.get("trustedAfterRefund") === "on",
  );
  const returnTo = String(formData.get("returnTo") ?? "");
  redirect(returnTo.startsWith("/admin/clients") ? returnTo : "/admin/clients");
}
