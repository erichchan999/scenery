// BUG-023: Title page → "+ Today's date" is greyed out, saying today's date is
// in already, when another date that ends the same way is: on 1 January, "11
// January", "21 January" or "31 January" of the same year. Fails while the bug
// is there.

import { test, expect, openScript } from "../../../e2e/fixtures";
import { loadSample } from "../../../e2e/fakeFiles";
import type { Page } from "@playwright/test";

test.use({ locale: "en-AU", timezoneId: "Australia/Sydney" });

/** The title page's dialog, on 1 January 2027 in Sydney, with this in its Draft box. */
async function draftBox(page: Page, says: string) {
  // The clock's set once the project's open: loading it waits for the time to move on.
  await loadSample(page);
  await page.clock.setFixedTime(new Date("2027-01-01T03:00:00Z"));
  await openScript(page);
  await page.getByRole("button", { name: "Title page" }).click();
  await page.getByLabel("Draft", { exact: true }).fill(says);
  return page.getByRole("button", { name: "+ Today's date" });
}

test("with today's date in, it's greyed out (a control: this passes)", async ({ page }) => {
  await expect(await draftBox(page, "First draft\n1 January 2027")).toBeDisabled();
});

for (const date of ["11 January 2027", "31 January 2027"])
  test(`with ${date} in, it adds today's`, async ({ page }) => {
    const button = await draftBox(page, `Due ${date}`);
    await expect(button).toBeEnabled({ timeout: 2000 });
    await button.click();
    await expect(page.getByLabel("Draft", { exact: true })).toHaveValue(`Due ${date}\n1 January 2027`);
  });
