import { BUSINESS_TIME_ZONE, zonedParts, type AvailabilityRuleInput, type BlackoutInput } from "@/lib/scheduling";

export const BOOKING_ZIP = /^\d{5}$/;
export const BOOKING_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type BookingFieldErrors = Partial<Record<"addressLine1" | "city" | "zip" | "preferredDate" | "packageId", string>>;

export function todayInBusinessZone(now = new Date(), timeZone = BUSINESS_TIME_ZONE) {
  return zonedParts(now, timeZone).date;
}

export function weekdayForDate(date: string, timeZone = BUSINESS_TIME_ZONE) {
  const noon = new Date(`${date}T17:00:00.000Z`);
  return zonedParts(noon, timeZone).weekday;
}

export function validateBookingFields(input: {
  addressLine1: string;
  city: string;
  zip: string;
  preferredDate: string;
  packageId: string;
  now?: Date;
  rules: AvailabilityRuleInput[];
  blackouts: BlackoutInput[];
}): { ok: true; preferredDate: string } | { ok: false; error: string; fieldErrors: BookingFieldErrors } {
  const fieldErrors: BookingFieldErrors = {};
  const addressLine1 = input.addressLine1.trim();
  const city = input.city.trim();
  const zip = input.zip.trim();
  if (!addressLine1) fieldErrors.addressLine1 = "Enter the property address.";
  if (!city) fieldErrors.city = "Enter the city.";
  if (!BOOKING_ZIP.test(zip)) fieldErrors.zip = "Enter a 5-digit ZIP code.";
  if (!input.packageId.trim()) fieldErrors.packageId = "Choose an active package.";

  if (!BOOKING_DATE.test(input.preferredDate)) {
    fieldErrors.preferredDate = "Choose a preferred date.";
  } else {
    const today = todayInBusinessZone(input.now);
    if (input.preferredDate < today) {
      fieldErrors.preferredDate = "Choose a date that is today or later.";
    } else if (input.blackouts.some((blackout) => blackout.date === input.preferredDate)) {
      fieldErrors.preferredDate = "That date is blocked out.";
    } else {
      const weekday = weekdayForDate(input.preferredDate);
      if (!input.rules.some((rule) => rule.weekday === weekday)) {
        fieldErrors.preferredDate = "That day is outside the working hours.";
      }
    }
  }

  const first = Object.values(fieldErrors)[0];
  if (first) return { ok: false, error: first, fieldErrors };
  return { ok: true, preferredDate: input.preferredDate };
}

export function normalizeAddressKey(input: { addressLine1: string; city: string; zip: string }) {
  return `${input.addressLine1.trim().toLowerCase()}|${input.city.trim().toLowerCase()}|${input.zip.trim()}`;
}
