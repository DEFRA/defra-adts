import { expect, test } from '@playwright/test'

const selectSpecies = async (page, name) => {
  const input = page.getByRole('combobox', { name: 'Species' })
  await input.fill(name)
  await page.getByRole('option', { name, exact: true }).click()
}

const completeCattleDetails = async (page) => {
  await page.getByRole('radio', { name: 'Adult' }).check()
  await page.getByRole('radio', { name: 'Dairy' }).check()
  await page.getByRole('radio', { name: 'Housed' }).check()
  await page.getByRole('radio', { name: 'Female' }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
}

test.describe('Species selection', () => {
  test('shows the page content and progress', async ({ page }) => {
    await page.goto('/submission-02-species')

    await expect(page.getByRole('heading', { level: 1, name: '2. Animal details' })).toBeVisible()
    await expect(page.getByText('Tell us about the animals you want to test.')).toBeVisible()
    await expect(page.getByText('your session will time out')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back', exact: true }))
      .toHaveAttribute('href', '/submission-01-client-details')
  })

  test('shows validation errors when no species is selected', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-02-species$/)
    await expect(page).toHaveTitle(/^Error: /)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Select a species' }))
      .toHaveAttribute('href', '#species')
    await expect(page.locator('#species-error')).toContainText('Select a species')
  })

  test('rejects free text that is not in the species list', async ({ page }) => {
    await page.goto('/submission-02-species')
    const response = await page.request.post('/submission-02-species', { form: { species: 'Dragon' } })

    expect(response.status()).toBe(400)
    expect(await response.text()).toContain('Select a species from the list')
  })

  test('pre-selects the saved species when returning to the page', async ({ page }) => {
    await page.goto('/submission-02-species')
    await selectSpecies(page, 'Cattle')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-animal-details$/)

    await page.goto('/submission-02-species')
    await expect(page.getByRole('combobox', { name: 'Species' })).toHaveValue('Cattle')
  })

  test('keeps answers when the species is unchanged', async ({ page }) => {
    await page.goto('/submission-02-species')
    await selectSpecies(page, 'Cattle')
    await page.getByRole('button', { name: 'Continue' }).click()
    await completeCattleDetails(page)

    await page.goto('/submission-02-species')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
    await expect(page.getByRole('radio', { name: 'Adult' })).toBeChecked()
  })

  test('clears dependent answers when the species changes', async ({ page }) => {
    await page.goto('/submission-02-species')
    await selectSpecies(page, 'Cattle')
    await page.getByRole('button', { name: 'Continue' }).click()
    await completeCattleDetails(page)

    await page.goto('/submission-02-species')
    await selectSpecies(page, 'Chicken')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
    await expect(page.getByRole('radio', { name: 'Adult' })).not.toBeChecked()

    await page.goto('/submission-02-species')
    await selectSpecies(page, 'Cattle')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByRole('radio', { name: 'Adult' })).not.toBeChecked()
  })

  test('filters species suggestions as the user types', async ({ page }) => {
    await page.goto('/submission-02-species')
    const input = page.getByRole('combobox', { name: 'Species' })
    await input.fill('Cat')

    await expect(page.getByRole('option', { name: 'Cattle', exact: true })).toBeVisible()
    await expect(page.getByRole('option', { name: 'Chicken', exact: true })).toHaveCount(0)
  })

  test('shows a no results message for an unknown species', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByRole('combobox', { name: 'Species' }).fill('Dragon')

    await expect(page.getByRole('option', { name: 'No results found' })).toBeVisible()
  })

  test('selects a species with the keyboard', async ({ page }) => {
    await page.goto('/submission-02-species')
    const input = page.getByRole('combobox', { name: 'Species' })
    await input.pressSequentially('Catt')
    await expect(page.getByRole('option', { name: 'Cattle', exact: true })).toBeVisible()
    await input.press('ArrowDown')
    await input.press('Enter')
    await expect(input).toHaveValue('Cattle')

    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
  })

  test('shows placeholders in the client summary when no client has been chosen', async ({ page }) => {
    await page.goto('/submission-02-species')

    await expect(page.getByText('No client name set')).toBeVisible()
    await expect(page.getByText('No address set')).toBeVisible()
    await expect(page.getByText('No CPH number set')).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Species' })).toBeVisible()
  })

  test('returns to client details with the client choice kept', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await page.getByRole('combobox', { name: 'Client' }).fill('Example Farm')
    await page.getByRole('option', {
      name: 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789',
      exact: true
    }).click()
    await page.getByRole('radio', { name: 'Yes', exact: true }).check()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-species$/)
    await expect(page.getByText('Example Farm').first()).toBeVisible()
    await expect(page.getByText('12/345/6789')).toBeVisible()

    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await expect(page.getByRole('combobox', { name: 'Client' })).toHaveValue(/Example Farm/)
  })
})

test.describe('Species selection without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('submits the native select', async ({ page }) => {
    await page.goto('/submission-02-species')
    await expect(page.locator('select#species')).toBeVisible()

    await page.locator('select#species').selectOption('Cattle')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
  })
})
