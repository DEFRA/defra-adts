import { expect, test } from '@playwright/test'

const openDraftSearchResults = async (page) => {
  await page.goto('/')
  await page.getByLabel('Client').fill('Example Farm')
  await page.getByLabel('Status').selectOption('draft')
  await page.getByRole('button', { name: 'Search' }).click()

  await expect(page).toHaveURL(/\/results\?/)
  await expect(page.getByText('1 submissions matching criteria', { exact: true })).toBeVisible()
  await expect(page.locator('.app-result-card')).toHaveCount(1)
}

test.describe('Dashboard workflows', () => {
  test('draft cancellation confirmation matches its visual baseline', async ({ page }) => {
    await openDraftSearchResults(page)
    await page.getByRole('link', { name: 'Cancel draft 7', exact: true }).click()

    await expect(page).toHaveURL(/\/drafts\/internal-draft-7\/cancel$/)
    await expect(page.getByRole('heading', { name: 'Cancel submission' })).toBeVisible()
    await expect(page.getByText('All the submission data will be lost.')).toBeVisible()
    await expect(page).toHaveScreenshot('dashboard-draft-cancel-confirmation.png', { fullPage: true })
  })
})
