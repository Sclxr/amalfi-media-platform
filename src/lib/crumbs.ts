const STATIC: Record<string, string | null> = {
  admin: "Today",
  listings: "Listings",
  bookings: "Shoots",
  billing: "Billing",
  orders: "Orders",
  crm: null,
  leads: "Realtors",
  brokerages: "Brokerages",
  clients: "Clients",
  marketing: "Marketing",
  settings: "Settings",
  catalog: "Catalog",
  staff: "Staff",
  audit: "Audit",
  "api-keys": "API keys",
  media: "Media",
  availability: "Availability",
  "follow-ups": "Follow-ups",
  campaigns: "Campaigns",
  templates: "Templates",
  suppression: "Suppression",
  import: "Import",
  email: "Email",
  transactional: "Transactional email",
  new: "New",
  edit: "Edit",
  account: "Account",
  preview: "Preview",
};

export type Crumb = { label: string; href: string };

export function isRecordId(part: string) {
  if (part in STATIC) return false;
  return part.length >= 12 || part.startsWith("seed-");
}

export function crumbTrail(pathname: string, labels: Record<string, string>): Crumb[] {
  const parts = pathname.split("/").filter(Boolean);
  const crumbs: Crumb[] = [];
  let href = "";
  for (const part of parts) {
    href += `/${part}`;
    const named = labels[part];
    if (named) {
      crumbs.push({ label: named, href });
      continue;
    }
    if (part in STATIC) {
      const label = STATIC[part];
      if (label) crumbs.push({ label, href: part === "admin" ? "/admin" : href });
      continue;
    }
    if (isRecordId(part)) continue;
    crumbs.push({
      label: part
        .split("-")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" "),
      href,
    });
  }
  if (crumbs.length === 0) return [{ label: "Today", href: "/admin" }];
  return crumbs;
}

/** Midnight at the start of the calendar day in America/New_York. */
export function startOfEasternDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(read("year"), read("month") - 1, read("day"), read("hour"), read("minute"), read("second"));
  const offset = asUtc - now.getTime();
  const midnight = Date.UTC(read("year"), read("month") - 1, read("day"), 0, 0, 0);
  return new Date(midnight - offset);
}
