import { expect, test } from "@playwright/test";
import countAcceptError from "../test/fixtures/count-accept-error.json" with { type: "json" };
import countError from "../test/fixtures/count-error.json" with { type: "json" };
import countSendError from "../test/fixtures/count-send-error.json" with { type: "json" };
import countStored from "../test/fixtures/count-stored.json" with { type: "json" };
import countUpdateError from "../test/fixtures/count-update-error.json" with { type: "json" };
import me from "../test/fixtures/me.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("shows the dashboard for the selected school", async ({ page }) => {
  await expect(
    page.getByRole("heading", { name: `Oversikt - ${me.organisationUnits[0].name}` }),
  ).toBeVisible();
  await expect(page.getByText("Oversikt over ordrer og aktivitet")).toBeVisible();
});

test("shows the application name and overview menu item in the header", async ({ page }) => {
  const header = page.locator('[data-cy="novari-header"]');

  await expect(header.getByRole("heading", { name: "FINT Elevfakturering" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Oversikt", exact: true })).toBeVisible();
});

test("shows the order counts in their dashboard cards", async ({ page }) => {
  const cards = page.locator(".novari-stats-link-card");
  const paid = cards.filter({
    has: page.getByRole("heading", { name: "Betalte ordrer siste 12 måneder" }),
  });
  const pending = cards.filter({
    has: page.getByRole("heading", { name: "Ventende ordrer" }),
  });
  const errors = cards.filter({
    has: page.getByRole("heading", { name: "Antall feil" }),
  });
  const errorCount = countSendError + countAcceptError + countUpdateError + countError;

  await expect(paid.getByRole("heading", { level: 2 })).toHaveText(/^\d+$/);
  await expect(pending.getByRole("heading", { level: 2 })).toHaveText(String(countStored));
  await expect(errors.getByRole("heading", { level: 2 })).toHaveText(String(errorCount));
});

test("shows the latest invoicing batches", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Sist fakturert" })).toBeVisible();

  const table = page.getByRole("table").filter({
    has: page.getByRole("columnheader", { name: "Batch Dato" }),
  });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Batch Dato", "Totalt", "Sendt", "Feil", "Ikke sendt", "Kansellert",
  ]);
  const firstBatch = table.getByRole("row").filter({ has: page.getByRole("cell") }).first();
  await expect(firstBatch.getByRole("cell")).toHaveText([
    /10\.04\.2026.*12:11/, "4", "0", "0", "4", "0",
  ]);
});
