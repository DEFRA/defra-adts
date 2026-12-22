import { expect, test } from '@playwright/test'

test('choose tests layout matches its visual baseline', async ({ page }) => {
  await page.goto('/submission-02-species')
  await page.getByRole('combobox', { name: 'Species' }).fill('Cattle')
  await page.getByRole('option', { name: 'Cattle', exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-02-animal-details$/)
  await page.getByRole('radio', { name: 'Adult', exact: true }).check()
  await page.getByRole('radio', { name: 'Dairy', exact: true }).check()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
  const sampleTakenDate = page.getByRole('group', { name: 'Date the sample was taken' })
  await sampleTakenDate.getByRole('textbox', { name: 'Day' }).fill('12')
  await sampleTakenDate.getByRole('textbox', { name: 'Month' }).fill('2')
  await sampleTakenDate.getByRole('textbox', { name: 'Year' }).fill('2026')
  await page.getByRole('group', { name: 'Have you contacted us about the same case?' })
    .getByRole('radio', { name: 'No', exact: true }).check()

  const clinicalSigns = page.getByRole('group', {
    name: 'Select clinical signs in order of importance'
  })
  for (const sign of ['Skin', 'Abortion', 'Respiratory']) {
    await clinicalSigns.getByRole('checkbox', { name: sign, exact: true }).check()
  }
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-04-tests$/)
  await expect(page.getByRole('heading', { level: 1, name: '4. Choose tests' })).toBeVisible()
  await expect(page.getByRole('searchbox', {
    name: /Enter any terms related to the tests you need/
  })).toBeVisible()
  await expect(page.locator('.app-basket-summary')).toContainText('No tests in basket')

  await expect(page).toHaveScreenshot('choose-tests-layout.png', { fullPage: true })
})
