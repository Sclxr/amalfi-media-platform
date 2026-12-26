import { describe, expect, it } from "vitest";
import { calendarRange, parseCalendarDate, shiftCalendarDate } from "@/lib/calendar";
import { paginateItems, parsePage, PAGE_SIZE } from "@/lib/pagination";

describe("calendar range", () => {
  it("uses the real month and keeps the selected date when the view changes", () => {
    const anchor = new Date("2026-12-26T15:00:00.000Z");
    const month = calendarRange("month", anchor);
    expect(month.start.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(month.end.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(month.label).toBe("December 2026");
    expect(parseCalendarDate("2026-12-26")).toBe("2026-12-26");
    expect(shiftCalendarDate("2026-12-26", "month", 1)).toBe("2027-01-26");
    expect(shiftCalendarDate("2026-01-31", "month", 1)).toBe("2026-02-28");
    const week = calendarRange("week", anchor);
    expect(week.end.getTime() - week.start.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
  });
});

describe("pagination", () => {
  it("pages a list at the default size", () => {
    const rows = Array.from({ length: 51 }, (_, index) => index + 1);
    const first = paginateItems(rows, 1);
    const second = paginateItems(rows, 2);
    expect(PAGE_SIZE).toBe(50);
    expect(parsePage("2")).toBe(2);
    expect(first.items).toHaveLength(50);
    expect(first.total).toBe(51);
    expect(second.items).toEqual([51]);
    expect(second.page).toBe(2);
  });
});
