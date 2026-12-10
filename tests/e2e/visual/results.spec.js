import { expect, test } from '@playwright/test'

test('search results render multiple synthetic submissions', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Client').fill('Example Farm')
  await page.getByRole('button', { name: 'Search' }).click()

  await expect(page).toHaveURL(/\/results\?/)
  await expect(page.getByRole('heading', { name: 'Submission search results' })).toBeVisible()
  await expect(page.locator('.app-result-card')).toHaveCount(6)

  await expect(page).toHaveScreenshot('search-results.png', { fullPage: true })
})
