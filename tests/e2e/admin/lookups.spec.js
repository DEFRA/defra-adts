import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const code = `0E${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`
const rowOf = (page, text = code) => page.locator('tbody tr', { hasText: text })

const openLookupPageWith = async (page, lookupNumber, text) => {
  await page.goto(`/crud/${lookupNumber}/edit`)
  while (!(await rowOf(page, text).count())) {
    const next = page.getByRole('link', { name: /Next/ })
    if (!(await next.count())) {
      throw new Error(`Could not find ${text} in lookup ${lookupNumber}`)
    }
    await next.click()
  }
}

// Follow pagination only when the target is not on the first page.
const openSpeciesPageWith = async (page, text = code) => {
  await openLookupPageWith(page, 6, text)
}

const createSpecies = async (page, itemCode, description) => {
  await page.goto('/crud/6/create')
  await page.locator('#code_0').fill(itemCode)
  await page.locator('#description_0').fill(description)
  await page.locator('#index_0').fill('0')
  await page.getByRole('button', { name: 'Save changes' }).click()

  await expect(page).toHaveURL(/\/crud\/6\/edit/)
  const row = rowOf(page, itemCode)
  await expect(row).toBeVisible()
  return row
}

const codesInRowOrder = async (page, codes) => {
  const rows = await Promise.all(codes.map(async (itemCode) => {
    const row = rowOf(page, itemCode)
    await expect(row).toHaveCount(1)
    const position = await row.evaluate((element) =>
      Array.from(element.parentElement.children).indexOf(element)
    )
    return { code: itemCode, position }
  }))

  return rows.sort((first, second) => first.position - second.position).map(({ code: itemCode }) => itemCode)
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
    const row = await createSpecies(page, code, 'E2E test species')
    await expect(row.getByRole('textbox', { name: /Description/ })).toHaveValue('E2E test species')
  })

  test('creates ten rows with a tied display order and lists them by code', async ({ page }) => {
    const prefix = `0T${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`
    const codes = Array.from({ length: 10 }, (_, index) => `${prefix}${String(index).padStart(2, '0')}`)
    await page.goto('/crud/3/create')

    for (const [index, itemCode] of codes.entries()) {
      await page.locator(`#code_${index}`).fill(itemCode)
      await page.locator(`#name_${index}`).fill(`E2E county ${index}`)
      await page.locator(`#index_${index}`).fill('0')
    }
    await page.getByRole('button', { name: 'Save changes' }).click()

    await expect(page).toHaveURL(/\/crud\/3\/edit/)
    expect(await codesInRowOrder(page, codes)).toEqual([...codes].sort())

    await page.goto(`/crud/3/delete?code=${encodeURIComponent(codes[0])}`)
    await expect(page.getByRole('button', { name: 'Confirm delete' })).toBeVisible()
    await page.getByRole('link', { name: 'Cancel' }).click()
    await expect(page).toHaveURL(/\/crud\/3\/edit/)
    await expect(rowOf(page, codes[0])).toHaveCount(1)

    const editedCode = codes[5]
    const editedRow = rowOf(page, editedCode)
    await expect(editedRow).toBeVisible()
    const displayOrder = editedRow.locator('input[name^="index_"]')
    await expect(displayOrder).toHaveValue('0')
    await displayOrder.fill('1')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page).toHaveURL(/\/crud\/3\/edit/)
    expect(await codesInRowOrder(page, codes)).toEqual([
      ...codes.filter((itemCode) => itemCode !== editedCode).sort(),
      editedCode
    ])

    for (const itemCode of codes) {
      await page.goto(`/crud/3/delete?code=${encodeURIComponent(itemCode)}`)
      await page.getByRole('button', { name: 'Confirm delete' }).click()
    }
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

  test('paginates 50-row lists without an editable ID column', async ({ page }) => {
    await page.goto('/crud/7/edit')
    const next = page.getByRole('link', { name: /Next/ })
    test.skip(!(await next.count()), 'Fewer than one page of breeds seeded')

    await expect(page.locator('tbody tr')).toHaveCount(50)
    await expect(page.getByRole('columnheader', { name: 'Id', exact: true })).toHaveCount(0)
    await expect(page.locator('tbody input[name^="id_"]')).toHaveCount(0)

    await next.click()
    await expect(page).toHaveURL(/page=2/)
    const secondPageRowCount = await page.locator('tbody tr').count()
    expect(secondPageRowCount).toBeGreaterThan(0)
    expect(secondPageRowCount).toBeLessThanOrEqual(50)
    await expect(page.getByRole('columnheader', { name: 'Id', exact: true })).toHaveCount(0)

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

  test('creates and deletes a species after confirmation', async ({ page }) => {
    const deletionCode = `0D${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`
    const row = await createSpecies(page, deletionCode, 'E2E species for deletion')

    await row.getByRole('button', { name: /Delete/ }).click()
    await expect(page.getByRole('button', { name: 'Confirm delete' })).toBeVisible()
    await page.getByRole('button', { name: 'Confirm delete' }).click()

    await expect(page).toHaveURL(/\/crud\/6\/edit/)
    await page.goto(`/crud/6/delete?code=${encodeURIComponent(deletionCode)}`)
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  })
})
