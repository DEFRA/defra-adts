import { expect, test } from '@playwright/test'

const goToChooseTests = async (page) => {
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
}

test.describe('Choose tests workflows', () => {
  test('empty basket with advice set to No shows validation errors', async ({ page }) => {
    await goToChooseTests(page)

    await expect(page.getByRole('radio', { name: 'No', exact: true })).toBeChecked()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-04-tests$/)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.getByRole('link', {
      name: 'Please add at least one test to the basket'
    })).toBeVisible()
    await expect(page.getByRole('searchbox', {
      name: /Enter any terms related to the tests you need/
    })).toBeVisible()

    await expect(page).toHaveScreenshot('choose-tests-no-advice-empty-basket.png', { fullPage: true })
  })

  test('manual test search with advice set to No matches its visual baseline', async ({ page }) => {
    await goToChooseTests(page)

    await expect(page.getByRole('radio', { name: 'No', exact: true })).toBeChecked()
    const search = page.getByRole('searchbox', {
      name: /Enter any terms related to the tests you need/
    })
    await search.fill('PC0384')

    const results = page.locator('#test-results')
    await expect(results.getByRole('heading', {
      name: 'Bov.Resp.Dis. Serol. Package A'
    })).toBeVisible()
    await results.getByRole('button', { name: 'Add PC0384 to basket' }).click()

    await expect(page.locator('.app-basket-summary__list dd').nth(0)).toHaveText('1')
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£35.00')
    await expect(page).toHaveScreenshot('choose-tests-manual-test-added.png', { fullPage: true })
  })

  test('recommended test with advice set to Yes matches its visual baseline', async ({ page }) => {
    await goToChooseTests(page)

    await page.getByRole('radio', { name: 'Yes', exact: true }).check()
    const category = page.getByLabel('Clinical sign or disease category')
    await expect(category).toBeVisible()
    await category.selectOption({ label: 'Respiratory' })

    const results = page.locator('#test-results')
    await expect(results.getByRole('heading', {
      name: 'Bov.Resp.Dis. Serol. Package B'
    })).toBeVisible()
    await page.getByLabel('Filter by sample type').selectOption({ label: 'Serum' })
    await expect(results.getByRole('heading', {
      name: 'Bov.Resp.Dis. Serol. Package B'
    })).toBeVisible()
    await results.getByRole('button', { name: 'Add PC0385 to basket' }).click()

    await expect(page.locator('.app-basket-summary__list dd').nth(0)).toHaveText('1')
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£76.20')
    await expect(page).toHaveScreenshot('choose-tests-recommended-test-added.png', { fullPage: true })
  })

  test('empty basket with advice set to Yes shows validation errors', async ({ page }) => {
    await goToChooseTests(page)

    await page.getByRole('radio', { name: 'Yes', exact: true }).check()
    await expect(page.getByLabel('Clinical sign or disease category')).toBeVisible()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-04-tests$/)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.getByRole('link', {
      name: 'Please add at least one test to the basket'
    })).toBeVisible()
    await expect(page.getByLabel('Clinical sign or disease category')).toBeVisible()

    await expect(page).toHaveScreenshot('choose-tests-yes-advice-empty-basket.png', { fullPage: true })
  })
})
