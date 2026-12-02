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
});

test("disables the send button when no orders are selected", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Send ordre til fakturering" })).toBeDisabled();
});

test("locks the page while the mock batch runs and shows the final count", async ({ page }) => {
  await page.waitForFunction(() => Reflect.get(window, "__mswReady") === true);
  const sendButton = page.getByRole("button", { name: "Send ordre til fakturering" });
  await expect(async () => {
    await page.getByRole("checkbox", { name: `Velg ${storedClaims[0].orderNumber}` }).check();
    await expect(sendButton).toBeEnabled({ timeout: 500 });
  }).toPass({ timeout: 5_000 });
  await sendButton.click();

  const dialog = page.getByRole("dialog", { name: "Sender ordrer til fakturering" });
  const progress = dialog.getByRole("progressbar", { name: "Behandlede ordrer" });
  await expect(dialog.getByText("0 av 1 sendt · 0 feilet")).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();

  await expect(dialog.getByText("1 av 1 sendt · 0 feilet")).toBeVisible({ timeout: 15_000 });
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  await dialog.getByRole("button", { name: "Lukk", exact: true }).last().click();
  await expect(dialog).toBeHidden();
});
