import { expect, test } from '@playwright/test'
import { test as submissionTest } from './fixtures/submission-flow.js'
import { checkAccessibility } from './utils/axe.js'
import { createDashboardDraft } from './dashboard/draft-test-helpers.js'
import { DashboardPage } from './pages/dashboard.page.js'

test.describe('Page-level accessibility', () => {
  test('Dashboard page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'New submission' })).toBeVisible()

    await checkAccessibility(page)
  })

  test('Client details page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await expect(page.getByRole('heading', { name: '1. Client details' })).toBeVisible()

    await checkAccessibility(page)
  })

  test('Species page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-02-species')
    await expect(page.getByLabel('Species')).toBeVisible()

    await checkAccessibility(page)
  })

  test('Animal details page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByLabel('Species').fill('Cattle')
    await page.getByRole('option', { name: 'Cattle', exact: true }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-animal-details$/)
    await expect(page.getByLabel('Number of animals')).toBeVisible()

    await checkAccessibility(page)
  })

  test('Clinical history page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-03-clinical-history')
    await expect(page.getByRole('heading', { name: '3. Clinical history' })).toBeVisible()

    await checkAccessibility(page)
  })

  submissionTest('Choose tests page default state has no critical or serious axe violations', async ({ testsPage }) => {
    await expect(testsPage.getByRole('heading', { name: '4. Choose tests' })).toBeVisible()

    await checkAccessibility(testsPage)
  })

  test('Results page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page).toHaveURL(/\/results/)
    await expect(page.getByRole('heading', { name: 'Submission search results' })).toBeVisible()

    await checkAccessibility(page)
  })

  test('Lookup management page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/crud/')
    await expect(page.getByRole('heading', { name: 'Lookups Management' })).toBeVisible()

    await checkAccessibility(page)
  })

  test('Lookup edit page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/crud/6/edit')
    await expect(page.getByRole('heading', { name: 'Edit Species Lookup Table' })).toBeVisible()

    await checkAccessibility(page)
  })

  test('Lookup create page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/crud/6/create')
    await expect(page.getByRole('heading', { name: 'Create Species Lookup Table Values' })).toBeVisible()

    await checkAccessibility(page)
  })

  test('Information message page has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/information-message')
    await expect(page.getByRole('heading', { level: 1, name: /information message/ })).toBeVisible()

    await checkAccessibility(page)
  })

  test('Lookup delete confirmation has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/crud/6/delete?code=CATTLE')
    await expect(page.getByRole('heading', { name: 'Delete lookup table item' })).toBeVisible()

    await checkAccessibility(page)
  })
})

