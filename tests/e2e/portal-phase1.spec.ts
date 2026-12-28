import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "../../src/lib/password-hash";
import { expectNoOverflow } from "./overflow";

const password = process.env.SEED_ADMIN_PASSWORD ?? "Amalfi-Demo-2026!";
const databaseUrl = process.env.DATABASE_URL ?? "postgresql://amalfi:amalfi@127.0.0.1:5432/amalfi_dev";
const shots = "/opt/cursor/artifacts/screenshots";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

function sql(query: string) {
  return execFileSync("psql", [databaseUrl, "-tA", "-c", query], { encoding: "utf8" }).trim();
}

function codeFor(email: string) {
  const value = sql(`SELECT value->>'code' FROM "AppSetting" WHERE key = 'dev.portalOtp:${email}'`);
  expect(value, email).toMatch(/^\d{6}$/);
  return value;
}

async function adminSignIn(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("eathen@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("overview")).toBeVisible();
}

async function clientPasswordSignIn(page: Page) {
  await page.goto("/portal/login");
  await page.getByRole("button", { name: "Use password instead" }).click();
  await page.getByLabel("Email").fill("client.demo@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Hello, Jordan/ })).toBeVisible();
}

test("public password signup is closed and a planted password cannot sign in", async ({ page, request }) => {
  mkdirSync(shots, { recursive: true });
  const stamp = Date.now();
  const email = `planted-${stamp}@example.com`;
  const planted = "Planted-Pass-2026!";
  const signup = await request.post("/portal/api/auth/sign-up/email", {
    data: { name: "Planted", email, password: planted },
  });
  expect(signup.status()).toBeGreaterThanOrEqual(400);

  const userId = sql(`SELECT gen_random_uuid()`);
  const hashed = await hashPassword(planted);
  sql(`INSERT INTO "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt") VALUES ('${userId}', 'Planted', '${email}', false, 'CLIENT', NOW(), NOW())`);
  sql(`INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt") VALUES (gen_random_uuid(), '${userId}', 'credential', '${userId}', '${hashed.replace(/'/g, "''")}', NOW(), NOW())`);

  await page.goto("/portal/login");
  await page.getByRole("button", { name: "Use password instead" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(planted);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Hello,/ })).toHaveCount(0);

  await page.goto("/portal/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel("Sign-in code")).toBeVisible();
  await page.getByLabel("Sign-in code").fill(codeFor(email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Hello, Planted/ })).toBeVisible({ timeout: 20_000 });

  await page.goto("/portal/login");
  await page.getByRole("button", { name: "Use password instead" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(planted);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Hello,/ })).toHaveCount(0);
  expect(sql(`SELECT count(*) FROM "account" WHERE "userId" = '${userId}' AND "providerId" = 'credential'`)).toBe("0");
});

