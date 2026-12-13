import { expect, test, type Page } from "@playwright/test";

const summary = (page: Page) => page.locator(".summary");

/** Opens the filter sheet on phones, or the sidebar on desktop if it was collapsed. */
async function openFilters(page: Page) {
  await expect(summary(page)).toBeVisible();
  const button = page.getByRole("button", { name: /Filters/ });
  if ((await button.getAttribute("aria-expanded")) === "false") await button.click();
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

  await openFilters(page);
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Stats" }).click();
  await closeFilters(page);
  await expect(page).toHaveURL(/view=stats/);
  await expect(page.getByRole("heading", { name: "Top artists" })).toBeVisible();
  await expect(page.locator(".stat-table").first().locator("tbody tr").first()).toContainText(
    "Unique Artists",
  );
});

test("an artist matches their collabs, and old spellings in links still work", async ({ page }) => {
  await page.goto("/");
  await openFilters(page);
  await pick(page, "Artist", "dr. dre", "Dr. Dre");
  await closeFilters(page);
  await page.getByRole("searchbox").fill("snoop");
  await expect(page.getByText("Dr. Dre feat. Snoop Dogg").first()).toBeVisible();

  await page.goto("/?artist=N-Sync");
  await expect(page).toHaveURL(/artist=(\*|%2A)NSYNC/);
  await expect(summary(page)).not.toHaveText(/^0 songs/);
});

test("discs only collapses songs", async ({ page }) => {
  await page.goto("/?series=Laser+Juke&artist=Madonna");
  await openFilters(page);
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Discs" }).click();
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

test("all tracks adds the other songs on matching discs and marks the matches", async ({
  page,
}) => {
  await page.goto("/?q=bohemian+rhapsody");
  const text = await summary(page).innerText();
  const matches = page.locator(".match");
  await expect(page.locator(".other")).toHaveCount(0);

  await page.getByRole("button", { name: "All tracks" }).click();
  await expect(page).toHaveURL(/whole=1/);
  await expect(summary(page)).toHaveText(text);
  await expect(matches.first()).toContainText("Bohemian Rhapsody");
  await expect(page.locator(".other").first()).toBeVisible();

  await page.reload();
  await expect(page.locator(".other").first()).toBeVisible();
  await page.getByRole("searchbox").fill("");
  await expect(page.getByRole("button", { name: "All tracks" })).toHaveCount(0);
  await expect(page.locator(".other")).toHaveCount(0);
});

test("Download CSV is offered on desktop only", async ({ page }, info) => {
  const phone = info.project.name === "phone";
  await page.goto("/");
  await expect(summary(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Download CSV" })).toHaveCount(phone ? 0 : 1);
});

test("the desktop filter sidebar starts closed, opens and remembers it", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "Phones use the filter sheet");
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /Filters/ });
  await expect(page.locator(".sidebar")).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(page.locator(".sidebar")).toBeVisible();
  await page.reload();
  await expect(page.locator(".sidebar")).toBeVisible();
  await toggle.click();
  await expect(page.locator(".sidebar")).toHaveCount(0);
});
