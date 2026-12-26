import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const password = process.env.SEED_ADMIN_PASSWORD ?? "Amalfi-Demo-2026!";
const shots = "/opt/cursor/artifacts/screenshots";

async function signIn(page: Page, email = "eathen@amalfimedia.xyz") {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("overview")).toBeVisible();
}

test("phase 4 labels, realtor listings, empty states, templates, types, dates, activity, a11y, invoice badge, theme, gallery redirect, and revoke confirm", async ({
  page,
}) => {
  test.setTimeout(180_000);
  mkdirSync(shots, { recursive: true });
  const stamp = Date.now();
  await signIn(page);

  await page.goto("/admin/crm/leads");
  await expect(page.getByRole("heading", { name: "Realtors" })).toBeVisible();
  await expect(page.getByText("Follow-ups and brokerage relationships.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Leads" })).toHaveCount(0);
  await page.screenshot({ path: `${shots}/phase4-realtors.png`, fullPage: true });

  await page.goto("/admin/bookings");
  await expect(page.getByRole("heading", { name: "Shoots" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Billing" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Money" })).toHaveCount(0);
  await page.screenshot({ path: `${shots}/phase4-shoots.png`, fullPage: true });

  await page.goto("/admin/crm/leads");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await expect(page.getByRole("tab", { name: "Details" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Listings" })).toHaveCount(0);
  await expect(page.locator("#realtor-panel-details").getByRole("link", { name: /Lake Conway|Add listing/ })).toHaveCount(0);
  await page.screenshot({ path: `${shots}/phase4-realtor-details.png`, fullPage: true });
  await page.getByRole("tab", { name: "Listings" }).click();
  await expect(page.getByRole("tab", { name: "Listings" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel").getByRole("link", { name: /1842 Lake Conway Shore/ })).toBeVisible();

  await page.getByRole("button", { name: "Log activity" }).click();
  await page.getByLabel("Activity summary").fill("");
  await page.getByRole("button", { name: "Save activity" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Enter what happened before saving the activity." })).toBeVisible();

  await page.getByRole("button", { name: "Add follow-up" }).click();
  await page.getByLabel("Due").fill("2026-03-09");
  await page.getByRole("dialog", { name: "Add follow-up" }).getByLabel("Follow-up").fill(`Phase4 follow-up ${stamp}`);
  await page.getByRole("button", { name: "Save follow-up" }).click();
  await expect(page.getByText(`Phase4 follow-up ${stamp}`)).toBeVisible();
  await expect(page.getByText(`Phase4 follow-up ${stamp}`).locator("xpath=..")).toContainText("Mar 9, 2026");

  await page.goto("/admin/billing?q=phase4-no-invoice");
  await expect(page.getByTestId("empty-state")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No invoices match" })).toBeVisible();
  await page.goto("/admin/clients?q=phase4-no-client");
  await expect(page.getByTestId("empty-state")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No clients match" })).toBeVisible();

  const templateKey = `phase4-${stamp}`;
  await page.goto("/admin/marketing/templates");
  await page.getByLabel("Template key").fill(templateKey);
  await page.getByLabel("Subject").fill("Original subject");
  await page.getByLabel("Body").fill("Original body");
  await page.getByRole("button", { name: "Save template" }).click();
  await page.getByRole("link", { name: templateKey }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Original subject");
  await expect(page.getByLabel("Body")).toHaveValue("Original body");
  await page.getByLabel("Subject").fill("Updated subject");
  await page.getByLabel("Body").fill("Updated body");
  await page.getByRole("button", { name: "Save template" }).click();
  await page.getByRole("link", { name: templateKey }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Updated subject");
  await expect(page.getByLabel("Body")).toHaveValue("Updated body");
  await page.screenshot({ path: `${shots}/phase4-template-edit.png`, fullPage: true });

  const address = `${stamp} Multi Family Ave`;
  await page.goto("/admin/crm/leads");
  await page.getByRole("link", { name: "Jordan Hale" }).click();
  await page.getByRole("tab", { name: "Listings" }).click();
  await page.getByRole("link", { name: "Add listing" }).click();
  await page.getByLabel("Address").fill(address);
  await page.getByLabel("ZIP").fill("32811");
  await page.getByLabel("Property type").selectOption("MULTI_FAMILY");
  await page.getByRole("button", { name: "Create listing" }).click();
  await expect(page.getByRole("heading", { name: address })).toBeVisible();
  await expect(page.getByText("Multi-family")).toBeVisible();
  await page.locator("#listing-edit").getByRole("button", { name: `Actions for ${address}` }).click();
  await page.getByRole("menuitem", { name: "Edit listing" }).click();
  await expect(page.getByRole("dialog", { name: "Edit listing" }).getByLabel("Property type")).toHaveValue("MULTI_FAMILY");
  await page.keyboard.press("Escape");

  await expect(page.getByRole("tablist", { name: "Listing sections" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toBeVisible();
  await page.getByRole("button", { name: `Actions for ${address}` }).first().click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.getByRole("button", { name: `Actions for ${address}` }).first().click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("heading", { name: address }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.getByRole("tab", { name: "Gallery" }).click();
  await page.getByRole("button", { name: "Create a media-only order for these photos" }).click();
  await page.getByRole("dialog", { name: "Create a media-only order" }).getByRole("button", { name: "Create media-only order" }).click();
  await expect(page).toHaveURL(/tab=gallery/);
  await expect(page).not.toHaveURL(/[?&]photos=/);

  await page.goto("/admin/billing?q=INV-2026-0001");
  await page.getByRole("link", { name: "INV-2026-0001" }).click();
  await expect(page).toHaveURL(/\/admin\/billing\/[^/?]+/);
  await expect(page.getByTestId("status-badge")).toHaveText("Paid");
  await expect(page.getByText("PAID", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: `${shots}/phase4-invoice-badge.png`, fullPage: true });

  await page.goto("/admin/bookings/availability");
  await expect(page.getByRole("main").getByRole("link", { name: "Shoots" })).toBeVisible();
  await expect(page.locator('select[name="weekday"]').last()).toHaveClass(/rounded-xl/);
  await page.screenshot({ path: `${shots}/phase4-availability-controls.png`, fullPage: true });

  await page.goto("/admin/marketing/campaigns/new");
  await expect(page.locator('select[name="status"]')).toHaveClass(/rounded-xl/);
  await page.screenshot({ path: `${shots}/phase4-campaign-controls.png`, fullPage: true });

  await page.goto("/admin/listings?q=1842%20Lake%20Conway%20Shore");
  await page.getByRole("button", { name: "Actions for 1842 Lake Conway Shore" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.getByRole("dialog", { name: "Archive 1842 Lake Conway Shore" })).toBeVisible();
  await page.screenshot({ path: `${shots}/phase4-archive-confirm.png` });
  await page.getByRole("dialog", { name: "Archive 1842 Lake Conway Shore" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "1842 Lake Conway Shore" })).toBeVisible();

  const keyName = `Phase4 key ${stamp}`;
  await page.goto("/admin/settings/api-keys");
  await page.getByLabel("Name").fill(keyName);
  await page.getByRole("button", { name: "Issue key" }).click();
  await expect(page.getByTestId("issued-key")).toBeVisible();
  await page.reload();
  const keyRow = page.locator("div.justify-between").filter({ hasText: keyName });
  await expect(keyRow.getByText(keyName)).toBeVisible();
  await keyRow.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByRole("dialog", { name: `Revoke ${keyName}` })).toBeVisible();
  await page.getByRole("dialog", { name: `Revoke ${keyName}` }).getByRole("button", { name: "Cancel" }).click();
  await expect(keyRow.getByText(keyName)).toBeVisible();
  await expect(keyRow.getByRole("button", { name: "Revoke" })).toBeVisible();
  await keyRow.getByRole("button", { name: "Revoke" }).click();
  await page.getByRole("dialog", { name: `Revoke ${keyName}` }).getByRole("button", { name: "Revoke" }).click();
  await expect(page.locator("div.justify-between").filter({ hasText: keyName })).toContainText("revoked");

  await page.goto("/admin/forgot-password");
  await expect(page.getByRole("button", { name: "Toggle color theme" })).toBeVisible();
  await page.screenshot({ path: `${shots}/phase4-forgot-theme.png` });
  const html = page.locator("html");
  const wasDark = await html.evaluate((node) => node.classList.contains("dark"));
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  if (wasDark) await expect(html).not.toHaveClass(/dark/);
  else await expect(html).toHaveClass(/dark/);

  await page.goto("/admin/reset-password");
  await expect(page.getByRole("button", { name: "Toggle color theme" })).toBeVisible();
});
