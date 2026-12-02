import { expect, test } from "@playwright/test";
import claims from "../test/fixtures/claims.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  await page.goto("/historikk");
});

test("shows the order history heading and description", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Ordre historikk" })).toBeVisible();
  await expect(page.getByText("Filtrer på dato, status eller skole i feltene under.")).toBeVisible();
});

test("shows a claim from the history fixture", async ({ page }) => {
  const orderNumber = String(claims[0].orderNumber);

  await expect(page.getByRole("cell", { name: orderNumber, exact: true })).toBeVisible();
});

test("shows the date, status, and school filters", async ({ page }) => {
  await expect(page.getByRole("combobox", { name: "Dato", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Status", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Skole", exact: true })).toBeVisible();
});
