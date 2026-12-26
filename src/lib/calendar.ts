import { BUSINESS_TIME_ZONE, zonedParts } from "@/lib/scheduling";

export type CalendarView = "day" | "week" | "month";

export function parseCalendarView(value?: string | null): CalendarView {
  if (value === "day" || value === "month") return value;
  return "week";
}

export function parseCalendarDate(value?: string | null, fallback = new Date()): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return zonedParts(fallback, BUSINESS_TIME_ZONE).date;
}

export function calendarAnchor(date: string): Date {
  return new Date(`${date}T15:00:00.000Z`);
}

function addUtcDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function monthStart(date: string) {
  return `${date.slice(0, 8)}01`;
}

function nextMonthStart(date: string) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  if (month === 12) return `${year + 1}-01-01`;
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

function shiftMonth(date: string, delta: number) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const shifted = new Date(Date.UTC(year, month - 1 + delta, 1));
  const lastDay = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 0)).getUTCDate();
  const clamped = Math.min(day, lastDay);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
}

export function shiftCalendarDate(date: string, view: CalendarView, direction: -1 | 1): string {
  if (view === "month") return shiftMonth(date, direction);
  const anchor = new Date(`${date}T00:00:00.000Z`);
  const days = view === "week" ? 7 * direction : direction;
  return addUtcDays(anchor, days).toISOString().slice(0, 10);
}

export function calendarRange(view: string, anchor: Date) {
  const parts = zonedParts(anchor, BUSINESS_TIME_ZONE);
  const start = new Date(`${parts.date}T00:00:00.000Z`);
  if (view === "day") {
    return { start, end: addUtcDays(start, 1), label: parts.date, date: parts.date };
  }
  if (view === "month") {
    const startDate = monthStart(parts.date);
    const endDate = nextMonthStart(parts.date);
    const label = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${startDate}T00:00:00.000Z`),
    );
    return {
      start: new Date(`${startDate}T00:00:00.000Z`),
      end: new Date(`${endDate}T00:00:00.000Z`),
      label,
      date: parts.date,
    };
  }
  const weekStart = addUtcDays(start, -parts.weekday);
  const weekEnd = addUtcDays(weekStart, 7);
  return {
    start: weekStart,
    end: weekEnd,
    label: `${weekStart.toISOString().slice(0, 10)} week`,
    date: parts.date,
  };
}

export function calendarHref(view: CalendarView, date: string) {
  const params = new URLSearchParams({ view, date });
  return `/admin/bookings?${params.toString()}`;
}
