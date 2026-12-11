import { expect, test } from '@playwright/test'

test('dashboard page matches its visual baseline', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'New submission' })).toBeVisible()

  await expect(page).toHaveScreenshot('dashboard.png', { fullPage: true })
})
