import { expect, test as base } from '@playwright/test'

export const test = base.extend({
  cattleAnimalDetailsPage: async ({ page }, use) => {
    await page.goto('/submission-02-species')
    const species = page.getByRole('combobox', { name: 'Species' })
    await species.fill('Cattle')
    await page.getByRole('option', { name: 'Cattle', exact: true }).click()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
    await use(page)
  },

  clinicalHistoryPage: async ({ cattleAnimalDetailsPage }, use) => {
    const page = cattleAnimalDetailsPage
    await page.getByRole('radio', { name: 'Adult', exact: true }).check()
    await page.getByRole('radio', { name: 'Dairy', exact: true }).check()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
    await expect(page.getByRole('heading', { level: 1, name: '3. Clinical history' })).toBeVisible()
    await use(page)
  }
})