test("an unverified password cannot claim an invite", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const email = `claim-${stamp}@example.com`;
  const address = `${stamp} Claim Way`;
  await adminSignIn(page);
  await page.goto("/admin/crm/leads/new");
  await page.getByLabel("First name").fill("Avery");
  await page.getByLabel("Last name").fill("Claim");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Create realtor" }).click();
  await expect(page.getByRole("heading", { name: "Avery Claim" })).toBeVisible();
  await page.getByRole("main").getByRole("tab", { name: "Listings" }).click();
  await page.getByRole("link", { name: "Add listing" }).click();
  await page.getByLabel("Address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  await page.getByRole("button", { name: "Create listing" }).click();
  await expect(page.getByRole("heading", { name: address })).toBeVisible();
  await page.getByRole("tab", { name: "Gallery" }).click();
  await page.getByRole("button", { name: "Create a media-only order for these photos" }).click();
  await page.getByRole("dialog", { name: "Create a media-only order" }).getByRole("button", { name: "Create media-only order" }).click();
  await page.getByLabel("Gallery file").setInputFiles({ name: "front.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Upload photos" }).click();
  await expect(page.getByRole("button", { name: "front.png", exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Published for the client.").first()).toBeVisible();
  await page.getByRole("tab", { name: "Overview" }).click();
  await page.locator("#listing-edit").getByRole("button", { name: `Actions for ${address}` }).click();
  await page.getByRole("menuitem", { name: "Copy invite link" }).click();
  const inviteUrl = await page.getByLabel("Invite link").inputValue();

  const userId = sql(`SELECT gen_random_uuid()`);
  const hashed = await hashPassword("Invite-Claim-2026!");
  sql(`INSERT INTO "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt") VALUES ('${userId}', 'Avery Claim', '${email}', false, 'CLIENT', NOW(), NOW())`);
  sql(`INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt") VALUES (gen_random_uuid(), '${userId}', 'credential', '${userId}', '${hashed.replace(/'/g, "''")}', NOW(), NOW())`);

  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await guestPage.goto(`/portal/login?invite=${new URL(inviteUrl).searchParams.get("token")}`);
  await guestPage.getByRole("button", { name: "Use password instead" }).click();
  await guestPage.getByLabel("Email").fill(email);
  await guestPage.getByLabel("Password").fill("Invite-Claim-2026!");
  await guestPage.getByRole("button", { name: "Sign in" }).click();
  await expect(guestPage.getByRole("heading", { name: address })).toHaveCount(0);
  expect(sql(`SELECT "userId" IS NULL FROM "Client" WHERE lower(email) = '${email}'`)).toBe("t");

  await guestPage.goto(inviteUrl);
  await guestPage.getByLabel("Email").fill(email);
  await guestPage.getByRole("button", { name: "Email me a code" }).click();
  await expect(guestPage.getByLabel("Sign-in code")).toBeVisible();
  await guestPage.getByLabel("Sign-in code").fill(codeFor(email));
  await guestPage.getByRole("button", { name: "Sign in" }).click();
  await expect(guestPage.getByRole("heading", { name: address })).toBeVisible({ timeout: 20_000 });
  await guest.close();
});

test("open invoices show the card fee, Zelle, and payment return banners", async ({ page, browser }) => {
  test.setTimeout(90_000);
  mkdirSync(shots, { recursive: true });
  const address = `${Date.now()} Invoice Pay Way`;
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
  await page.getByLabel("Gallery file").setInputFiles({ name: "front.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Upload photos" }).click();
  await expect(page.getByRole("button", { name: "front.png", exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("tab", { name: "Orders & Billing" }).click();
  await page.getByRole("button", { name: "Edit price" }).click();
  await page.getByLabel(/^Package for order/).selectOption({ label: "Introductory photography · $120.00" });
  await page.getByRole("button", { name: "Use package" }).click();
  await expect(page.getByText("Price saved.")).toBeVisible();
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page.getByRole("link", { name: /INV-/ }).first()).toBeVisible();
  const invoiceNumber = (await page.getByRole("link", { name: /INV-/ }).first().textContent())?.trim() ?? "";
  const invoiceId = sql(`SELECT id FROM "Invoice" WHERE number = '${invoiceNumber}'`);

  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await clientPasswordSignIn(guestPage);
  await guestPage.goto(`/portal/invoices/${invoiceId}`);
  await expect(guestPage.getByText("Listing price $120.00")).toBeVisible();
  await expect(guestPage.getByText("Card processing fee $3.89")).toBeVisible();
  await expect(guestPage.getByText("Card total $123.89")).toBeVisible();
  await expect(guestPage.getByRole("button", { name: "Pay with Stripe" })).toBeVisible();
  await expect(guestPage.getByRole("button", { name: "Pay with Zelle, no card fee" })).toBeVisible();
  await guestPage.screenshot({ path: `${shots}/portal-invoice-open-light.png`, fullPage: true });

  await guestPage.goto(`/portal/invoices/${invoiceId}?cancelled=1`);
  await expect(guestPage.getByText("Checkout was cancelled. You can pay when you are ready.")).toBeVisible();
  await guestPage.screenshot({ path: `${shots}/portal-invoice-cancelled.png`, fullPage: true });
  await guestPage.goto(`/portal/invoices/${invoiceId}?paid=1`);
  await expect(guestPage.getByText("Payment is processing. Refresh in a moment.")).toBeVisible();
  await guestPage.screenshot({ path: `${shots}/portal-invoice-paid.png`, fullPage: true });

  await guestPage.goto(`/portal/invoices/${invoiceId}`);
  await guestPage.getByRole("button", { name: "Pay with Zelle, no card fee" }).click();
  await expect(guestPage.getByTestId("zelle-instructions")).toBeVisible();
  expect(sql(`SELECT collection FROM "Order" WHERE "propertyId" = (SELECT id FROM "Property" WHERE "addressLine1" = '${address}')`)).toBe("AWAITING_ZELLE");
  const galleryId = sql(`SELECT id FROM "Gallery" WHERE "propertyId" = (SELECT id FROM "Property" WHERE "addressLine1" = '${address}')`);
  expect((await guestPage.request.get(`/portal/galleries/${galleryId}/zip`)).status()).toBe(402);

  sql(`UPDATE "Invoice" SET status = 'VOID' WHERE id = '${invoiceId}'`);
  await guestPage.goto(`/portal/invoices/${invoiceId}`);
  await expect(guestPage.getByRole("button", { name: "Pay with Stripe" })).toHaveCount(0);
  await expect(guestPage.getByText("This invoice was voided and cannot be paid.")).toBeVisible();
  sql(`UPDATE "Invoice" SET status = 'REFUNDED' WHERE id = '${invoiceId}'`);
  await guestPage.goto(`/portal/invoices/${invoiceId}`);
  await expect(guestPage.getByRole("button", { name: "Pay with Stripe" })).toHaveCount(0);
  await guest.close();
});

test("a draft shoot invoice stays hidden until Send quote", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const address = `${Date.now()} Draft Quote Ave`;
  await adminSignIn(page);
  await page.goto("/admin/bookings/new");
  await page.getByPlaceholder("Jordan Hale").fill("Jordan Hale");
  await page.getByRole("button", { name: /Jordan Hale/ }).click();
  await page.getByLabel("Street address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  await page.getByRole("button", { name: "Save shoot" }).click();
  await expect(page.getByTestId("shoot-booked")).toBeVisible();
  const invoiceId = sql(`SELECT i.id FROM "Invoice" i JOIN "Order" o ON o.id = i."orderId" JOIN "Property" p ON p.id = o."propertyId" WHERE p."addressLine1" = '${address}'`);
  expect(sql(`SELECT status FROM "Invoice" WHERE id = '${invoiceId}'`)).toBe("DRAFT");

  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await clientPasswordSignIn(guestPage);
  await guestPage.goto("/portal/invoices");
  await expect(guestPage.getByText(address)).toHaveCount(0);
  await guestPage.goto(`/portal/invoices/${invoiceId}`);
  await expect(guestPage.getByTestId("portal-not-found")).toBeVisible();
  await expect(guestPage.getByRole("button", { name: "Pay with Stripe" })).toHaveCount(0);

  await page.goto(`/admin/listings?q=${encodeURIComponent(address)}`);
  await page.getByRole("link", { name: address }).click();
  await page.getByRole("tab", { name: "Gallery" }).click();
  await page.getByLabel("Gallery file").setInputFiles({ name: "front.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Upload photos" }).click();
  await expect(page.getByRole("button", { name: "front.png", exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Published for the client.").first()).toBeVisible();
  await page.getByRole("tab", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Send quote" }).click();
  await page.getByRole("dialog", { name: "Send quote" }).getByRole("button", { name: "Send quote" }).click();
  await expect(page.getByText(/Logged for|Quote sent|did not deliver/)).toBeVisible({ timeout: 20_000 });
  expect(sql(`SELECT status FROM "Invoice" WHERE id = '${invoiceId}'`)).toBe("OPEN");
  await guestPage.goto("/portal/invoices");
  await expect(guestPage.getByText(address)).toBeVisible();
  await guest.close();
});

test("mobile portal navigation reaches Book and Invoices", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  await clientPasswordSignIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/portal");
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Account" }).click();
  const book = page.getByRole("dialog", { name: "Account" }).getByRole("link", { name: "Book" });
  const invoices = page.getByRole("dialog", { name: "Account" }).getByRole("link", { name: "Invoices" });
  await expect(book).toBeVisible();
  await expect(invoices).toBeVisible();
  expect((await book.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect((await invoices.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: `${shots}/portal-mobile-nav.png`, fullPage: true });
  await book.click();
  await expect(page.getByRole("heading", { name: "Book a shoot" })).toBeVisible();
  await page.goto("/portal");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("dialog", { name: "Account" }).getByRole("link", { name: "Invoices" }).click();
  await expect(page.getByRole("heading", { name: "Invoices" })).toBeVisible();
  await expectNoOverflow(page);
});

test("portal 404 stays inside the portal shell", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  await clientPasswordSignIn(page);
  await page.goto("/portal/orders/does-not-exist");
  await expect(page.getByTestId("portal-not-found")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to portal" })).toHaveAttribute("href", "/portal");
  await expect(page.getByRole("navigation", { name: "Portal" }).first()).toBeVisible();
  await page.screenshot({ path: `${shots}/portal-404.png`, fullPage: true });
});

test("an archived client is locked out until restore", async ({ page, browser }) => {
  test.setTimeout(60_000);
  mkdirSync(shots, { recursive: true });
  const clientId = sql(`SELECT id FROM "Client" WHERE email = 'client.demo@amalfimedia.xyz'`);
  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await clientPasswordSignIn(guestPage);
  await adminSignIn(page);
  await page.goto(`/admin/clients?q=Jordan`);
  await page.getByRole("button", { name: "Actions for Jordan Hale" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await page.getByRole("dialog", { name: "Archive Jordan Hale" }).getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("Archived.")).toBeVisible();
  await guestPage.goto("/portal");
  await expect(guestPage.getByTestId("portal-closed-account")).toBeVisible();
  await expect(guestPage.getByRole("heading", { name: "This account is closed" })).toBeVisible();
  await guestPage.screenshot({ path: `${shots}/portal-archived-client.png`, fullPage: true });
  await page.goto("/admin/clients?view=archived&q=Jordan");
  await page.getByRole("button", { name: "Actions for Jordan Hale" }).click();
  await page.getByRole("menuitem", { name: "Restore" }).click();
  await expect(page.getByText("Restored.")).toBeVisible();
  await guestPage.goto("/portal");
  await expect(guestPage.getByRole("heading", { name: /Hello, Jordan/ })).toBeVisible();
  expect(sql(`SELECT "archivedAt" IS NULL FROM "Client" WHERE id = '${clientId}'`)).toBe("t");
  await guest.close();
});

test("a client sign-in without a client row sees a finish-setup screen", async ({ page }) => {
  const stamp = Date.now();
  const email = `nolink-${stamp}@example.com`;
  const userId = sql(`SELECT gen_random_uuid()`);
  sql(`INSERT INTO "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt") VALUES ('${userId}', 'No Link', '${email}', true, 'CLIENT', NOW(), NOW())`);
  await page.goto("/portal/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel("Sign-in code")).toBeVisible();
  await page.getByLabel("Sign-in code").fill(codeFor(email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("portal-closed-account")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Finish setting up your portal" })).toBeVisible();
  await expect(page.getByText(/Internal Server Error|Application error/i)).toHaveCount(0);
});

test("a forged session cookie still redirects to login", async ({ request }) => {
  const response = await request.get("/portal", { headers: { cookie: "foo_session_token=1" }, maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toContain("/portal/login");
});

test("paid gallery downloads a single photo and a zip", async ({ page, browser }) => {
  test.setTimeout(90_000);
  mkdirSync(shots, { recursive: true });
  const address = `${Date.now()} Photo Download Way`;
  await adminSignIn(page);
  await page.goto("/admin/crm/leads");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await page.getByRole("main").getByRole("tab", { name: "Listings" }).click();
  await page.getByRole("link", { name: "Add listing" }).click();
  await page.getByLabel("Address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  await page.getByRole("button", { name: "Create listing" }).click();
  await page.getByRole("tab", { name: "Gallery" }).click();
  await page.getByRole("button", { name: "Create a media-only order for these photos" }).click();
  await page.getByRole("dialog", { name: "Create a media-only order" }).getByRole("button", { name: "Create media-only order" }).click();
  await page.getByLabel("Gallery file").setInputFiles({ name: "front.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Upload photos" }).click();
  await expect(page.getByRole("button", { name: "front.png", exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("tab", { name: "Orders & Billing" }).click();
  await page.getByRole("button", { name: "Edit price" }).click();
  await page.getByLabel(/^Package for order/).selectOption({ label: "Introductory photography · $120.00" });
  await page.getByRole("button", { name: "Use package" }).click();
  await page.getByRole("button", { name: "Create invoice" }).click();
  const invoiceNumber = (await page.getByRole("link", { name: /INV-/ }).first().textContent())?.trim() ?? "";
  await page.getByRole("button", { name: "Mark paid (Zelle)" }).click();
  const dialog = page.getByRole("dialog", { name: "Mark paid (Zelle)" });
  await dialog.getByRole("button", { name: "Confirm Zelle payment" }).click();
  await expect(page.getByText("Zelle payment recorded. Downloads are unlocked.")).toBeVisible();

  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await clientPasswordSignIn(guestPage);
  await guestPage.goto("/portal/galleries");
  await guestPage.getByRole("link", { name: address }).click();
  await expect(guestPage.getByRole("link", { name: "Download all (ZIP)" })).toBeVisible();
  await guestPage.getByRole("button", { name: "front.png" }).click();
  await expect(guestPage.getByRole("link", { name: "Download", exact: true })).toBeVisible();
  await guestPage.screenshot({ path: `${shots}/portal-gallery-downloads.png`, fullPage: true });
  const galleryUrl = guestPage.url().split("?")[0]!;
  const assetId = sql(`SELECT id FROM "MediaAsset" WHERE "galleryId" = (SELECT id FROM "Gallery" WHERE "propertyId" = (SELECT id FROM "Property" WHERE "addressLine1" = '${address}'))`);
  const photo = await guestPage.request.get(`${galleryUrl}/download?assetId=${assetId}`);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-disposition"]).toContain("front.png");
  const zip = await guestPage.request.get(`${galleryUrl}/zip`);
  expect(zip.status()).toBe(200);
  expect(zip.headers()["content-type"]).toContain("application/zip");

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  const stamp = Date.now();
  const email = `other-${stamp}@example.com`;
  const userId = sql(`SELECT gen_random_uuid()`);
  sql(`INSERT INTO "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt") VALUES ('${userId}', 'Other Client', '${email}', true, 'CLIENT', NOW(), NOW())`);
  sql(`INSERT INTO "Client" (id, "userId", "firstName", "lastName", email, "allowUnpaidDownloads", "createdAt", "updatedAt") VALUES ('c${stamp}', '${userId}', 'Other', 'Client', '${email}', false, NOW(), NOW())`);
  await otherPage.goto("/portal/login");
  await otherPage.getByLabel("Email").fill(email);
  await otherPage.getByRole("button", { name: "Email me a code" }).click();
  await otherPage.getByLabel("Sign-in code").fill(codeFor(email));
  await otherPage.getByRole("button", { name: "Sign in" }).click();
  await expect(otherPage.getByRole("heading", { name: /Hello, Other/ })).toBeVisible();
  expect((await otherPage.request.get(`${galleryUrl}/download?assetId=${assetId}`)).status()).toBe(404);
  await other.close();
  await guest.close();
  expect(invoiceNumber).toMatch(/^INV-/);
});
