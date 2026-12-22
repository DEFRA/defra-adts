import { expect, test } from '@playwright/test'

test('animal details species layout matches its visual baseline', async ({ page }) => {
  await page.goto('/submission-02-species')

  await expect(page.getByRole('heading', { level: 1, name: '2. Animal details' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Species' })).toBeVisible()

  await expect(page).toHaveScreenshot('animal-details-species-layout.png', { fullPage: true })
})
