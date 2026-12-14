import { expect, test } from '@playwright/test'

test('dashboard layout matches its visual baseline', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'New submission' })).toBeVisible()
  await expect(page.getByRole('heading', {
    name: 'View completed submissions or edit draft submissions'
  })).toBeVisible()

  await expect(page).toHaveScreenshot('dashboard-layout.png', { fullPage: true })
})
