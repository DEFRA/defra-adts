import { expect, test } from '@playwright/test'

test('client details layout with no information matches its visual baseline', async ({ page }) => {
  await page.goto('/submission-01-client-details')

  await expect(page).toHaveURL(/\/submission-01-client-details$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByLabel('Client')).toBeVisible()

  await expect(page).toHaveScreenshot('client-details-layout.png', { fullPage: true })
})
