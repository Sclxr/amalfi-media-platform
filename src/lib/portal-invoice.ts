import { cardProcessingQuote } from "@/lib/card-fee";

export type PortalInvoiceQuote = {
  listingCents: number;
  feeCents: number;
  cardTotalCents: number;
  zelleCents: number;
};

export function portalInvoiceQuote(input: {
  totalCents: number;
  percentBps: number;
  fixedCents: number;
}): PortalInvoiceQuote {
  const card = cardProcessingQuote({
    priceCents: input.totalCents,
    percentBps: input.percentBps,
    fixedCents: input.fixedCents,
  });
  return {
    listingCents: input.totalCents,
    feeCents: card.feeCents,
    cardTotalCents: card.totalCents,
    zelleCents: input.totalCents,
  };
}

export function invoiceStatusCopy(status: string) {
  switch (status) {
    case "OPEN":
      return "This invoice is open and ready to pay.";
    case "PAID":
      return "This invoice is paid.";
    case "VOID":
      return "This invoice was voided and cannot be paid.";
    case "REFUNDED":
      return "This invoice was refunded.";
    case "PARTIALLY_REFUNDED":
      return "This invoice was partially refunded.";
    case "UNCOLLECTIBLE":
      return "This invoice is closed and cannot be paid.";
    case "PARTIALLY_PAID":
      return "This invoice is partially paid. Contact Amalfi Media to finish it.";
    default:
      return "This invoice is not available to pay.";
  }
}

export function canPayInvoice(status: string) {
  return status === "OPEN";
}
