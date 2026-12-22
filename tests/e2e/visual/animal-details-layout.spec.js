import { expect, test } from '@playwright/test'
import { selectSpecies } from './helpers.js'

test('animal details layout matches its visual baseline', async ({ page }) => {
  await page.goto('/submission-02-species')
  await selectSpecies(page, 'Cattle')
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-02-animal-details$/)
  await expect(page.getByRole('heading', { level: 1, name: '2. Animal details' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Age category' })).toBeVisible()

  await expect(page).toHaveScreenshot('animal-details-layout.png', { fullPage: true })
})
