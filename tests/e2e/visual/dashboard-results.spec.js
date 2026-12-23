import { expect, test } from '@playwright/test'

test('dashboard search results match their visual baseline', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Client').fill('Example Farm')
  await page.getByRole('button', { name: 'Search' }).click()

  await expect(page).toHaveURL(/\/results\?/)
  await expect(page.getByRole('heading', { name: 'Submission search results' })).toBeVisible()
  await expect(page.getByLabel('Status')).toHaveValue('show_all')
  await expect(page.getByLabel('Submitted date')).toHaveValue('18_months')
  await expect(page.getByText('7 submissions matching criteria', { exact: true })).toBeVisible()
  await expect(page.locator('.app-result-card')).toHaveCount(7)
  await expect(page.getByRole('heading', { name: 'Draft ID: 7' })).toBeVisible()
  await expect(page.locator('#submission-results-container')
    .getByText('All tests complete', { exact: true })).toBeVisible()

  const hasHorizontalOverflow = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth
  )
  expect(hasHorizontalOverflow).toBe(false)

  await expect(page).toHaveScreenshot('dashboard-search-results-showAll-18months.png', { fullPage: true })
})
