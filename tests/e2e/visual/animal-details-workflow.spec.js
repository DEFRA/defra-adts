import { expect, test } from '@playwright/test'

const goToCattleDetails = async (page) => {
  await page.goto('/submission-02-species')
  await page.getByRole('combobox', { name: 'Species' }).fill('Cattle')
  await page.getByRole('option', { name: 'Cattle', exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-02-animal-details$/)
}

test.describe('Animal details workflows', () => {
  test('filled-in animal details match the visual baseline', async ({ page }) => {
    await goToCattleDetails(page)

    await page.locator('.autocomplete__input').fill('Friesian')
    await page.getByRole('option', { name: 'Friesian', exact: true }).click()
    await page.getByLabel('Number of animals').selectOption('3')
    await expect(page.getByRole('textbox', { name: /^Animal \d+:/ })).toHaveCount(3)
    await page.getByRole('textbox', { name: 'Animal 1:' }).fill('UK0001')
    await page.getByRole('textbox', { name: 'Animal 2:' }).fill('UK0002')
    await page.getByRole('textbox', { name: 'Animal 3:' }).fill('UK0003')
    await page.getByRole('radio', { name: 'Female', exact: true }).check()
    await page.getByRole('radio', { name: 'Adult', exact: true }).check()
    await page.getByLabel('Age', { exact: true }).fill('4')
    await page.getByLabel('Age Indicator').selectOption({ label: 'Years' })
    await page.getByLabel('Is this an estimate?').check()
    await page.getByRole('radio', { name: 'No', exact: true }).check()
    await page.getByRole('radio', { name: 'Dairy', exact: true }).check()
    await page.getByRole('radio', { name: 'Housed', exact: true }).check()

    await expect(page.locator('.autocomplete__input')).toHaveValue('Friesian')
    await expect(page.locator('.autocomplete__menu--visible')).toHaveCount(0)
    await page.getByRole('heading', { level: 1, name: '2. Animal details' }).click()

    await expect(page).toHaveScreenshot('animal-details-filled-in.png', { fullPage: true })
  })

  test('animal details validation errors match the visual baseline', async ({ page }) => {
    await goToCattleDetails(page)
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Select the age category' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Select the purpose' })).toBeVisible()

    await expect(page).toHaveScreenshot('animal-details-errors.png', { fullPage: true })
  })
})
