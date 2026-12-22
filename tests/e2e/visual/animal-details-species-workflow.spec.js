import { expect, test } from '@playwright/test'

test.describe('Animal details species workflows', () => {
  test('species selected matches its visual baseline', async ({ page }) => {
    await page.goto('/submission-02-species')

    const species = page.getByRole('combobox', { name: 'Species' })
    await species.fill('Cattle')
    await page.getByRole('option', { name: 'Cattle', exact: true }).click()

    await expect(species).toHaveValue('Cattle')
    await expect(page.getByRole('option')).toHaveCount(0)

    await expect(page).toHaveScreenshot('animal-details-species-selected.png', { fullPage: true })
  })

  test('species validation errors match the visual baseline', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-02-species$/)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.locator('#species-error')).toContainText('Select a species')

    await expect(page).toHaveScreenshot('animal-details-species-errors.png', { fullPage: true })
  })
})
