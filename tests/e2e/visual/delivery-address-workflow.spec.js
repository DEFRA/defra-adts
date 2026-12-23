import { expect, test } from '@playwright/test'

test('delivery address loading error matches its visual baseline', async ({ page }) => {
  await page.goto('/submission-06-delivery-address')

  await expect(page).toHaveURL(/\/submission-06-delivery-address$/)
  await expect(page.getByRole('heading', { level: 1, name: '6. Delivery address' })).toBeVisible()
  await expect(page.getByText(
    'The laboratory delivery address could not be displayed. Refresh the page to try again.'
  )).toBeVisible()

  await expect(page).toHaveScreenshot('delivery-address-loading-error.png', { fullPage: true })
})
