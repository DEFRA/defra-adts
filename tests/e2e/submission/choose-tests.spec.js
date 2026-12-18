import { expect } from '@playwright/test'
import { test } from '../fixtures/submission-flow.js'

/**
 * @story submission-choose-tests
 * @acs navigation, validation, manual-search, advisor-filtering, basket-totals, persistence, keyboard
 */
test.describe('Choose tests page', () => {
  test('shows the page and reports an error when continuing with an empty basket', async ({ testsPage }) => {
    const page = testsPage

    await expect(page).toHaveURL(/\/submission-04-tests$/)
    await expect(page).toHaveTitle('Choose tests – ADTS')
    await expect(page.getByRole('heading', { level: 1, name: '4. Choose tests' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back', exact: true }))
      .toHaveAttribute('href', '/submission-03-clinical-history')
    await expect(page.getByRole('radio', { name: 'No', exact: true })).toBeChecked()
    await expect(page.locator('.app-basket-summary')).toContainText('No tests in basket')
    await expect(page.locator('.app-basket-summary__list dd').nth(0)).toHaveText('0')
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£0.00')

    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-04-tests$/)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Please add at least one test to the basket' }))
      .toHaveAttribute('href', '#test-results')
  })

  test('searches for PC0384, adds it, and preserves the basket after reload', async ({ testsPage }) => {
    const page = testsPage
    const search = page.getByRole('searchbox', {
      name: /Enter any terms related to the tests you need/
    })
    const results = page.locator('#test-results')

    await search.fill('PC0384')
    await expect(results.getByRole('heading', { name: 'Bov.Resp.Dis. Serol. Package A' }))
      .toBeVisible()
    await results.getByRole('button', { name: 'Add PC0384 to basket' }).click()

    await expect(page.getByText('Bov.Resp.Dis. Serol. Package A has been added to your basket.'))
      .toBeVisible()
    await expect(page.locator('.app-basket-summary__list dd').nth(0)).toHaveText('1')
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£35.00')
    await expect(search).toHaveValue('PC0384')

    await page.reload()
    await expect(page.locator('.app-basket-summary__list dd').nth(0)).toHaveText('1')
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£35.00')
  })

  test('shows the correct total items and cost after adding two tests', async ({ testsPage }) => {
    const page = testsPage
    const search = page.getByRole('searchbox', {
      name: /Enter any terms related to the tests you need/
    })
    const results = page.locator('#test-results')

    await search.fill('PC0203')
    await expect(results.getByRole('heading', { name: 'Synthetic mastitis test' }))
      .toBeVisible()
    await results.getByRole('button', { name: 'Add PC0203 to basket' }).click()
    await expect(page.locator('.app-basket-summary__list dd').nth(0)).toHaveText('1')
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£12.50')

    await search.fill('PC0384')
    await expect(results.getByRole('heading', { name: 'Bov.Resp.Dis. Serol. Package A' }))
      .toBeVisible()
    await results.getByRole('button', { name: 'Add PC0384 to basket' }).click()

    await expect(page.locator('.app-basket-summary__list dd').nth(0)).toHaveText('2')
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£47.50')
  })

  test('filters advice by Respiratory and Serum using the keyboard, then adds the test', async ({ testsPage }) => {
    const page = testsPage
    const adviceYes = page.getByRole('radio', { name: 'Yes', exact: true })

    await adviceYes.focus()
    await page.keyboard.press('Space')
    await expect(page.getByLabel('Clinical sign or disease category')).toBeVisible()

    const category = page.getByLabel('Clinical sign or disease category')
    const sampleType = page.getByLabel('Filter by sample type')
    await category.selectOption({ label: 'Respiratory' })
    await expect(sampleType.locator('option', { name: 'Serum', exact: true })).toHaveCount(1)
    await sampleType.selectOption({ label: 'Serum' })

    const results = page.locator('#test-results')
    await expect(results.getByRole('heading', { name: 'Bov.Resp.Dis. Serol. Package B' }))
      .toBeVisible()
    await results.getByRole('button', { name: 'Add PC0385 to basket' }).click()

    await expect(page.getByText('Bov.Resp.Dis. Serol. Package B has been added to your basket.'))
      .toBeVisible()
    await expect(page.locator('.app-basket-summary__list dd').nth(0)).toHaveText('1')
    await expect(page.locator('.app-basket-summary__list dd').nth(1)).toHaveText('£76.20')
  })
})
