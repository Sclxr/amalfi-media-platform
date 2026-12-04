import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const password = process.env.SEED_ADMIN_PASSWORD ?? "Amalfi-Demo-2026!";
const shots = "/opt/cursor/artifacts/screenshots/lead-optional-email";

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("eathen@amalfimedia.xyz");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("overview")).toBeVisible();
}

test("a realtor can be created with a phone and no email", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  const lastName = `Noemail${Date.now()}`;
  const phone = "(321) 555-0148";
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => localStorage.setItem("theme", "light"));
  await page.goto("/admin/crm/leads/new");
  await expect(page.getByRole("heading", { name: "Add realtor" })).toBeVisible();
  await expect(page.getByLabel("Email")).not.toHaveAttribute("required", "");
  await page.getByLabel("First name").fill("Marcus");
  await page.getByLabel("Last name").fill(lastName);
  await page.getByLabel("Phone").fill(phone);
  await expect(page.getByLabel("Email")).toHaveValue("");
  await page.screenshot({ path: `${shots}/add-realtor-form.png`, fullPage: true });

  await page.getByRole("button", { name: "Create realtor" }).click();
  await expect(page.getByRole("heading", { name: `Marcus ${lastName}` })).toBeVisible();
  await expect(page.getByText(phone).first()).toBeVisible();

  await page.goto("/admin/crm/leads");
  const row = page.getByRole("row", { name: new RegExp(`Marcus ${lastName}`) });
  await expect(row).toBeVisible();
  await expect(row).toContainText(phone);
  await expect(row).not.toContainText("@");
  await page.screenshot({ path: `${shots}/realtor-list.png`, fullPage: true });
});
