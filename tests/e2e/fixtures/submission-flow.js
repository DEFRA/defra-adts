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
  },

  testsPage: async ({ clinicalHistoryPage }, use) => {
    const page = clinicalHistoryPage
    const sampleTakenDate = page.getByRole('group', { name: 'Date the sample was taken' })
    await sampleTakenDate.getByRole('textbox', { name: 'Day' }).fill('12')
    await sampleTakenDate.getByRole('textbox', { name: 'Month' }).fill('2')
    await sampleTakenDate.getByRole('textbox', { name: 'Year' }).fill('2026')
    await page.getByRole('group', { name: 'Have you contacted us about the same case?' })
      .getByRole('radio', { name: 'No', exact: true }).check()

    const clinicalSigns = page.getByRole('group', { name: 'Select clinical signs in order of importance' })
    for (const sign of ['Skin', 'Abortion', 'Respiratory']) {
      await clinicalSigns.getByRole('checkbox', { name: sign, exact: true }).check()
    }
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-04-tests$/)
    await use(page)
  }
})
