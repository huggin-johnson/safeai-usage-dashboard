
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
  const skip = page.getByRole("link", { name: "Skip to dashboard" });
  await expect(skip).toHaveCSS("clip-path", "inset(50%)");
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS("clip-path", "none");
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
  await expect(page.getByRole("region", { name: "Dashboard filters" }).getByRole("alert")).toContainText("The start must be on or before the end.");
  await page.getByLabel("To", { exact: true }).fill("2026-10-30");
  await page.getByRole("button", { name: "Apply" }).press("Enter");
  await expect(page.getByText("Select at least 14 days")).toBeVisible();
  await page.getByRole("button", { name: "Reset dates" }).click();
  await expect(page.getByLabel("From", { exact: true })).toHaveValue("2026-10-01");

  const serviceFilter = page.getByRole("combobox", { name: "Service", exact: true });
  await serviceFilter.selectOption("media-resize");
  const missingLatency = page.getByRole("table", { name: "Daily usage for media-resize" })
    .getByRole("row", { name: /^Oct 5 / }).getByRole("cell", { name: "Unavailable", exact: true });
  await expect(missingLatency).toBeVisible();
  await serviceFilter.selectOption("search");
  const missingCost = page.getByRole("table", { name: "Daily usage for search" })
    .getByRole("row", { name: /^Oct 9 / }).getByRole("cell", { name: "Unavailable", exact: true });
  await expect(missingCost).toBeVisible();

  await serviceFilter.selectOption("all");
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

  for (const width of [320, 360, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
  }

  await page.setViewportSize({ width: 320, height: 900 });
  const start = page.getByLabel("From", { exact: true });
  const apply = page.getByRole("button", { name: "Apply", exact: true });
  await start.fill("2026-10-26");
  await apply.click();
  const spacing = await page.addStyleTag({ content: [
    "* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; }",
    "p { margin-block-end: 2em !important; }",
  ].join(" ") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await spacing.evaluate((style) => { style.parentNode?.removeChild(style); });

  await page.getByRole("button", { name: "Reset dates" }).click();
  const largerText = await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  for (const width of [601, 801, 900]) {
    await page.setViewportSize({ width, height: 900 });
    const ticks = await page.locator(".chart-dates time:visible").evaluateAll((labels) =>
      labels.map((label) => {
        const { left, right } = label.getBoundingClientRect();
        return { left, right };
      }),
    );
    expect(ticks.length).toBeGreaterThan(1);
    for (const [index, tick] of ticks.slice(1).entries()) {
      expect(tick.left, "Date labels at " + width + " px").toBeGreaterThanOrEqual(ticks[index].right);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await start.fill("2026-10-29");
  await apply.click();
  const twoDayTicks = page.locator(".chart-dates time");
  await expect(twoDayTicks).toHaveText(["Oct 29", "Oct 30"]);
  const firstTick = await twoDayTicks.first().boundingBox();
  const lastTick = await twoDayTicks.last().boundingBox();
  if (!firstTick || !lastTick) throw new Error("Expected both dates to be visible.");
  expect(lastTick.y).toBeGreaterThanOrEqual(firstTick.y + firstTick.height);
  await largerText.evaluate((style) => { style.parentNode?.removeChild(style); });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await start.fill("2026-10-30");
  await apply.click();
  const date = await page.locator(".chart-dates time").boundingBox();
  const point = await page.locator(".plot-point").boundingBox();
  if (!date || !point) throw new Error("Expected a plotted observation and its date label.");
  expect(date.x + date.width / 2).toBeCloseTo(point.x + point.width / 2, 0);

  await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
  const canvasText = await page.evaluate(() => getComputedStyle(document.body).color);
  await expect(page.locator(".plot-line")).toHaveCSS("stroke", canvasText);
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

  for (const query of ["service=unknown", "service=search&service=unknown", "from=2026-02-30", "from=2026-10-30&to=2026-10-01"]) {
    const invalid = await request.get("/api/usage?" + query);
    expect(invalid.status()).toBe(400);
    expect((await invalid.json()).error).toBeTruthy();
  }
});
