import { expect, test as base } from '@playwright/test'
import { TestsPage } from '../pages/tests.page.js'

const completeClinicalHistory = async (page) => {
  const sampleTakenDate = page.getByRole('group', { name: 'Date the sample was taken' })
  await sampleTakenDate.getByRole('textbox', { name: 'Day' }).fill('5')
  await sampleTakenDate.getByRole('textbox', { name: 'Month' }).fill('3')
  await sampleTakenDate.getByRole('textbox', { name: 'Year' }).fill('2025')
  await page.getByRole('radio', { name: 'No', exact: true }).check()
  await page
    .getByRole('group', { name: 'Select clinical signs in order of importance' })
    .getByRole('checkbox')
    .first()
    .check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-04-tests$/)
}

const selectExampleFarmClient = async (page) => {
  const client = page.getByRole('combobox', { name: 'Client' })
  await client.fill('Example Farm')
  await page.getByRole('option', {
    name: 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789',
    exact: true
  }).click()
  await page.getByRole('radio', { name: 'Yes', exact: true }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-02-species$/)
}

export const completeExistingClientJourney = async (page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sick animal submission', exact: true }).click()
  await expect(page).toHaveURL(/\/submission-01-client-details$/)
  await selectExampleFarmClient(page)

  await page.getByRole('combobox', { name: 'Species' }).fill('Cattle')
  await page.getByRole('option', { name: 'Cattle', exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-02-animal-details$/)
  await page.getByRole('radio', { name: 'Adult', exact: true }).check()
  await page.getByRole('radio', { name: 'Dairy', exact: true }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
  await completeClinicalHistory(page)
}

export const test = base.extend({
  cattleAnimalDetailsPage: async ({ page }, use) => {
    await page.goto('/submission-01-client-details')
    await selectExampleFarmClient(page)
    await expect(page.getByText('Example Farm').first()).toBeVisible()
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
  },

  clinicalHistoryCompletePage: async ({ clinicalHistoryPage }, use) => {
    const page = clinicalHistoryPage
    await completeClinicalHistory(page)
    await use(page)
  },

  existingClientTestsPage: async ({ page }, use) => {
    await completeExistingClientJourney(page)
    await use(new TestsPage(page))
  }
})
