import { expect, test } from "@playwright/test";
import basisGroups from "../test/fixtures/basis-groups.json" with { type: "json" };
import principals from "../test/fixtures/principals.json" with { type: "json" };
import teachingGroups from "../test/fixtures/teaching-groups.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  await page.goto("/ny");
});

test("shows all three steps", async ({ page }) => {
  const stepper = page.getByRole("list").filter({
    has: page.getByText("Velg mottaker", { exact: true }),
  });

  await expect(stepper.getByRole("listitem")).toHaveCount(3);
  await expect(stepper.getByText("Velg mottaker", { exact: true })).toBeVisible();
  await expect(stepper.getByText("Velg produkt", { exact: true })).toBeVisible();
  await expect(stepper.getByText("Lagre", { exact: true })).toBeVisible();
});

test("starts on the recipient selection step", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Velg mottakere:" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Videre til produktvalg" })).toBeDisabled();
});

test("shows the mocked basis and teaching groups", async ({ page }) => {
  await expect(page.getByRole("cell", { name: basisGroups[0].name, exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: teachingGroups[0].name, exact: true })).toBeVisible();
});

test("shows the mocked product after selecting a recipient group", async ({ page }) => {
  const group = teachingGroups[0];
  const product = principals.lineitems[0];
  const next = page.getByRole("button", { name: "Videre til produktvalg" });

  await page.getByRole("checkbox", { name: `Velg ${group.name}`, exact: true }).check();
  await expect(next).toBeEnabled();
  await next.click();

  await expect(page.getByRole("cell", { name: product.description, exact: true })).toBeVisible();
});

test("includes the recipient group when saving a claim", async ({ page }) => {
  const group = teachingGroups[0];
  const [customer] = group.customers;
  const [product] = principals.lineitems;

  await page.getByRole("checkbox", { name: `Velg ${group.name}`, exact: true }).check();
  await page.getByRole("button", { name: "Videre til produktvalg" }).click();
  await page.getByRole("checkbox", { name: `Velg ${product.description}`, exact: true }).check();
  await page.getByRole("button", { name: "Videre til lagre" }).click();

  const saveRequest = page.waitForRequest((request) => {
    const fields = new URLSearchParams(request.postData() ?? "");
    return request.method() === "POST" && fields.get("actionType") === "SAVE_INVOICES";
  });
  await page.getByRole("button", { name: "Lagre betaling", exact: true }).click();

  const fields = new URLSearchParams((await saveRequest).postData() ?? "");
  expect(JSON.parse(fields.get("newClaim") ?? "{}").customers).toEqual([
    { ...customer, customerClass: group.name },
  ]);
  await expect(page).toHaveURL(/\/send$/);
});
