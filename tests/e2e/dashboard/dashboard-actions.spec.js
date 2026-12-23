import { expect, test } from '@playwright/test'

test.describe('Dashboard submission actions', () => {
  for (const { type, label } of [
    { type: 'sick animal', label: 'Sick animal submission' },
    { type: 'healthy animal', label: 'Healthy animal submission' }
  ]) {
    test(`starts a ${type} submission`, async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: label, exact: true }).click()

      await expect(page).toHaveURL(/\/submission-01-client-details$/)
      await expect(page.getByRole('heading', { name: '1. Client details' })).toBeVisible()
    })
  }
})
