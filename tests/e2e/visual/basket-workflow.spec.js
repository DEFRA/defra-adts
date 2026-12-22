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

test('basket with tests added matches its visual baseline', async ({ page }) => {
  await goToChooseTests(page)

  const search = page.getByRole('searchbox', {
    name: /Enter any terms related to the tests you need/
  })
  const results = page.locator('#test-results')

  await search.fill('PC0384')
  await expect(results.getByRole('heading', {
    name: 'Bov.Resp.Dis. Serol. Package A'
  })).toBeVisible()
  await results.getByRole('button', { name: 'Add PC0384 to basket' }).click()
  await expect(page.getByText('Bov.Resp.Dis. Serol. Package A has been added to your basket.'))
    .toBeVisible()

  await search.fill('PC0385')
  await expect(results.getByRole('heading', {
    name: 'Bov.Resp.Dis. Serol. Package B'
  })).toBeVisible()
  await results.getByRole('button', { name: 'Add PC0385 to basket' }).click()
  await expect(page.getByText('Bov.Resp.Dis. Serol. Package B has been added to your basket.'))
    .toBeVisible()

  await page.getByRole('button', { name: 'View basket' }).click()
  await expect(page).toHaveURL(/\/submission-05-basket$/)
  await expect(page.getByRole('heading', { level: 1, name: '5. Your basket' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bov.Resp.Dis. Serol. Package A' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bov.Resp.Dis. Serol. Package B' })).toBeVisible()

  await expect(page).toHaveScreenshot('basket-with-tests.png', { fullPage: true })
})

test('continuing with an empty basket shows a validation error', async ({ page }) => {
  await page.goto('/submission-05-basket')
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-05-basket$/)
  await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
  await expect(page.getByText(
    'Add at least one test to your basket before continuing.',
    { exact: true }
  )).toBeVisible()

  await expect(page).toHaveScreenshot('basket-empty-validation-error.png', { fullPage: true })
})

test('continuing without a required sample type shows a validation error', async ({ page }) => {
  await goToChooseTests(page)

  const search = page.getByRole('searchbox', {
    name: /Enter any terms related to the tests you need/
  })
  await search.fill('PC0500')
  const results = page.locator('#test-results')
  await expect(results.getByRole('heading', { name: 'Synthetic multi-sample test' })).toBeVisible()
  await results.getByRole('button', { name: 'Add PC0500 to basket' }).click()

  await page.getByRole('button', { name: 'View basket' }).click()
  await expect(page).toHaveURL(/\/submission-05-basket$/)
  await expect(page.getByLabel('Sample type')).toHaveValue('')
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-05-basket$/)
  await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
  await expect(page.getByRole('link', {
    name: 'Product PC0500 is in basket but no sample type is selected'
  })).toBeVisible()
  await expect(page.locator('#sampleType-0-error')).toContainText('Product PC0500 is in basket but no sample type is selected')
  await expect(page.getByLabel('Sample type')).toHaveAttribute('aria-describedby', 'sampleType-0-error')

  await expect(page).toHaveScreenshot('basket-missing-sample-type-error.png', { fullPage: true })
})