test.describe('Interactive accessibility states', () => {
  test('Dashboard submission actions and search filters follow keyboard tab order', async ({ page }) => {
    await page.goto('/')

    const controls = [
      page.getByRole('button', { name: 'Sick animal submission', exact: true }),
      page.getByRole('button', { name: 'Healthy animal submission', exact: true }),
      page.getByLabel('Client'),
      page.getByLabel('Clinician'),
      page.getByLabel('Status'),
      page.getByLabel('Submitted date'),
      page.getByRole('button', { name: 'Search' })
    ]

    await controls[0].focus()
    await expect(controls[0]).toBeFocused()

    for (const control of controls.slice(1)) {
      await page.keyboard.press('Tab')
      await expect(control).toBeFocused()
    }
  })

  test('Draft results and continued draft details have no critical or serious axe violations', async ({ page }) => {
    const clientName = await createDashboardDraft(page, 'accessibility')
    const dashboard = new DashboardPage(page)

    await dashboard.goto()
    await dashboard.fillClientFilter(clientName)
    await dashboard.statusFilter.selectOption('draft')
    await dashboard.submitSearch()

    await expect(page.getByRole('heading', { name: 'Submission search results' })).toBeVisible()
    await expect(dashboard.submissionCount).toHaveText('1 submissions matching criteria')

    const draftCard = dashboard.submissionCards.filter({ hasText: clientName })
    await expect(draftCard).toHaveCount(1)
    await expect(draftCard.getByRole('link', { name: /^Continue draft / })).toBeVisible()
    await expect(draftCard.getByRole('link', { name: /^Cancel draft / })).toBeVisible()
    await checkAccessibility(page)

    await draftCard.getByRole('link', { name: /^Continue draft / }).click()
    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await expect(page.getByRole('combobox', { name: 'Client' }))
      .toHaveValue(`${clientName}, Synthetic Farm, 1 Synthetic Road, AB1 2CD`)
    await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeChecked()
    await checkAccessibility(page)
  })

  test('Dashboard status filter can be operated with the keyboard', async ({ page }) => {
    await page.goto('/')

    const status = page.getByLabel('Status')
    await status.focus()
    await page.keyboard.press('d')
    await expect(status).toHaveValue('draft')
  })

  test('Client autocomplete suggestions have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    const clientInput = page.getByLabel('Client')
    await clientInput.fill('Second Example Farm')
    await expect(page.getByRole('option', { name: 'Second Example Farm', exact: true })).toBeVisible()
    await expect(page.locator('.autocomplete__hint')).toHaveAttribute('aria-hidden', 'true')

    await checkAccessibility(page)

    await clientInput.focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(clientInput).toHaveValue('Second Example Farm')
    await expect(page.locator('#client-select')).toHaveValue('42')
  })

  test('Species autocomplete suggestions have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByLabel('Species').fill('Cattle')
    await expect(page.getByRole('option', { name: 'Cattle', exact: true })).toBeVisible()
    await expect(page.locator('.autocomplete__hint')).toHaveAttribute('aria-hidden', 'true')

    await checkAccessibility(page)
  })

  test('Breed autocomplete suggestions have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByLabel('Species').fill('Cattle')
    await page.getByRole('option', { name: 'Cattle', exact: true }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-animal-details$/)

    const breedInput = page.locator('.govuk-form-group:has(label:has-text("Breed (optional)")) .autocomplete__input')
    await expect(breedInput).toBeVisible()
    await breedInput.fill('Holstein Cross')
    await expect(page.getByRole('option', { name: 'Holstein Cross', exact: true })).toBeVisible()
    await expect(page.locator('.autocomplete__hint')).toHaveAttribute('aria-hidden', 'true')

    await checkAccessibility(page)

    await breedInput.focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(breedInput).toHaveValue('Holstein Cross')
    await expect(page.locator('#breed-select')).toHaveValue('HOLSTEIN_X')
  })

  test('Revealed animal address fields have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await page.getByRole('radio', { name: 'No', exact: true }).check()
    await expect(page.locator('#animalAddress')).toBeVisible()

    await checkAccessibility(page)
  })

  test('Animal ID fields for the selected animal count have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByLabel('Species').fill('Cattle')
    await page.getByRole('option', { name: 'Cattle', exact: true }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-animal-details$/)

    await page.getByLabel('Number of animals').selectOption('3')
    await expect(page.getByLabel('Animal 3:')).toBeVisible()
    await expect(page.getByLabel('Animal 4:')).toBeHidden()

    await checkAccessibility(page)
  })

  test('Client details validation errors have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.locator('.govuk-error-summary')).toBeFocused()

    await checkAccessibility(page)
  })

  test('Species validation errors have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.locator('.govuk-error-summary')).toBeFocused()

    await checkAccessibility(page)
  })

  test('Animal details validation errors have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-02-species')
    await page.getByLabel('Species').fill('Cattle')
    await page.getByRole('option', { name: 'Cattle', exact: true }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-animal-details$/)

    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.locator('.govuk-error-summary')).toBeFocused()

    await checkAccessibility(page)
  })

  test('Clinical history validation errors have no critical or serious axe violations', async ({ page }) => {
    await page.goto('/submission-03-clinical-history')
    await page.locator('#sampleTakenDate-day').fill('31')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.locator('.govuk-error-summary')).toBeFocused()

    await checkAccessibility(page)
  })

  submissionTest('Choose tests manual results and basket state have no critical or serious axe violations', async ({ testsPage }) => {
    const page = testsPage
    const search = page.getByRole('searchbox', {
      name: /Enter any terms related to the tests you need/
    })
    await search.fill('PC0384')
    const results = page.locator('#test-results')
    await expect(results.getByRole('heading', { name: 'Bov.Resp.Dis. Serol. Package A' }))
      .toBeVisible()
    await checkAccessibility(page)

    await results.getByRole('button', { name: 'Add PC0384 to basket' }).click()
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£35.00')
    await checkAccessibility(page)
  })

  submissionTest('Choose tests advisor results have no critical or serious axe violations', async ({ testsPage }) => {
    const page = testsPage
    await page.getByRole('radio', { name: 'Yes', exact: true }).check()
    await page.getByLabel('Clinical sign or disease category').selectOption({ label: 'Respiratory' })
    const sampleType = page.getByLabel('Filter by sample type')
    await expect(sampleType.locator('option', { name: 'Serum', exact: true })).toHaveCount(1)
    await sampleType.selectOption({ label: 'Serum' })

    const results = page.locator('#test-results')
    await expect(results.getByRole('heading', { name: 'Bov.Resp.Dis. Serol. Package B' }))
      .toBeVisible()
    await checkAccessibility(page)

    await results.getByRole('button', { name: 'Add PC0385 to basket' }).click()
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£76.20')
    await checkAccessibility(page)
  })

  submissionTest('Choose tests empty-basket validation state has no critical or serious axe violations', async ({ testsPage }) => {
    const page = testsPage
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.locator('.govuk-error-summary')).toBeFocused()

    await checkAccessibility(page)
  })

  submissionTest('Single-lab delivery address has no critical or serious axe violations', async ({ testsPage }) => {
    const page = testsPage
    const search = page.getByRole('searchbox', {
      name: /Enter any terms related to the tests you need/
    })
    await search.fill('PC0384')
    await page.locator('#test-results')
      .getByRole('button', { name: 'Add PC0384 to basket' }).click()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-05-basket$/)
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-06-delivery-address$/)
    await expect(page.getByText('Your tests will be carried out at one laboratory.'))
      .toBeVisible()
    await expect(page.getByRole('heading', { name: 'Send samples to' }))
      .toBeVisible()
    await expect(page.getByText(
      'You can print the address label and dispatch note when you have completed your submission.'
    )).toBeVisible()
    await expect(page.getByText('Telephone: 01234 567890')).toBeVisible()
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'lab@example.test' }))
      .toHaveAttribute('href', 'mailto:lab@example.test')

    const readTypography = (locator) => locator.evaluate((element) => {
      const { fontFamily, fontSize } = window.getComputedStyle(element)
      return { fontFamily, fontSize }
    })
    const desktopTypography = await Promise.all([
      readTypography(page.locator('.app-delivery-address-card__address')),
      readTypography(page.getByText('Telephone: 01234 567890')),
      readTypography(page.getByRole('link', { name: 'lab@example.test' }))
    ])
    expect(desktopTypography[1]).toEqual(desktopTypography[0])
    expect(desktopTypography[2]).toEqual(desktopTypography[0])

    await checkAccessibility(page)

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByText('Telephone: 01234 567890')).toBeVisible()
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)

    const mobileTypography = await Promise.all([
      readTypography(page.locator('.app-delivery-address-card__address')),
      readTypography(page.getByText('Telephone: 01234 567890')),
      readTypography(page.getByRole('link', { name: 'lab@example.test' }))
    ])
    expect(mobileTypography[1]).toEqual(mobileTypography[0])
    expect(mobileTypography[2]).toEqual(mobileTypography[0])

    await checkAccessibility(page)
  })
})

submissionTest('Clinical history revealed same-case fields have no critical or serious axe violations', async ({ clinicalHistoryPage }) => {
  const page = clinicalHistoryPage
  await page.getByRole('radio', { name: 'Yes', exact: true }).check()
  await expect(page.locator('#previous-submission-reference')).toBeVisible()

  await checkAccessibility(page)
})
