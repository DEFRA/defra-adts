import { expect, test } from '@playwright/test'

const goToCattleDetails = async (page) => {
  await page.goto('/submission-02-species')
  await expect(page.locator('.autocomplete__input')).toBeVisible()
  await page.getByRole('combobox', { name: 'Species' }).fill('Cattle')
  await page.getByRole('option', { name: 'Cattle', exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-02-animal-details$/)
  await expect(page.locator('.autocomplete__input')).toBeVisible()
}

const radioLabels = (page, group) =>
  page.getByRole('group', { name: group }).getByRole('radio')

test.describe('Animal details page', () => {
  test.beforeEach(async ({ page }) => {
    await goToCattleDetails(page)
  })

  test('shows page content, selected species and change species link', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: '2. Animal details' })).toBeVisible()
    await expect(page.getByText('Tell us about the animals you want to test.')).toBeVisible()
    await expect(page.getByText('Species:')).toBeVisible()
    await expect(page.getByText('Cattle', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Change species' }))
      .toHaveAttribute('href', '/submission-02-species')
    await expect(page.getByRole('link', { name: 'Back', exact: true }))
      .toHaveAttribute('href', '/submission-02-species')
    await expect(page.getByText('No client name set')).toBeVisible()
    await expect(page.getByText('No CPH number set')).toBeVisible()
  })

  test('offers the full set of cattle options for each question', async ({ page }) => {
    await expect(radioLabels(page, 'Sex (optional)')).toHaveCount(5)
    await expect(radioLabels(page, 'Age category')).toHaveCount(7)
    await expect(radioLabels(page, 'Purpose')).toHaveCount(7)
    await expect(radioLabels(page, 'Where are they kept? (optional)')).toHaveCount(4)
    await expect(radioLabels(page, 'Is the farm accredited organic? (optional)')).toHaveCount(4)

    for (const name of ['Castrate', 'Female', 'Male']) {
      await expect(page.getByRole('radio', { name, exact: true })).toBeVisible()
    }
    for (const name of ['Neonatal (1 week old or less)', 'Pre weaned', 'Post weaned', 'Adult', 'Unknown']) {
      await expect(page.getByRole('radio', { name, exact: true })).toBeVisible()
    }
    for (const name of ['Dairy', 'Suckler', 'Beef finisher', 'Calf rearer', 'Captive/zoo']) {
      await expect(page.getByRole('radio', { name, exact: true })).toBeVisible()
    }
    for (const name of ['In transition', 'No']) {
      await expect(page.getByRole('radio', { name, exact: true })).toBeVisible()
    }
  })

  test('shows validation errors when age category and purpose are missing', async ({ page }) => {
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
    await expect(page).toHaveTitle(/^Error: /)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Select the age category' }))
      .toHaveAttribute('href', '#ageCategory')
    await expect(page.getByRole('link', { name: 'Select the purpose' }))
      .toHaveAttribute('href', '#purpose')
    await expect(page.getByRole('group', { name: 'Age category' }))
      .toContainText('Select the age category')
    await expect(page.getByRole('group', { name: 'Purpose' })).toContainText('Select the purpose')
  })

  test('shows only the remaining error when one required answer is given', async ({ page }) => {
    await page.getByRole('radio', { name: 'Adult', exact: true }).check()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page.getByRole('link', { name: 'Select the purpose' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Select the age category' })).toHaveCount(0)
    await expect(page.getByRole('radio', { name: 'Adult', exact: true })).toBeChecked()
  })

  test('continues with only the required answers', async ({ page }) => {
    await page.getByRole('radio', { name: 'Adult', exact: true }).check()
    await page.getByRole('radio', { name: 'Dairy', exact: true }).check()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
  })

  test('adds and removes animal ID inputs when the number of animals changes', async ({ page }) => {
    const count = page.getByLabel('Number of animals')
    await expect(page.getByRole('textbox', { name: /^Animal \d+:/ })).toHaveCount(1)

    await count.selectOption('3')
    await expect(page.getByRole('textbox', { name: /^Animal \d+:/ })).toHaveCount(3)

    await count.selectOption('10')
    await expect(page.getByRole('textbox', { name: /^Animal \d+:/ })).toHaveCount(10)

    await count.selectOption('1')
    await expect(page.getByRole('textbox', { name: /^Animal \d+:/ })).toHaveCount(1)
  })

  test('shows no results for a breed that is not in the list', async ({ page }) => {
    await page.getByLabel('Breed (optional)').fill('Zzzz unknown breed')
    await expect(page.getByRole('option', { name: 'No results found' })).toBeVisible()
  })

  test('validates and preserves age details when the age is invalid', async ({ page }) => {
    await page.getByRole('radio', { name: 'Adult', exact: true }).check()
    await page.getByRole('radio', { name: 'Dairy', exact: true }).check()
    await page.getByLabel('Age', { exact: true }).fill('-1')
    await page.getByLabel('Age Indicator').selectOption({ label: 'Months' })
    await page.getByLabel('Is this an estimate?').check()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page.getByRole('link', { name: 'Enter an age of 0 or more' }))
      .toHaveAttribute('href', '#age')
    await expect(page.getByLabel('Age', { exact: true })).toHaveValue('-1')
    await expect(page.getByLabel('Age Indicator')).toHaveValue(/months/i)
    await expect(page.getByLabel('Is this an estimate?')).toBeChecked()
    await expect(page.getByRole('radio', { name: 'Adult', exact: true })).toBeChecked()
  })

  test('shows the new species and removes cattle options after changing species', async ({ page }) => {
    await page.getByRole('link', { name: 'Change species' }).click()
    await expect(page).toHaveURL(/\/submission-02-species$/)
    await expect(page.locator('.autocomplete__input')).toBeVisible()

    await page.getByRole('combobox', { name: 'Species' }).fill('Chicken')
    await page.getByRole('option', { name: /^Chicken/ }).first().click()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
    await expect(page.locator('p.govuk-body')
      .filter({ hasText: /^Species:/ })
      .locator('strong')).toHaveText('Chicken')
    await expect(page.getByRole('radio', { name: 'Suckler', exact: true })).toHaveCount(0)
    await expect(page.getByRole('radio', { name: 'Beef finisher', exact: true })).toHaveCount(0)
    await expect(page.getByRole('group', {
      name: 'Is the farm accredited organic? (optional)'
    })).toHaveCount(0)
  })

  test('redirects to the species page when no species has been chosen', async ({ browser }) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto('/submission-02-animal-details')

    await expect(page).toHaveURL(/\/submission-02-species$/)
    await expect(page.getByRole('combobox', { name: 'Species' })).toBeVisible()
    await context.close()
  })
})
