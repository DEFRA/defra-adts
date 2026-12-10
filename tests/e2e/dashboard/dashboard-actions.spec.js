import { expect, test } from '@playwright/test'

test.describe('Dashboard actions', () => {
  for (const { type, label } of [
    { type: 'sick', label: 'Sick animal submission' },
    { type: 'healthy', label: 'Healthy animal submission' }
  ]) {
    test(`starts a ${type} submission from the dashboard`, async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: label, exact: true }).click()

      await expect(page).toHaveURL(/\/submission-01-client-details$/)
      await expect(page.getByRole('heading', { name: '1. Client details' })).toBeVisible()
    })
  }
})
