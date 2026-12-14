import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.describe.configure({ mode: 'serial' })

const PATH = '/information-message'
const save = (page) => page.getByRole('button', { name: 'Save changes' }).click()

// The record is shared local data, so the original values are put back after the journey.
let original

test.describe('Information message administration', () => {
  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto(PATH)
    original = {
      title: await page.getByLabel('Title').inputValue(),
      content: await page.getByLabel('Content').inputValue(),
      info: await page.getByLabel('Information', { exact: true }).isChecked(),
      error: await page.getByLabel('Error', { exact: true }).isChecked(),
      display: await page.getByLabel('Display custom message on login page').isChecked()
    }
    await page.close()
  })

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto(PATH)
    await page.getByLabel('Title').fill(original.title)
    await page.getByLabel('Content').fill(original.content)
    await page.getByLabel(original.error ? 'Error' : 'Information', { exact: true }).check()
    await page.getByLabel('Display custom message on login page').setChecked(original.display)
    await save(page)
    await page.close()
  })

  test('shows the edit form with the production layout', async ({ page }) => {
    await page.goto(PATH)

    await expect(page.getByRole('heading', { level: 1, name: /information message/ })).toBeVisible()
    await expect(page.getByLabel('Title')).toBeVisible()
    await expect(page.getByLabel('Content')).toBeVisible()
    await expect(page.getByRole('group', { name: 'What type of message is this?' })).toBeVisible()
    await expect(page.getByLabel('Display custom message on login page')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', PATH)
  })

  test('saves a changed message and shows it after reload', async ({ page }) => {
    await page.goto(PATH)
    await page.getByLabel('Title').fill('E2E title')
    await page.getByLabel('Content').fill('E2E content')
    await page.getByLabel('Error', { exact: true }).check()
    await page.getByLabel('Display custom message on login page').uncheck()
    await save(page)

    await expect(page.getByText('Information message saved')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Title')).toHaveValue('E2E title')
    await expect(page.getByLabel('Content')).toHaveValue('E2E content')
    await expect(page.getByLabel('Error', { exact: true })).toBeChecked()
    await expect(page.getByLabel('Display custom message on login page')).not.toBeChecked()
  })

  test('saving again without changes reports no changes', async ({ page }) => {
    await page.goto(PATH)
    await save(page)

    await expect(page.getByText('No changes to save')).toBeVisible()
  })

  test('stores script and markup input as clean text', async ({ page }) => {
    await page.goto(PATH)
    await page.getByLabel('Title').fill('<b>Safe</b><script>alert(1)</script>')
    await page.getByLabel('Content').fill('Line one\n<img src=x onerror=alert(1)>Line two')
    await save(page)
    await page.reload()

    await expect(page.getByLabel('Title')).toHaveValue('Safealert(1)')
    await expect(page.getByLabel('Content')).toHaveValue('Line one\nLine two')
  })

  test('shows an error summary linked to the empty title and keeps other values', async ({ page }) => {
    await page.goto(PATH)
    await page.getByLabel('Title').fill('')
    await page.getByLabel('Content').fill('Kept content')
    await save(page)

    await expect(page.getByRole('alert').getByText('There is a problem')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Enter a title' })).toHaveAttribute('href', '#title')
    await expect(page.getByLabel('Content')).toHaveValue('Kept content')
  })

  test('all page content is contained by landmarks and has no axe violations', async ({ page }) => {
    await page.goto(PATH)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .withRules(['region'])
      .analyze()

    expect(results.violations.map(({ id }) => id)).toEqual([])
  })
})
