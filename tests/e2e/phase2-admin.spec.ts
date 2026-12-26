import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const password = process.env.SEED_ADMIN_PASSWORD ?? "Amalfi-Demo-2026!";
const shots = "/opt/cursor/artifacts/screenshots";

async function signIn(page: import("@playwright/test").Page, email = "eathen@amalfimedia.xyz") {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("overview")).toBeVisible();
}

test("phase 2 hub, calendar, search, billing, and pagination", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);

  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Needs photos" })).toBeVisible();
  await page.screenshot({ path: `${shots}/phase2-today-command-center.png`, fullPage: true });

  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/listings\?queue=open/);
  await expect(page.getByRole("heading", { name: "Listings" })).toBeVisible();

  await page.goto("/admin/billing");
  await page.getByLabel("Search billing").fill("INV-2026-0001");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("link", { name: "INV-2026-0001" })).toBeVisible();
  await page.getByRole("link", { name: "Open listing billing" }).click();
  await expect(page).toHaveURL(/\/admin\/listings\/seed-property-hale\?tab=billing/);
  await page.screenshot({ path: `${shots}/phase2-billing-listing-deeplink.png`, fullPage: true });

  await page.goto("/admin/billing");
  await page.getByRole("link", { name: "INV-2026-0001" }).click();
  await expect(page.getByRole("link", { name: "Open listing", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open realtor" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Order / })).toBeVisible();

  await page.goto("/admin/bookings?view=week&date=2026-12-26");
  await expect(page.getByRole("heading", { name: "Shoots" })).toBeVisible();
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/date=2027-01-02/);
  await page.getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL(/date=2026-12-26/);
  await page.getByRole("link", { name: "Month" }).click();
  await expect(page).toHaveURL(/view=month/);
  await expect(page).toHaveURL(/date=2026-12-26/);
  await page.getByLabel("Calendar date").fill("2026-11-03");
  await page.getByRole("button", { name: "Go" }).click();
  await expect(page).toHaveURL(/date=2026-11-03/);
  await page.screenshot({ path: `${shots}/phase2-shoots-calendar.png`, fullPage: true });

  await page.getByRole("button", { name: "Open search" }).click();
  await page.getByRole("textbox", { name: "Search query" }).fill("1842 Lake Conway");
  const listingHit = page.getByRole("dialog", { name: "Find records" }).getByRole("link", { name: /listing ·/ });
  await expect(listingHit).toBeVisible();
  await page.screenshot({ path: `${shots}/phase2-global-search.png`, fullPage: true });
  await listingHit.click();
  await expect(page).toHaveURL(/\/admin\/listings\/seed-property-hale/);

  await page.goto("/admin/listings");
  await expect(page.getByRole("heading", { name: "Listings" })).toBeVisible();
  await page.screenshot({ path: `${shots}/phase2-paginated-listings.png`, fullPage: true });

  await page.goto("/admin/dev-error");
  await expect(page.getByRole("heading", { name: "This page could not be loaded" })).toBeVisible();
});

test("staff search does not offer settings and forbidden stays distinct from missing", async ({ page }) => {
  await signIn(page, "staff.demo@amalfimedia.xyz");
  await page.getByRole("button", { name: "Open search" }).click();
  await page.getByRole("textbox", { name: "Search query" }).fill("INV-2026-0001");
  await expect(page.getByRole("link", { name: /INV-2026-0001/ })).toBeVisible();
  await page.goto("/admin/settings/catalog");
  await expect(page.getByRole("heading", { name: "You cannot open this page" })).toBeVisible();
  await page.goto("/admin/listings/does-not-exist-id");
  await expect(page.getByRole("heading", { name: "That page is not available" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "You cannot open this page" })).toHaveCount(0);
});
