export type InvoiceLineSource = {
  label: string;
  quantity: number;
  unitPriceCents: number | null;
};

export type BuiltInvoiceLine = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  sortOrder: number;
};

/** Order items, then Travel, then Discount. Line totals sum to the order total when every item is priced. */
export function invoiceLinesFromOrder(input: {
  items: readonly InvoiceLineSource[];
  travelFeeCents: number;
  discountCents: number;
}): BuiltInvoiceLine[] {
  const lines: BuiltInvoiceLine[] = input.items.map((item, index) => ({
    description: item.label,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents ?? 0,
    totalCents: (item.unitPriceCents ?? 0) * item.quantity,
    sortOrder: index,
  }));
  if (input.travelFeeCents > 0) {
    lines.push({
      description: "Travel",
      quantity: 1,
      unitPriceCents: input.travelFeeCents,
      totalCents: input.travelFeeCents,
      sortOrder: lines.length,
    });
  }
  if (input.discountCents > 0) {
    lines.push({
      description: "Discount",
      quantity: 1,
      unitPriceCents: -input.discountCents,
      totalCents: -input.discountCents,
      sortOrder: lines.length,
    });
  }
  return lines;
}

export function invoiceLinesTotal(lines: readonly BuiltInvoiceLine[]) {
  return lines.reduce((sum, line) => sum + line.totalCents, 0);
}
