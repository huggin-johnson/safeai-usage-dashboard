
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("opens on Search and supports keyboard filtering, coverage and date recovery", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Investigate search" })).toBeVisible();
  await expect(page.getByText("+1.85 pp").first()).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to dashboard" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const focusSearch = page.getByRole("region", { name: "Investigate search" }).getByRole("button");
  await focusSearch.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "Service", exact: true })).toHaveValue("search");
  await expect(page.getByRole("combobox", { name: "Service", exact: true })).toBeFocused();
  await page.getByRole("combobox", { name: "Service", exact: true }).selectOption("web-gateway");
  await page.getByText("View daily values for web-gateway").click();
  await expect(page.getByRole("row").filter({ hasText: "Oct 19" })).toContainText("No observation");

  await page.getByLabel("From", { exact: true }).fill("2026-10-29");
  await page.getByLabel("To", { exact: true }).fill("2026-10-20");
  await page.getByRole("button", { name: "Apply" }).press("Enter");
  await expect(page.getByRole("region", { name: "Dashboard filters" }).getByRole("alert")).toContainText("Choose an ordered range");
  await page.getByLabel("To", { exact: true }).fill("2026-10-30");
  await page.getByRole("button", { name: "Apply" }).press("Enter");
  await expect(page.getByText("Select at least 14 days")).toBeVisible();
  await page.getByRole("button", { name: "Reset dates" }).click();
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("2026-10-01");

  await page.getByRole("combobox", { name: "Service", exact: true }).selectOption("all");
  await page.getByRole("searchbox", { name: "Search services" }).fill("no-such-service");
  await expect(page.getByText("No services match your search.")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByRole("searchbox", { name: "Search services" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Focus reports", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("fits a narrow viewport, respects reduced motion and passes automated accessibility checks", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Service usage", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toEqual(360);
  await expect(page.locator(".plot-series")).toHaveCSS("animation-name", "none");

  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
  }
});

test("serves normalized usage and rejects malformed filters", async ({ request }) => {
  const all = await request.get("/api/usage");
  expect(all.ok()).toBe(true);
  const snapshot = await all.json();
  expect(snapshot.rows).toHaveLength(239);
  expect(snapshot.issues).toHaveLength(6);

  const filtered = await request.get("/api/usage?service=search&from=2026-10-24&to=2026-10-30");
  expect(filtered.ok()).toBe(true);
  const result = await filtered.json();
  expect(result.rows).toHaveLength(7);
  expect(result.rows.every((row: { service: string }) => row.service === "search")).toBe(true);

  for (const query of ["service=unknown", "from=2026-02-30", "from=2026-10-30&to=2026-10-01"]) {
    const invalid = await request.get("/api/usage?" + query);
    expect(invalid.status()).toBe(400);
    expect((await invalid.json()).error).toBeTruthy();
  }
});
