import { test, expect } from '@playwright/test'

test.describe('Dashboard filter persistence', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('keeps all filter values after searching and returning to the dashboard', async ({ page }) => {
    await page.getByLabel('Client').fill('OLD MCDONALD')
    await page.getByLabel('Clinician').fill('Dr Smith')
    await page.getByLabel('Status').selectOption('draft')
    await page.getByLabel('Submitted date').selectOption('1_week')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page).toHaveURL(/\/results/)

    await page.getByRole('link', { name: /back to home dashboard/i }).click()
    await expect(page).toHaveURL('/')

    await expect(page.getByLabel('Client')).toHaveValue('OLD MCDONALD')
    await expect(page.getByLabel('Clinician')).toHaveValue('Dr Smith')
    await expect(page.getByLabel('Status')).toHaveValue('draft')
    await expect(page.getByLabel('Submitted date')).toHaveValue('1_week')
  })

  test('retains filters after repeated searches, navigation, and reload', async ({ page }) => {
    await page.getByLabel('Client').fill('OLD MCDONALD')
    await page.getByLabel('Status').selectOption('draft')
    await page.getByRole('button', { name: 'Search' }).click()

    await page.getByRole('link', { name: /back to home dashboard/i }).click()
    await expect(page.getByLabel('Client')).toHaveValue('OLD MCDONALD')

    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByRole('link', { name: /back to home dashboard/i }).click()
    await expect(page.getByLabel('Client')).toHaveValue('OLD MCDONALD')
    await expect(page.getByLabel('Status')).toHaveValue('draft')

    await page.reload()
    await expect(page.getByLabel('Client')).toHaveValue('OLD MCDONALD')
    await expect(page.getByLabel('Status')).toHaveValue('draft')
  })

  test('clearing filters restores the default dashboard values', async ({ page }) => {
    await page.getByLabel('Client').fill('OLD MCDONALD')
    await page.getByLabel('Clinician').fill('Dr Smith')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(page).toHaveURL(/client=OLD/)

    await page.getByRole('link', { name: /back to home dashboard/i }).click()
    await page.getByLabel('Client').clear()
    await page.getByLabel('Clinician').clear()
    await page.getByLabel('Status').selectOption('show_all')
    await page.getByLabel('Submitted date').selectOption('18_months')
    await page.getByRole('button', { name: 'Search' }).click()

    await expect(page).toHaveURL(/\/results/)
    await expect(page).not.toHaveURL(/client=OLD/)
    await expect(page).not.toHaveURL(/clinician=Dr\+Smith/)

    await page.getByRole('link', { name: /back to home dashboard/i }).click()
    await expect(page.getByLabel('Client')).toHaveValue('')
    await expect(page.getByLabel('Clinician')).toHaveValue('')
    await expect(page.getByLabel('Status')).toHaveValue('show_all')
    await expect(page.getByLabel('Submitted date')).toHaveValue('18_months')
  })
})
