import assert from "node:assert/strict";
import { chromium, devices, expect } from "@playwright/test";

const area = "Smoke test area";
const impactKeys = ["published", "available", "reserved", "collected", "activePoints"];

async function step(name, run) {
  try {
    const result = await run();
    console.log(`Passed (browser): ${name}`);
    return result;
  } catch (cause) {
    throw new Error(`Browser smoke failed: ${name}`, { cause });
  }
}

export async function checkPickupInBrowser({ origin, provider, title, readImpact }) {
  const browser = await chromium.launch({ executablePath: process.env.IFTAR_SMOKE_CHROMIUM || undefined });
  try {
    const desk = await browser.newPage({ locale: "en-US" });
    const seeker = await browser.newPage({ ...devices["Pixel 7"], locale: "en-US" });
    for (const page of [desk, seeker]) {
      page.setDefaultTimeout(10_000);
      page.setDefaultNavigationTimeout(20_000);
      // The list flow doesn't use map tiles. Leave the app's identity assets alone.
      await page.route("https://*.tile.openstreetmap.org/**", (route) => route.abort());
    }

    async function checkImpact(expected) {
      await desk.goto(`${origin}/impact`, { waitUntil: "domcontentloaded" });
      await expect(desk.getByRole("heading", { name: "Live distribution activity" })).toBeVisible();
      for (const key of impactKeys) {
        assert(Number.isInteger(expected[key]), `Missing or invalid impact metric: ${key}`);
        await expect(desk.getByTestId(`text-impact-${key}`)).toHaveText(expected[key].toLocaleString("en-US"));
      }
    }

    const baseline = await readImpact();
    await step("read the live impact counters before the demo", () => checkImpact(baseline));

    await step("publish one demo meal from the distribution desk", async () => {
      await desk.goto(`${origin}/demo/provider`, { waitUntil: "domcontentloaded" });
      await desk.getByTestId("select-provider").selectOption(provider.id);
      await desk.getByTestId("button-new-listing").click();
      const form = desk.getByRole("dialog", { name: "New listing" });
      // The form expects Pakistan Standard Time (UTC+5), regardless of the runner's time zone.
      const deadline = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 16);
      await form.getByTestId("input-organisation").fill(provider.name);
      await form.getByTestId("input-title").fill(title);
      await form.getByTestId("input-address").fill("Fictional pickup address, Islamabad");
      await form.getByTestId("input-area").fill(area);
      await form.getByTestId("input-description").fill("Temporary fictional meal for a browser smoke check.");
      await form.getByTestId("input-quantity").fill("1");
      await form.getByTestId("input-deadline").fill(deadline);
      await form.getByRole("button", { name: "Publish", exact: true }).click();
      await expect(form).toBeHidden();
      const listing = desk.getByTestId(/^card-listing-/).filter({ has: desk.getByRole("heading", { name: title, exact: true }) });
      await expect(listing.getByText("Published", { exact: true })).toBeVisible();
    });

    const code = await step("find and reserve the published meal on mobile", async () => {
      await seeker.goto(`${origin}/demo/meals`, { waitUntil: "domcontentloaded" });
      await expect(seeker.getByRole("tab", { name: "List" })).toBeVisible();
      await seeker.getByRole("searchbox", { name: "Search meals" }).fill(title);
      const meal = seeker.getByRole("article").filter({ has: seeker.getByRole("heading", { name: title, exact: true }) });
      await expect(meal.getByTestId(/^text-available-/)).toHaveText("1 of 1 left");
      await meal.getByRole("button", { name: "Reserve one" }).click();
      const confirmation = seeker.getByRole("dialog", { name: "Reserved", exact: true });
      await expect(confirmation).toContainText(title);
      const displayedCode = confirmation.getByTestId("text-confirm-code");
      await expect(displayedCode).toHaveText(/^\d{6}$/);
      const value = await displayedCode.textContent();
      await confirmation.getByRole("link", { name: "View my reservations" }).click();
      await expect(seeker.getByRole("heading", { name: "My demo reservations" })).toBeVisible();
      return value;
    });

    const reservation = seeker.getByRole("article").filter({ has: seeker.getByRole("heading", { name: title, exact: true }) });
    async function checkReservation(status) {
      await expect(reservation.getByTestId("status-reservation")).toHaveText(status);
      await expect(reservation.getByTestId(/^text-code-/)).toHaveText(code);
    }
    const reload = (page) => page.reload({ waitUntil: "domcontentloaded" });

    await step("keep the same reserved code after a full mobile reload", async () => {
      await checkReservation("Reserved");
      await reload(seeker);
      await checkReservation("Reserved");
    });

    const providerRow = desk.getByRole("row").filter({ has: desk.getByRole("cell", { name: title, exact: true }) });
    await step("verify the code without marking it collected", async () => {
      // A different browser made the reservation. Reopen the desk rather than wait for its poll.
      await reload(desk);
      await desk.getByTestId("select-provider").selectOption(provider.id);
      await expect(providerRow.getByTestId("status-reservation")).toHaveText("Reserved");
      await desk.getByTestId("select-point").selectOption({ label: `${title} — ${area}` });
      await desk.getByTestId("input-code").fill(code);
      await desk.getByRole("button", { name: "Verify code" }).click();
      await expect(desk.getByTestId("status-pickup")).toContainText("Code is valid");
      await expect(desk.getByTestId("card-candidate")).toContainText(title);
      await expect(providerRow.getByTestId("status-reservation")).toHaveText("Reserved");
      await reload(seeker);
      await checkReservation("Reserved");
    });

    await step("confirm the pickup in both browser sessions", async () => {
      await desk.getByRole("button", { name: "Confirm collected" }).click();
      await expect(desk.getByTestId("status-pickup")).toHaveText("Marked as collected.");
      await expect(providerRow.getByTestId("status-reservation")).toHaveText("Collected");
      await reload(seeker);
      await checkReservation("Collected");
      await expect(reservation.getByRole("button", { name: "Cancel reservation" })).toHaveCount(0);
    });

    await step("keep the demo pickup out of the live impact counters", async () => {
      assert.deepEqual(await readImpact(), baseline, "Live impact changed during the demo journey.");
      await checkImpact(baseline);
    });
  } finally {
    await browser.close();
  }
}
