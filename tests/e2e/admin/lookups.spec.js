import { expect, test } from '@playwright/test'

const suffix = String(Date.now()).slice(-6)
const code = `E${suffix}`
const rowOf = (page, text = code) => page.locator('tbody tr', { hasText: text })

// New items are listed last, so follow Next until the row appears
const openSpeciesPageWith = async (page, text = code) => {
  await page.goto('/crud/6/edit')
  const next = page.getByRole('link', { name: /Next/ })
  while (!(await rowOf(page, text).count()) && (await next.count())) {
    await next.click()
  }
}

test.describe.configure({ mode: 'serial' })

test.describe('Lookups management', () => {
  test('menu lists the nine lookup tables linking to their edit pages', async ({ page }) => {
    await page.goto('/crud/')
    await expect(page.getByRole('heading', { name: 'Lookups Management' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Species$/ })).toHaveAttribute('href', '/crud/6/edit')
    expect(await page.locator('main a[href^="/crud/"][href$="/edit"]').count()).toBe(9)
  })

  test('creates a species and shows it in the list', async ({ page }) => {
    await page.goto('/crud/6/create')
    await page.locator('#code_0').fill(code)
    await page.locator('#description_0').fill('E2E test species')
    await page.getByRole('button', { name: 'Save changes' }).click()

    await openSpeciesPageWith(page)
    await expect(rowOf(page).getByRole('textbox', { name: /Description/ })).toHaveValue('E2E test species')
  })

  test('rejects a duplicate code without saving', async ({ page }) => {
    await page.goto('/crud/6/create')
    await page.locator('#code_0').fill(code)
    await page.locator('#description_0').fill('Duplicate')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
  })

  test('edits a species including a checkbox', async ({ page }) => {
    await openSpeciesPageWith(page)
    await rowOf(page).getByRole('textbox', { name: /Description/ }).fill('E2E edited species')
    await rowOf(page).getByRole('checkbox', { name: /Is avian/ }).check()
    await page.getByRole('button', { name: 'Save changes' }).click()

    await openSpeciesPageWith(page)
    await expect(rowOf(page).getByRole('textbox', { name: /Description/ })).toHaveValue('E2E edited species')
    await expect(rowOf(page).getByRole('checkbox', { name: /Is avian/ })).toBeChecked()
  })

  test('warns before leaving a dirty page and lets the user stay', async ({ page }) => {
    await page.goto('/crud/6/edit')
    await page.locator('#description_0').fill('Changed but unsaved')
    await page.locator('.govuk-back-link').click()

    const warning = page.locator('[data-unsaved-warning]')
    await expect(warning).toBeVisible()
    await expect(page).toHaveURL(/\/crud\/6\/edit/)
    await page.getByRole('button', { name: 'Stay on this page' }).click()
    await expect(warning).toBeHidden()
    await expect(page.locator('#description_0')).toHaveValue('Changed but unsaved')

    await page.locator('.govuk-back-link').click()
    await page.getByRole('button', { name: 'Leave without saving' }).click()
    await expect(page).toHaveURL(/\/crud\/$/)
  })

  test('paginates the species list with Next and Previous', async ({ page }) => {
    await page.goto('/crud/7/edit')
    const next = page.getByRole('link', { name: /Next/ })
    test.skip(!(await next.count()), 'Fewer than one page of breeds seeded')
    await next.click()
    await expect(page).toHaveURL(/page=2/)
    await page.getByRole('link', { name: /Previous/ }).click()
    await expect(page).not.toHaveURL(/page=2/)
  })

  test('refuses to delete a species that still has breeds', async ({ page }) => {
    await openSpeciesPageWith(page, 'CATTLE')
    await page.locator('tbody tr', { hasText: 'CATTLE' }).getByRole('button', { name: /Delete/ }).click()
    await page.getByRole('button', { name: 'Confirm delete' }).click()
    await expect(page.getByText('Remove these first:')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Confirm delete' })).toHaveCount(0)
  })

  test('deletes the species created earlier', async ({ page }) => {
    await openSpeciesPageWith(page)
    await rowOf(page).getByRole('button', { name: /Delete/ }).click()
    await page.getByRole('button', { name: 'Confirm delete' }).click()

    await openSpeciesPageWith(page)
    await expect(rowOf(page)).toHaveCount(0)
  })
})
