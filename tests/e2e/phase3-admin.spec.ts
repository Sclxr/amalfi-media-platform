import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const password = process.env.SEED_ADMIN_PASSWORD ?? "Amalfi-Demo-2026!";
const shots = "/opt/cursor/artifacts/screenshots";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function signIn(page: Page, email = "eathen@amalfimedia.xyz") {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("overview")).toBeVisible();
}

test("phase 3 availability, catalog, staff, audit, clients, follow-ups, and campaign cancel", async ({ page, browser }) => {
  test.setTimeout(180_000);
  mkdirSync(shots, { recursive: true });
  const stamp = Date.now();
  await signIn(page);

  await page.goto("/admin/bookings/availability");
  await page.getByLabel("Date").fill("2027-06-15");
  await page.getByLabel("Reason").fill(`Phase3 ${stamp}`);
  await page.getByRole("button", { name: "Add blackout" }).click();
  await expect(page.getByText(`Phase3 ${stamp}`)).toBeVisible();
  await page.screenshot({ path: `${shots}/phase3-availability-edit.png`, fullPage: true });
  const blackoutForm = page.locator("form").filter({ has: page.locator(`input[name="reason"][value="Phase3 ${stamp}"]`) });
  await blackoutForm.getByRole("button", { name: "Delete blackout" }).click();
  await expect(page.getByText(`Phase3 ${stamp}`)).toHaveCount(0);

  await page.locator('select[name="weekday"]').last().selectOption("0");
  await page.locator("#start").fill("08:00");
  await page.locator("#end").fill("12:00");
  await page.getByRole("button", { name: "Add hours" }).click();
  await expect(page.getByText("Sunday 08:00–12:00")).toBeVisible();
  const sundayBlock = page.locator("div.border-t").filter({ hasText: "Sunday 08:00–12:00" });
  await sundayBlock.locator('input[name="end"]').fill("13:00");
  await sundayBlock.getByRole("button", { name: "Save hours" }).click();
  await expect(page.getByText("Hours saved.")).toBeVisible();
  await expect(page.getByText("Sunday 08:00–13:00")).toBeVisible();
  await page.locator("div.border-t").filter({ hasText: "Sunday 08:00–13:00" }).getByRole("button", { name: "Delete hours" }).click();
  await expect(page.getByText("Hours removed.")).toBeVisible();

  const packageName = `Phase3 package ${stamp}`;
  await page.goto("/admin/settings/catalog");
  await page.getByLabel("New package name").fill(packageName);
  await page.getByLabel("New package price").fill("199.00");
  await page.getByRole("button", { name: "Create package" }).click();
  await expect(page.getByLabel("Package name", { exact: true }).last()).toHaveValue(packageName);
  await page.getByLabel("New add-on name").fill(`Phase3 addon ${stamp}`);
  await page.getByLabel("New add-on pricing mode").selectOption("FIXED");
  await page.getByLabel("New add-on price").fill("40.00");
  await page.getByRole("button", { name: "Create add-on" }).click();
  await expect(page.getByLabel("Add-on name", { exact: true }).last()).toHaveValue(`Phase3 addon ${stamp}`);
  await page.getByLabel("New zone name").fill(`Phase3 zone ${stamp}`);
  await page.getByLabel("New zone travel fee").fill("12.00");
  await page.getByRole("button", { name: "Create travel zone" }).click();
  await expect(page.locator(`input[aria-label="Zone name"][value="Phase3 zone ${stamp}"]`)).toHaveValue(`Phase3 zone ${stamp}`);
  await page.screenshot({ path: `${shots}/phase3-catalog-create.png`, fullPage: true });

  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await guestPage.goto("/portal/login");
  await guestPage.getByRole("button", { name: "Use password instead" }).click();
  await guestPage.getByLabel("Email").fill("client.demo@amalfimedia.xyz");
  await guestPage.getByLabel("Password").fill(password);
  await guestPage.getByRole("button", { name: "Sign in" }).click();
  await expect(guestPage.getByRole("heading", { name: /Hello, Jordan/ })).toBeVisible();
  await guestPage.goto("/portal/book");
  await expect(guestPage.locator('select[name="packageId"]')).toContainText(packageName);
  await guest.close();

  await page.goto("/admin/settings/staff");
  await expect(page.getByRole("heading", { name: "Staff", exact: true })).toBeVisible();
  await expect(page.getByText("staff.demo@amalfimedia.xyz")).toBeVisible();
  await page.screenshot({ path: `${shots}/phase3-staff.png`, fullPage: true });
  await page.goto("/admin/settings/audit");
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await page.screenshot({ path: `${shots}/phase3-audit.png`, fullPage: true });

  await page.goto("/admin/clients");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await expect(page.getByRole("heading", { name: "Jordan Hale" })).toBeVisible();
  await expect(page.getByTestId("portal-status")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Listings" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Invoices" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Galleries" })).toBeVisible();
  await expect(page.getByText("Allow unpaid downloads")).toBeVisible();
  await page.screenshot({ path: `${shots}/phase3-client-detail.png`, fullPage: true });

  const address = `${stamp} Trusted Lane`;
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
  await expect(page.getByText("Gallery uploads are photos only")).toBeVisible();
  await page.getByLabel("Gallery file").setInputFiles({ name: "front.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Upload photos" }).click();
  await expect(page.getByRole("button", { name: "front.png", exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Published for the client.")).toBeVisible();
  await page.getByRole("tab", { name: "Orders & Billing" }).click();
  await expect(page.getByRole("heading", { name: /Media-only order/ })).toBeVisible();
  await page.getByRole("button", { name: "Edit price" }).click();
  await page.getByLabel(/^Package for order/).selectOption({ label: "Introductory photography · $120.00" });
  await page.getByRole("button", { name: "Use package" }).click();
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page.getByRole("link", { name: /INV-/ }).first()).toBeVisible();

  await page.goto("/admin");
  await expect(page.getByRole("region", { name: "Needs scheduling" }).getByRole("link", { name: new RegExp(address) })).toHaveCount(0);
  await page.goto("/admin/bookings?view=month");
  await expect(page.getByRole("link", { name: address })).toHaveCount(0);

  const client = await browser.newContext();
  const clientPage = await client.newPage();
  await clientPage.goto("/portal/login");
  await clientPage.getByRole("button", { name: "Use password instead" }).click();
  await clientPage.getByLabel("Email").fill("client.demo@amalfimedia.xyz");
  await clientPage.getByLabel("Password").fill(password);
  await clientPage.getByRole("button", { name: "Sign in" }).click();
  await expect(clientPage.getByRole("heading", { name: /Hello, Jordan/ })).toBeVisible();
  await clientPage.goto("/portal/galleries");
  await expect(clientPage.getByRole("link", { name: address })).toBeVisible();
  await clientPage.getByRole("link", { name: address }).click();
  await expect(clientPage.getByRole("heading", { name: address })).toBeVisible();
  expect((await clientPage.request.get(`${clientPage.url().replace(/\/$/, "")}/download`)).status()).toBe(402);
  await page.goto("/admin/clients");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/.+/);
  await expect(page.getByRole("heading", { name: "Jordan Hale" })).toBeVisible();
  await page.getByLabel("Allow unpaid downloads").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Trusted flag: on")).toBeVisible();
  await clientPage.reload();
  expect((await clientPage.request.get(`${clientPage.url().replace(/\/$/, "")}/download`)).status()).toBe(200);
  await page.getByLabel("Allow unpaid downloads").uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Trusted flag: off")).toBeVisible();
  await client.close();

  await page.goto("/admin/crm/leads");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await page.getByRole("button", { name: "Add follow-up" }).click();
  const today = new Date().toISOString().slice(0, 10);
  await page.getByLabel("Due").fill(today);
  await page.getByRole("textbox", { name: "Follow-up" }).fill(`Phase3 follow-up ${stamp}`);
  await page.getByRole("button", { name: "Save follow-up" }).click();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Due follow-ups" })).toBeVisible();
  await expect(page.getByText(`Phase3 follow-up ${stamp}`)).toBeVisible();
  await page.screenshot({ path: `${shots}/phase3-today-follow-ups.png`, fullPage: true });

  await page.goto("/admin/marketing");
  await page.getByRole("link", { name: "New campaign" }).click();
  await page.getByLabel("Name").fill(`Phase3 campaign ${stamp}`);
  await page.getByLabel("Subject").fill("Draft");
  await page.getByLabel("Body").fill("Cancel me.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("dialog", { name: "Cancel campaign" }).getByRole("button", { name: "Cancel campaign" }).click();
  await expect(page.getByText("This campaign is cancelled.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
  await page.screenshot({ path: `${shots}/phase3-campaign-cancel.png`, fullPage: true });
});

test("staff cannot open staff or audit settings", async ({ page }) => {
  await signIn(page, "staff.demo@amalfimedia.xyz");
  await page.goto("/admin/settings/staff");
  await expect(page.getByRole("heading", { name: "You cannot open this page" })).toBeVisible();
  await page.goto("/admin/settings/audit");
  await expect(page.getByRole("heading", { name: "You cannot open this page" })).toBeVisible();
});

test("photographer assignment and ready-for-delivery lifecycle", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(shots, { recursive: true });
  const stamp = Date.now();
  const address = `${stamp} Photographer Way`;
  await signIn(page);
  await page.goto("/admin/bookings/new");
  await page.getByRole("button", { name: "Add new realtor" }).click();
  await page.getByLabel("First name").fill("Riley");
  await page.getByLabel("Last name").fill("Photo");
  await page.getByLabel("Email").fill(`photo-${stamp}@example.com`);
  await page.getByLabel("Street address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  const start = await page.locator('input[name="startLocal"]').inputValue();
  await page.getByRole("button", { name: "Save shoot" }).click();
  await expect(page.getByTestId("shoot-booked")).toBeVisible();
  await page.getByRole("tab", { name: "Shoots" }).click();
  await page.getByLabel(/Photographer for order/).selectOption({ label: "Avery Cole" });
  await page.getByRole("button", { name: "Save photographer" }).click();
  await expect(page.getByText("Photographer assigned.")).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: "Avery Cole" })).toBeVisible();
  await page.screenshot({ path: `${shots}/phase3-photographer-listing.png`, fullPage: true });
  const day = start.slice(0, 10);
  await page.goto(`/admin/bookings?view=day&date=${day}`);
  await expect(page.getByRole("link", { name: address })).toBeVisible();
  await expect(page.getByRole("link", { name: address }).locator("xpath=ancestor::div[1]")).toContainText("Avery Cole");
  await page.screenshot({ path: `${shots}/phase3-photographer-calendar.png`, fullPage: true });

  await page.getByRole("link", { name: address }).click();
  await page.getByRole("tab", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Mark Shot" }).click();
  await page.getByRole("button", { name: "Mark Editing" }).click();
  await page.getByRole("button", { name: "Mark Ready for delivery" }).click();
  await expect(page.getByText("Ready for delivery")).toBeVisible();
  await page.getByRole("button", { name: "Mark Delivered" }).click();
  await expect(page.getByText("Delivered").first()).toBeVisible();
});
