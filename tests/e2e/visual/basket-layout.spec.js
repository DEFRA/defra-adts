import { expect, test } from '@playwright/test'

test('empty basket layout matches its visual baseline', async ({ page }) => {
  await page.goto('/submission-05-basket')

  await expect(page.getByRole('heading', { level: 1, name: '5. Your basket' })).toBeVisible()
  await expect(page.getByText('No tests in basket', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add another test' })).toBeVisible()
  await expect(page).toHaveScreenshot('basket-layout.png', { fullPage: true })
})
