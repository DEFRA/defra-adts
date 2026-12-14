import { expect, test } from '@playwright/test'
import { DashboardPage } from '../pages/dashboard.page.js'
import { createDashboardDraft } from './draft-test-helpers.js'

test('continues a saved draft with its client details restored', async ({ page }) => {
  const clientName = await createDashboardDraft(page, 'continue')
  const dashboard = new DashboardPage(page)

  await dashboard.goto()
  await dashboard.fillClientFilter(clientName)
  await dashboard.statusFilter.selectOption('draft')
  await dashboard.submitSearch()
  await expect(dashboard.submissionCount).toHaveText('1 submissions matching criteria')

  const draftCard = dashboard.submissionCards.filter({ hasText: clientName })
  await expect(draftCard).toHaveCount(1)
  await draftCard.getByRole('link', { name: /^Continue draft / }).click()

  await expect(page).toHaveURL(/\/submission-01-client-details$/)
  await expect(page.getByRole('heading', { name: '1. Client details' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Client' }))
    .toHaveValue(`${clientName}, Synthetic Farm, 1 Synthetic Road, AB1 2CD`)
  await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeChecked()

  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-02-species$/)
})
