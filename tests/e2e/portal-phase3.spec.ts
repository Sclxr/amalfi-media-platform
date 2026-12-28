import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { newInviteToken } from "../../src/lib/invite";
import { expectNoOverflow } from "./overflow";

const password = process.env.SEED_ADMIN_PASSWORD ?? "Amalfi-Demo-2026!";
const databaseUrl = process.env.DATABASE_URL ?? "postgresql://amalfi:amalfi@127.0.0.1:5432/amalfi_dev";
const shots = "/opt/cursor/artifacts/screenshots";

function sql(query: string) {
  return execFileSync("psql", [databaseUrl, "-tA", "-c", query], { encoding: "utf8" }).trim();
}

function codeFor(email: string) {
  const value = sql(`SELECT value->>'code' FROM "AppSetting" WHERE key = 'dev.portalOtp:${email}'`);
  expect(value, email).toMatch(/^\d{6}$/);
  return value;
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

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.evaluate((value) => localStorage.setItem("theme", value), theme);
  await page.reload();
  if (theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
  else await expect(page.locator("html")).not.toHaveClass(/dark/);
}

async function otpSignIn(page: Page, email: string, heading: RegExp) {
  await page.goto("/portal/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel("Sign-in code")).toBeVisible();
  await page.getByLabel("Sign-in code").fill(codeFor(email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: heading })).toBeVisible({ timeout: 20_000 });
}

test("health probe stays a public ok payload", async ({ request }) => {
  const response = await request.get("/portal/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});

test("forgot and reset password keep the portal auth chrome", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  await page.goto("/portal/forgot-password");
  await expect(page.getByTestId("portal-forgot-password")).toBeVisible();
  await expect(page.getByText("AMALFI")).toBeVisible();
  await expect(page.getByRole("button", { name: "Toggle color theme" })).toBeVisible();
  await page.screenshot({ path: `${shots}/portal-forgot-password.png`, fullPage: true });

  await page.goto("/portal/reset-password");
  await expect(page.getByTestId("portal-reset-password")).toBeVisible();
  await expect(page.getByText("AMALFI")).toBeVisible();
  await expect(page.getByRole("button", { name: "Toggle color theme" })).toBeVisible();
  await page.screenshot({ path: `${shots}/portal-reset-password.png`, fullPage: true });
});

test("a valid invite keeps a generic OG title and asks for the email", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  const { token, tokenHash } = newInviteToken();
  const inviteId = `p3-invite-${Date.now()}`;
  const clientId = sql(`SELECT id FROM "Client" WHERE email = 'client.demo@amalfimedia.xyz'`);
  sql(
    `INSERT INTO "ListingInvite" (id, "clientId", "propertyId", "tokenHash", "expiresAt", "createdAt") VALUES ('${inviteId}', '${clientId}', 'seed-property-hale', '${tokenHash}', NOW() + interval '2 days', NOW())`,
  );
  try {
    await page.goto(`/portal/invite?token=${encodeURIComponent(token)}`);
    await expect(page.getByRole("heading", { name: "Gallery invite" })).toBeVisible();
    await expect(page.getByText("1842 Lake Conway Shore")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue("");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Gallery invite · Amalfi Media");
    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute("content");
    expect(ogTitle).not.toContain("1842 Lake Conway Shore");
    const ogDescription = await page.locator('meta[property="og:description"]').getAttribute("content");
    expect(ogDescription).not.toContain("1842 Lake Conway Shore");
    await page.screenshot({ path: `${shots}/portal-invite-generic-og.png`, fullPage: true });
  } finally {
    sql(`DELETE FROM "ListingInvite" WHERE id = '${inviteId}'`);
  }
});

test("portal home, galleries nav, empty states, and sign-out", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(shots, { recursive: true });
  await clientSignIn(page);
  await setTheme(page, "light");
  await page.goto("/portal");
  await expect(page.getByRole("heading", { name: /Hello, Jordan/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Portal" }).getByRole("link", { name: "Galleries" }).first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Portal" }).getByRole("link", { name: "Home" }).first()).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.screenshot({ path: `${shots}/portal-home-light.png`, fullPage: true });
  await setTheme(page, "dark");
  await page.screenshot({ path: `${shots}/portal-home-dark.png`, fullPage: true });
  await setTheme(page, "light");

  await page.goto("/portal/galleries");
  await expect(page.getByRole("heading", { name: "Galleries" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Portal" }).getByRole("link", { name: "Galleries" }).first()).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.screenshot({ path: `${shots}/portal-galleries-list.png`, fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/portal");
  await expectNoOverflow(page);
  await page.screenshot({ path: `${shots}/portal-home-mobile.png`, fullPage: true });
  await page.getByRole("button", { name: "Account" }).click();
  const account = page.getByRole("dialog", { name: "Account" });
  await expect(account).toBeVisible();
  await expect(account.getByRole("link", { name: "Book" })).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await account.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(account).toHaveCount(0);
  await page.screenshot({ path: `${shots}/portal-account-closed-mobile.png`, fullPage: true });

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/portal");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/portal\/login/);
  const blocked = await page.request.get("/portal", { maxRedirects: 0 });
  expect(blocked.status()).toBe(307);
  expect(blocked.headers().location).toContain("/portal/login");
});

test("a new client sees empty galleries, invoices, and a Book CTA on orders", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  const stamp = Date.now();
  const email = `empty-${stamp}@example.com`;
  const userId = sql(`SELECT gen_random_uuid()`);
  const clientId = `p3empty${stamp}`;
  sql(
    `INSERT INTO "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt") VALUES ('${userId}', 'Empty Client', '${email}', true, 'CLIENT', NOW(), NOW())`,
  );
  sql(
    `INSERT INTO "Client" (id, "userId", "firstName", "lastName", email, "allowUnpaidDownloads", "createdAt", "updatedAt") VALUES ('${clientId}', '${userId}', 'Empty', 'Client', '${email}', false, NOW(), NOW())`,
  );
  try {
    await otpSignIn(page, email, /Hello, Empty/);
    await page.goto("/portal/galleries");
    await expect(page.getByRole("heading", { name: "No published galleries yet" })).toBeVisible();
    await page.screenshot({ path: `${shots}/portal-galleries-empty.png`, fullPage: true });
    await page.goto("/portal/invoices");
    await expect(page.getByRole("heading", { name: "No invoices yet" })).toBeVisible();
    await page.screenshot({ path: `${shots}/portal-invoices-empty.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/portal/orders");
    await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Book a shoot" })).toBeVisible();
    await expectNoOverflow(page);
    await page.screenshot({ path: `${shots}/portal-orders-empty-mobile.png`, fullPage: true });
    await page.goto("/portal/invoices");
    await expectNoOverflow(page);
    await page.screenshot({ path: `${shots}/portal-invoices-empty-mobile.png`, fullPage: true });
  } finally {
    sql(`DELETE FROM "Client" WHERE id = '${clientId}'`);
    sql(`DELETE FROM "session" WHERE "userId" = '${userId}'`);
    sql(`DELETE FROM "user" WHERE id = '${userId}'`);
  }
});

test("home recent orders stop at five and link to the full list", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  const stamp = Date.now();
  const clientId = sql(`SELECT id FROM "Client" WHERE email = 'client.demo@amalfimedia.xyz'`);
  const existing = Number(sql(`SELECT count(*) FROM "Order" WHERE "clientId" = '${clientId}' AND "archivedAt" IS NULL`));
  const needed = Math.max(0, 8 - existing);
  try {
    for (let index = 0; index < needed; index += 1) {
      sql(
        `INSERT INTO "Order" (id, "clientId", "propertyId", status, "subtotalCents", "totalCents", "internalNotes", "createdAt", "updatedAt") VALUES ('p3ord${stamp}${index}', '${clientId}', 'seed-property-hale', 'REQUESTED', 0, 0, 'phase3-recent-${stamp}-${index}', NOW(), NOW())`,
      );
    }
    await clientSignIn(page);
    await page.goto("/portal");
    await expect(page.getByRole("heading", { name: "Recent orders" })).toBeVisible();
    await expect(page.locator("a[href^='/portal/orders/']")).toHaveCount(5);
    await expect(page.getByRole("link", { name: "View all orders" })).toHaveAttribute("href", "/portal/orders");
    await page.screenshot({ path: `${shots}/portal-home-recent-orders.png`, fullPage: true });
    await page.goto("/portal/orders");
    expect(await page.locator("a[href^='/portal/orders/']").count()).toBeGreaterThanOrEqual(8);
    await page.screenshot({ path: `${shots}/portal-orders-list.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/portal/orders");
    await expectNoOverflow(page);
    await page.screenshot({ path: `${shots}/portal-orders-mobile.png`, fullPage: true });
  } finally {
    sql(`DELETE FROM "Order" WHERE "internalNotes" LIKE 'phase3-recent-${stamp}-%'`);
  }
});

test("gallery lightbox, crumbs, cover alt, watermark, and paid notice", async ({ page, browser }) => {
  test.setTimeout(120_000);
  mkdirSync(shots, { recursive: true });
  const address = `${Date.now()} Phase Three Court`;
  const tall = await sharp({
    create: { width: 800, height: 1400, channels: 3, background: { r: 48, g: 92, b: 128 } },
  })
    .png()
    .toBuffer();

  await adminSignIn(page);
  await page.goto("/admin/crm/leads");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await page.getByRole("main").getByRole("tab", { name: "Listings" }).click();
  await page.getByRole("link", { name: "Add listing" }).click();
  await page.getByLabel("Address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  await page.getByRole("button", { name: "Create listing" }).click();
  await expect(page.getByRole("heading", { name: address })).toBeVisible();
  await page.getByRole("tab", { name: "Gallery" }).click();
  await page.getByRole("button", { name: "Create a media-only order for these photos" }).click();
  await page.getByRole("dialog", { name: "Create a media-only order" }).getByRole("button", { name: "Create media-only order" }).click();
  await page.getByLabel("Gallery file").setInputFiles({ name: "front.png", mimeType: "image/png", buffer: tall });
  await page.getByRole("button", { name: "Upload photos" }).click();
  await expect(page.getByRole("button", { name: "front.png", exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Published for the client.").first()).toBeVisible();

  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await clientSignIn(guestPage);
  await guestPage.goto("/portal/galleries");
  await expect(guestPage.getByRole("img", { name: `${address} preview` })).toBeVisible();
  await guestPage.screenshot({ path: `${shots}/portal-galleries-cover.png`, fullPage: true });
  await guestPage.getByRole("link", { name: address }).click();
  await expect(guestPage.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Galleries");
  await expect(guestPage.getByRole("heading", { name: address })).toBeVisible();
  await guestPage.screenshot({ path: `${shots}/portal-gallery-detail.png`, fullPage: true });

  const galleryUrl = guestPage.url().split("?")[0]!;
  await guestPage.goto(`${galleryUrl}?paid=1`);
  await expect(guestPage.getByRole("status").filter({ hasText: /Payment/ })).toBeVisible();

  const previewSrc = await guestPage.getByRole("img", { name: "front.png" }).getAttribute("src");
  const preview = await guestPage.request.get(previewSrc ?? "");
  expect(preview.headers()["x-preview-watermark"]).toBe("true");

  await guestPage.setViewportSize({ width: 390, height: 844 });
  await guestPage.goto(galleryUrl);
  await expectNoOverflow(guestPage);
  await guestPage.screenshot({ path: `${shots}/portal-gallery-mobile.png`, fullPage: true });
  await guestPage.getByRole("button", { name: "front.png" }).click();
  const lightbox = guestPage.getByRole("dialog", { name: "front.png" });
  await expect(lightbox).toBeVisible();
  const image = guestPage.getByTestId("lightbox-image");
  await expect(image).toBeVisible();
  await expect
    .poll(async () => (await image.boundingBox())?.height ?? 0)
    .toBeGreaterThan(844 * 0.5);
  await guestPage.screenshot({ path: `${shots}/portal-gallery-lightbox-mobile.png`, fullPage: true });
  await guestPage.keyboard.press("Tab");
  expect(await lightbox.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await guestPage.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);

  await guestPage.setViewportSize({ width: 1280, height: 720 });
  await guestPage.goto("/portal/invoices");
  await guestPage.screenshot({ path: `${shots}/portal-invoices-list.png`, fullPage: true });
  const invoiceHref = await guestPage.locator("a[href^='/portal/invoices/']").first().getAttribute("href");
  expect(invoiceHref).toBeTruthy();
  await guestPage.goto(invoiceHref!);
  await expect(guestPage.getByTestId("status-badge")).toContainText("Paid");
  await expect(guestPage.getByText("PAID", { exact: true })).toHaveCount(0);
  await guestPage.goto(`${invoiceHref}?paid=1`);
  await expect(guestPage.getByRole("status").filter({ hasText: "Payment received" })).toBeVisible();
  await guestPage.screenshot({ path: `${shots}/portal-invoice-paid-notice.png`, fullPage: true });
  await guest.close();
});

test("a refunded invoice badge uses the Refunded label and danger status", async ({ page }) => {
  const stamp = Date.now();
  const clientId = sql(`SELECT id FROM "Client" WHERE email = 'client.demo@amalfimedia.xyz'`);
  const invoiceId = `p3ref${stamp}`;
  sql(
    `INSERT INTO "Invoice" (id, number, "clientId", status, "subtotalCents", "totalCents", "createdAt", "updatedAt") VALUES ('${invoiceId}', 'INV-P3-${stamp}', '${clientId}', 'REFUNDED', 12000, 12000, NOW(), NOW())`,
  );
  try {
    await clientSignIn(page);
    await page.goto("/portal/invoices");
    const badge = page.getByRole("link", { name: new RegExp(`INV-P3-${stamp}`) }).locator('[data-status="REFUNDED"]');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText("Refunded");
    await expect(badge).toHaveClass(/destructive/);
    await page.goto(`/portal/invoices/${invoiceId}`);
    await expect(page.getByTestId("status-badge")).toHaveAttribute("data-status", "REFUNDED");
    await expect(page.getByTestId("status-badge")).toHaveText("Refunded");
  } finally {
    sql(`DELETE FROM "Invoice" WHERE id = '${invoiceId}'`);
  }
});

test("booking errors are announced and selects have explicit labels", async ({ page }) => {
  const blackout = (() => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + 14);
    while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
  })();
  sql(`INSERT INTO "BlackoutDate" (id, date, reason) VALUES ('p3-blackout', '${blackout}', 'phase3') ON CONFLICT (id) DO UPDATE SET date = '${blackout}'`);
  try {
    await clientSignIn(page);
    await page.goto("/portal/book");
    await expect(page.getByLabel("Property type")).toBeVisible();
    await expect(page.getByLabel("Package")).toBeVisible();
    await page.getByLabel("Property address").fill(`${Date.now()} Alert Lane`);
    await page.getByLabel("ZIP").fill("32801");
    await page.getByLabel("Preferred date").fill(blackout);
    await page.getByRole("button", { name: "Request booking" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "blocked out" }).first()).toBeVisible();
  } finally {
    sql(`DELETE FROM "BlackoutDate" WHERE id = 'p3-blackout'`);
  }
});
