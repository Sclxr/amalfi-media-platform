import { describe, expect, it } from "vitest";
import { validateBookingFields } from "@/lib/booking-request";
import { downloadAccessCopy, galleryDownloadDecision } from "@/lib/gallery-access";
import { bookingIcs } from "@/lib/ics";
import { invoiceLinesFromOrder, invoiceLinesTotal } from "@/lib/invoice-lines";
import { travelFeeForZip } from "@/lib/scheduling";

const rules = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startMin: 9 * 60, endMin: 17 * 60 }));

describe("portal phase 2 booking rules", () => {
  it("rejects a past date, a blackout, a blank address, and a bad ZIP", () => {
    const base = {
      addressLine1: "10 Oak",
      city: "Orlando",
      zip: "32801",
      preferredDate: "2026-12-29",
      packageId: "pkg",
      now: new Date("2026-12-28T15:00:00.000Z"),
      rules,
      blackouts: [{ date: "2026-12-30" }],
    };
    expect(validateBookingFields({ ...base, preferredDate: "2026-12-27" }).ok).toBe(false);
    expect(validateBookingFields({ ...base, preferredDate: "2026-12-30" }).ok).toBe(false);
    expect(validateBookingFields({ ...base, addressLine1: "  " }).ok).toBe(false);
    expect(validateBookingFields({ ...base, zip: "abc" }).ok).toBe(false);
    expect(validateBookingFields({ ...base, preferredDate: "2027-01-02" }).ok).toBe(false);
    expect(validateBookingFields(base).ok).toBe(true);
  });

  it("does not treat a $0 empty ZIP list as a free catch-all", () => {
    expect(
      travelFeeForZip("34741", [
        { name: "Orlando core", zipCodes: ["32801"], travelFeeCents: 0, active: true },
        { name: "Greater Central Florida", zipCodes: [], travelFeeCents: 0, active: true },
      ]).matched,
    ).toBe(false);
    expect(
      travelFeeForZip("34741", [
        { name: "Orlando core", zipCodes: ["32801"], travelFeeCents: 0, active: true },
        { name: "Greater Central Florida", zipCodes: [], travelFeeCents: 4500, active: true },
      ]),
    ).toMatchObject({ matched: true, travelFeeCents: 4500 });
  });
});

describe("portal phase 2 invoices and downloads", () => {
  it("adds Travel and Discount so lines sum to the order total", () => {
    const lines = invoiceLinesFromOrder({
      items: [{ label: "Introductory photography", quantity: 1, unitPriceCents: 12000 }],
      travelFeeCents: 2500,
      discountCents: 1000,
    });
    expect(lines.map((line) => line.description)).toEqual(["Introductory photography", "Travel", "Discount"]);
    expect(invoiceLinesTotal(lines)).toBe(13500);
  });

  it("locks trusted downloads after a full refund unless staff re-enable them", () => {
    expect(galleryDownloadDecision({ requirePaid: true, allowUnpaidDownloads: true, invoiceStatus: "OPEN" }).allowed).toBe(true);
    expect(galleryDownloadDecision({ requirePaid: true, allowUnpaidDownloads: true, invoiceStatus: "REFUNDED" }).allowed).toBe(false);
    expect(
      galleryDownloadDecision({
        requirePaid: true,
        allowUnpaidDownloads: true,
        trustedAfterRefund: true,
        invoiceStatus: "REFUNDED",
      }).reason,
    ).toBe("trusted-client");
    expect(galleryDownloadDecision({ requirePaid: true, allowUnpaidDownloads: false, invoiceStatus: "PARTIALLY_REFUNDED" }).allowed).toBe(true);
    expect(downloadAccessCopy("PARTIALLY_REFUNDED")).toContain("Downloads stay available");
  });

  it("omits DTSTART when there is no start and no preferred date", () => {
    const body = bookingIcs({ uid: "media", summary: "Photos" });
    expect(body).not.toContain("DTSTART");
  });
});
