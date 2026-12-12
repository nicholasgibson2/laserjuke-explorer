import { expect, test, type Page } from "@playwright/test";

const summary = (page: Page) => page.locator(".summary");

/** Opens the filter sheet on phones; the sidebar is always open on desktop. */
async function openFilters(page: Page) {
  await expect(summary(page)).toBeVisible();
  const button = page.getByRole("button", { name: /^Filters/ });
  if (await button.isVisible()) await button.click();
}

async function closeFilters(page: Page) {
  const done = page.locator(".sheet-foot button");
  if (await done.isVisible()) await done.click();
}

async function pick(page: Page, label: string, text: string, option: string) {
  const input = page.getByRole("combobox", { name: label, exact: true });
  await input.click();
  await input.fill(text);
  await page.getByRole("option", { name: option, exact: true }).click();
}

test("loads every song and disc", async ({ page }) => {
  await page.goto("/");
  await expect(summary(page)).toHaveText(/^[\d,]+ songs · [\d,]+ discs$/);
  await expect(page.getByText("Owned").first()).toBeVisible();
});

test("cascading filters narrow the results and stay in the URL", async ({ page }) => {
  await page.goto("/");
  await openFilters(page);
  await pick(page, "Series", "laser", "Laser Juke");
  await pick(page, "Country", "austr", "Australia");
  await pick(page, "Artist", "madonna", "Madonna");
  await closeFilters(page);
  await expect(page).toHaveURL(/series=Laser\+Juke&country=Australia&artist=Madonna/);
  const text = await summary(page).innerText();
  expect(text).toMatch(/ discs$/);

  await page.reload();
  await expect(summary(page)).toHaveText(text);

  await page.getByRole("button", { name: "Stats" }).click();
  await expect(page.getByRole("heading", { name: "Top artists" })).toBeVisible();
  await expect(page.locator(".stat-table").first().locator("tbody tr").first()).toContainText(
    "Unique Artists",
  );
});

test("discs only collapses songs", async ({ page }) => {
  await page.goto("/?series=Laser+Juke&artist=Madonna");
  await openFilters(page);
  await page.getByRole("switch").check();
  await closeFilters(page);
  await expect(page).toHaveURL(/discs=1/);
  await expect(page.locator(".songs")).toHaveCount(0);
});

test("a pasted custom list reports references it cannot match", async ({ page }) => {
  await page.goto("/");
  await openFilters(page);
  await page.getByLabel("Custom list").fill("10.04.03 EURO\nnot-a-disc");
  await page.getByRole("button", { name: "Apply list" }).click();
  await expect(page.getByRole("alert")).toHaveText("No match for not-a-disc");
  await pick(page, "Filter on", "cus", "Custom");
  await closeFilters(page);
  await expect(summary(page)).toHaveText(/ · 1 disc$/);

  await page.reload();
  await expect(summary(page)).toHaveText(/ · 1 disc$/);
});

test("search matches across artist and title", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("bohemian queen");
  await expect(summary(page)).not.toHaveText(/^18,/);
  await expect(page.getByText("Bohemian Rhapsody").first()).toBeVisible();
});
