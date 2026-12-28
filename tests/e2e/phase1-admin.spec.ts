import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const password = process.env.SEED_ADMIN_PASSWORD ?? "Amalfi-Demo-2026!";
const shots = "/opt/cursor/artifacts/screenshots";

test("phase 1 admin workflows stay on the listing and hide unavailable send", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  const address = `${Date.now()} Phase One Way`;

  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("eathen@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("overview")).toBeVisible();

  await page.goto("/admin/crm/leads");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await page.getByRole("main").getByRole("tab", { name: "Listings" }).click();
  await page.getByRole("link", { name: "Add listing" }).click();
  await page.getByLabel("Address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  await page.getByRole("button", { name: "Create listing" }).click();
  await expect(page.getByRole("heading", { name: address })).toBeVisible();
  await expect(page.getByRole("link", { name: "Schedule shoot" }).first()).toBeVisible();
  await page.screenshot({ path: `${shots}/phase1-listing-schedule.png`, fullPage: true });

  await page.getByRole("link", { name: "Schedule shoot" }).first().click();
  await expect(page.getByRole("heading", { name: "New shoot" })).toBeVisible();
  await expect(page.getByLabel("Street address")).toHaveValue(address);
  await page.screenshot({ path: `${shots}/phase1-new-shoot-prefill.png`, fullPage: true });

  await page.goto("/admin/billing?q=INV-2026-0001");
  await page.getByRole("link", { name: "INV-2026-0001" }).click();
  await expect(page.getByRole("button", { name: "Pay with Stripe" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open listing billing" })).toBeVisible();
  await page.screenshot({ path: `${shots}/phase1-invoice-no-admin-checkout.png`, fullPage: true });

  await page.goto("/admin/marketing");
  await expect(page.getByText("Campaign sending is unavailable")).toBeVisible();
  await page.screenshot({ path: `${shots}/phase1-marketing-unavailable.png`, fullPage: true });
});

test("staff do not see Clients and a portal request appears on Today", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  const address = `${Date.now()} Request Lane`;

  await page.goto("/portal/login");
  await page.getByRole("button", { name: "Use password instead" }).click();
  await page.getByLabel("Email").fill("client.demo@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Hello, Jordan/ })).toBeVisible();
  await page.goto("/portal/book");
  await page.getByLabel("Property address").fill(address);
  await page.getByLabel("ZIP").fill("32801");
  const preferred = new Date();
  preferred.setUTCDate(preferred.getUTCDate() + 9);
  while (preferred.getUTCDay() === 0 || preferred.getUTCDay() === 6) preferred.setUTCDate(preferred.getUTCDate() + 1);
  await page.getByLabel("Preferred date").fill(preferred.toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Request booking" }).click();
  await expect(page.getByRole("heading", { name: address })).toBeVisible();

  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("eathen@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Needs scheduling" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Needs scheduling" }).getByRole("link", { name: new RegExp(address) })).toBeVisible();
  await page.screenshot({ path: `${shots}/phase1-today-requests.png`, fullPage: true });

  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("staff.demo@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("overview")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Clients" })).toHaveCount(0);
  await page.screenshot({ path: `${shots}/phase1-staff-nav.png`, fullPage: true });
});
