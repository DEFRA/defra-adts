import { expect, test } from '@playwright/test'
import { selectSpecies } from './helpers.js'

test('clinical history layout matches its visual baseline', async ({ page }) => {
  await page.goto('/submission-02-species')
  await selectSpecies(page, 'Cattle')
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-02-animal-details$/)
  await page.getByRole('radio', { name: 'Adult', exact: true }).check()
  await page.getByRole('radio', { name: 'Dairy', exact: true }).check()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
  await expect(page.getByRole('heading', { level: 1, name: '3. Clinical history' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Date the sample was taken' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Have you contacted us about the same case?' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Select clinical signs in order of importance' })).toBeVisible()

  await expect(page).toHaveScreenshot('clinical-history-layout.png', { fullPage: true })
})
