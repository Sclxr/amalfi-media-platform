import { describe, expect, it } from "vitest";
import { dateInputToUtc, formatDate, toDateInputValue } from "@/lib/dates";
import { PROPERTY_TYPE_LABELS, PROPERTY_TYPES } from "@/lib/listing";
import { friendlyStatus, statusTone } from "@/components/data/status-badge";
import { SHOOT_PROPERTY_TYPES } from "@/schemas/shoot";

describe("phase 4 date storage", () => {
  it("stores a calendar date so Eastern still shows that day", () => {
    const stored = dateInputToUtc("2026-03-09");
    expect(stored?.toISOString()).toBe("2026-03-09T17:00:00.000Z");
    expect(formatDate(stored)).toBe("Mar 9, 2026");
    expect(toDateInputValue(stored)).toBe("2026-03-09");
  });

  it("keeps a winter Eastern evening on the chosen day", () => {
    const stored = dateInputToUtc("2026-01-15");
    expect(formatDate(stored)).toBe("Jan 15, 2026");
    expect(formatDate(new Date("2026-01-15T00:00:00.000Z"))).toBe("Jan 14, 2026");
  });
});

describe("phase 4 property types", () => {
  it("shares every schema type, including multi-family, with the shoot form", () => {
    expect(PROPERTY_TYPES).toEqual([...SHOOT_PROPERTY_TYPES]);
    expect(PROPERTY_TYPES).toContain("MULTI_FAMILY");
    expect(PROPERTY_TYPE_LABELS.MULTI_FAMILY).toBe("Multi-family");
  });
});

describe("phase 4 status tones", () => {
  it("gives active listing statuses distinct tones", () => {
    expect(statusTone("SCHEDULED")).toBe("primary");
    expect(statusTone("READY_FOR_DELIVERY")).toBe("warning");
    expect(statusTone("DELIVERED")).toBe("success");
    expect(statusTone("CANCELLED")).toBe("danger");
    expect(new Set(["SCHEDULED", "READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"].map(statusTone)).size).toBe(4);
    expect(friendlyStatus("READY_FOR_DELIVERY")).toBe("Ready for delivery");
    expect(friendlyStatus("CANCELLED")).toBe("Cancelled");
  });
});
