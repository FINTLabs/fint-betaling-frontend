import { expect, test } from "@playwright/test";
import storedClaims from "../test/fixtures/claims-stored.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  await page.goto("/send");
});

test("shows the pending orders heading and description", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Ordre som ikke er sendt til fakturering" })).toBeVisible();
  await expect(page.getByText(
    "Søk på ordrenummer i feltet under. Oversikten viser kun ordrer du har opprettet.",
  )).toBeVisible();
});

test("shows the order search and send button", async ({ page }) => {
  await expect(page.getByRole("textbox", { name: "Søk etter ordrenummer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send ordre til fakturering" })).toBeVisible();
});

test("shows a pending order from the stored claims fixture", async ({ page }) => {
  const orderNumber = String(storedClaims[0].orderNumber);

  await expect(page.getByRole("cell", { name: orderNumber, exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Gruppenavn", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: storedClaims[0].customerClass!, exact: true })).toBeVisible();
});

test("disables the send button when no orders are selected", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Send ordre til fakturering" })).toBeDisabled();
});

test("locks order selection while the mock batch runs and unlocks it on completion", async ({ page }) => {
  await page.waitForFunction(() => Reflect.get(window, "__mswReady") === true);
  const sendButton = page.getByRole("button", { name: "Send ordre til fakturering" });
  const orderCheckbox = page.getByRole("checkbox", { name: `Velg ${storedClaims[0].orderNumber}` });
  await expect(async () => {
    await orderCheckbox.check();
    await expect(sendButton).toBeEnabled({ timeout: 500 });
  }).toPass({ timeout: 5_000 });
  await sendButton.click();

  const statusHeading = page.getByRole("heading", { name: "Status for sending" });
  const progress = page.getByRole("progressbar", { name: "Behandlede ordrer" });
  await expect(statusHeading).toBeVisible();
  await expect(page.getByText("0 av 1 sendt · 0 feilet")).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await expect(sendButton).toBeDisabled();
  await expect(orderCheckbox).toBeDisabled();

  await expect(statusHeading).toBeHidden({ timeout: 15_000 });
  await expect(orderCheckbox).toBeEnabled();
  await expect(orderCheckbox).not.toBeChecked();
});
