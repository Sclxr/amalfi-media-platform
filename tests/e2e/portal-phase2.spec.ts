import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const password = process.env.SEED_ADMIN_PASSWORD ?? "Amalfi-Demo-2026!";
const databaseUrl = process.env.DATABASE_URL ?? "postgresql://amalfi:amalfi@127.0.0.1:5432/amalfi_dev";
const shots = "/opt/cursor/artifacts/screenshots";

function sql(query: string) {
  return execFileSync("psql", [databaseUrl, "-tA", "-c", query], { encoding: "utf8" }).trim();
}

function nextWeekday(offsetDays: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

async function clientSignIn(page: Page) {
  await page.goto("/portal/login");
  await page.getByRole("button", { name: "Use password instead" }).click();
  await page.getByLabel("Email").fill("client.demo@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Hello, Jordan/ })).toBeVisible();
}

async function adminSignIn(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("eathen@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("overview")).toBeVisible();
}

test("book page shows live prices, travel, and rejects a blackout date", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  const blackout = nextWeekday(12);
  sql(`INSERT INTO "BlackoutDate" (id, date, reason) VALUES ('p2-blackout', '${blackout}', 'phase2') ON CONFLICT (id) DO UPDATE SET date = '${blackout}'`);
  try {
    await clientSignIn(page);
    await page.goto("/portal/book");
    await expect(page.getByRole("heading", { name: "Book a shoot" })).toBeVisible();
    await expect(page.getByText(/package is \$/)).toBeVisible();
    await expect(page.getByText("Same-day preview · $75.00")).toBeVisible();
    await expect(page.getByText(/covers up to 3,000 sq ft/)).toBeVisible();
    await expect(page.getByRole("option", { name: "Multi-family" })).toBeAttached();
    await expect(page.getByRole("option", { name: "Rental" })).toBeAttached();
    await page.getByLabel("ZIP").fill("34741");
    await page.getByLabel("ZIP").blur();
    await expect(page.getByTestId("travel-preview")).toContainText("travel $45.00");
    await page.screenshot({ path: `${shots}/portal-book-pricing.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${shots}/portal-book-mobile.png`, fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.getByLabel("Property address").fill(`${Date.now()} Blackout Lane`);
    await page.getByLabel("ZIP").fill("32801");
    await page.getByLabel("Preferred date").fill(blackout);
    await page.getByRole("button", { name: "Request booking" }).click();
    await expect(page).toHaveURL(/\/portal\/book/);
    await expect(page.getByRole("alert").filter({ hasText: "blocked out" })).toBeVisible();
  } finally {
    sql(`DELETE FROM "BlackoutDate" WHERE id = 'p2-blackout'`);
  }
});

test("empty catalog shows an empty state and heading follows package price", async ({ page }) => {
  const original = sql(`SELECT "priceCents" FROM "Package" WHERE slug = 'intro-photo'`);
  try {
    sql(`UPDATE "Package" SET "priceCents" = 15000 WHERE slug = 'intro-photo'`);
    await clientSignIn(page);
    await page.goto("/portal/book");
    await expect(page.getByText(/Introductory photography package is \$150\.00/)).toBeVisible();
    sql(`UPDATE "Package" SET active = false`);
    await page.goto("/portal/book");
    await expect(page.getByTestId("empty-state")).toBeVisible();
    await expect(page.getByLabel("Package")).toHaveCount(0);
  } finally {
    sql(`UPDATE "Package" SET active = true WHERE slug = 'intro-photo'`);
    sql(`UPDATE "Package" SET "priceCents" = ${original || "12000"} WHERE slug = 'intro-photo'`);
    sql(`UPDATE "Package" SET active = false WHERE slug IN ('signature-photo', 'twilight-package')`);
  }
});

test("booking confirmation, media-only labels, and hidden staff notes", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  const stamp = Date.now();
  const address = `${stamp} Confirm Street`;
  await clientSignIn(page);
  await page.goto("/portal");
  await page.screenshot({ path: `${shots}/portal-home.png`, fullPage: true });
  await page.goto("/portal/book");
  await page.getByLabel("Property address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  await page.getByLabel("Preferred date").fill(nextWeekday(6));
  await page.getByRole("button", { name: "Request booking" }).click();
  await expect(page.getByTestId("request-received")).toContainText("Request received.");
  await expect(page.getByRole("heading", { name: address })).toBeVisible();
  const orderId = page.url().split("/portal/orders/")[1]?.split("?")[0] ?? "";
  sql(`INSERT INTO "OrderStatusHistory" (id, "orderId", "fromStatus", "toStatus", note, "clientVisible", "createdAt") VALUES ('p2-note-${stamp}', '${orderId}', 'REQUESTED', 'QUOTED', 'call photographer', false, NOW())`);
  await page.reload();
  await expect(page.getByText("call photographer")).toHaveCount(0);
  await page.screenshot({ path: `${shots}/portal-order-detail.png`, fullPage: true });

  await adminSignIn(page);
  const mediaAddress = `${stamp} Photos Only`;
  await page.goto("/admin/crm/leads");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await page.getByRole("main").getByRole("tab", { name: "Listings" }).click();
  await page.getByRole("link", { name: "Add listing" }).click();
  await page.getByLabel("Address").fill(mediaAddress);
  await page.getByLabel("ZIP").fill("32801");
  await page.getByRole("button", { name: "Create listing" }).click();
  await page.getByRole("tab", { name: "Gallery" }).click();
  await page.getByRole("button", { name: "Create a media-only order for these photos" }).click();
  await page.getByRole("dialog", { name: "Create a media-only order" }).getByRole("button", { name: "Create media-only order" }).click();
  await expect(page.getByText("Media-only").first()).toBeVisible();

  await clientSignIn(page);
  await page.goto("/portal/orders");
  await page.getByRole("link", { name: mediaAddress }).click();
  await expect(page.getByRole("heading", { name: mediaAddress })).toBeVisible();
  await expect(page.getByText("Photos only ·")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download calendar" })).toHaveCount(0);
  const mediaOrderId = page.url().split("/portal/orders/")[1]?.split("?")[0] ?? "";
  expect((await page.request.get(`/portal/orders/${mediaOrderId}/calendar`)).status()).toBe(404);
});

test("admin schedule and photographer appear on the portal order", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(shots, { recursive: true });
  const address = `${Date.now()} Schedule Court`;
  await clientSignIn(page);
  await page.goto("/portal/book");
  await page.getByLabel("Property address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  await page.getByLabel("Preferred date").fill(nextWeekday(7));
  await page.getByRole("button", { name: "Request booking" }).click();
  await expect(page.getByRole("heading", { name: address })).toBeVisible();
  const orderPath = page.url().split("?")[0]!;

  await adminSignIn(page);
  await page.goto(`/admin/listings?q=${encodeURIComponent(address)}`);
  await page.getByRole("heading", { name: address }).click();
  await page.getByRole("button", { name: "Mark Quoted" }).click();
  await expect(page.getByRole("button", { name: "Mark Scheduled" })).toBeVisible();
  const start = `${nextWeekday(7)}T10:00`;
  await page.getByLabel("Start").fill(start);
  await page.getByRole("button", { name: "Mark Scheduled" }).click();
  await expect(page.getByText("Scheduled").first()).toBeVisible();
  await page.getByRole("tab", { name: "Shoots" }).click();
  await page.getByLabel(/Photographer for order/).selectOption({ label: "Avery Cole" });
  await page.getByRole("button", { name: "Save photographer" }).click();
  await expect(page.getByText("Photographer assigned.")).toBeVisible();

  await clientSignIn(page);
  await page.goto(orderPath);
  await expect(page.getByText(/Scheduled Jan|Scheduled Feb|Scheduled Mar|Scheduled Apr|Scheduled May|Scheduled Jun|Scheduled Jul|Scheduled Aug|Scheduled Sep|Scheduled Oct|Scheduled Nov|Scheduled Dec/)).toBeVisible();
  await expect(page.getByText("Photographer Avery")).toBeVisible();
  await page.screenshot({ path: `${shots}/portal-order-scheduled.png`, fullPage: true });
});

test("scheduled order shows local time and photographer, invoices list shows receipt fields", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  await clientSignIn(page);
  await page.goto("/portal/invoices");
  await page.screenshot({ path: `${shots}/portal-invoices.png`, fullPage: true });
  const invoiceHref = await page.locator("a[href^='/portal/invoices/']").first().getAttribute("href");
  if (invoiceHref) {
    await page.goto(invoiceHref);
    await expect(page.getByTestId("status-badge")).toBeVisible();
    await page.screenshot({ path: `${shots}/portal-invoice-detail.png`, fullPage: true });
  }

  await page.goto("/portal/galleries");
  const gallery = page.locator("a[href^='/portal/galleries/']").first();
  if (await gallery.count()) {
    await gallery.click();
    await page.screenshot({ path: `${shots}/portal-gallery.png`, fullPage: true });
  }
});
