import { expect, test } from '@playwright/test'
import { DashboardPage } from '../pages/dashboard.page.js'
import { createDashboardDraft } from './draft-test-helpers.js'

test('cancels a saved draft after confirmation', async ({ page }) => {
  const clientName = await createDashboardDraft(page, 'cancel')
  const dashboard = new DashboardPage(page)

  await dashboard.goto()
  await dashboard.fillClientFilter(clientName)
  await dashboard.statusFilter.selectOption('draft')
  await dashboard.submitSearch()
  await expect(dashboard.submissionCount).toHaveText('1 submissions matching criteria')

  const draftCard = dashboard.submissionCards.filter({ hasText: clientName })
  await expect(draftCard).toHaveCount(1)
  await draftCard.getByRole('link', { name: /^Cancel draft / }).click()

  await expect(page).toHaveURL(/\/drafts\/[^/]+\/cancel$/)
  await expect(page.getByRole('heading', { name: 'Cancel submission' })).toBeVisible()
  await expect(page.getByText('All the submission data will be lost.')).toBeVisible()
  await page.getByRole('button', { name: 'Yes, cancel this submission' }).click()
  await expect(page).toHaveURL(/\/results\?status=cancelled$/)

  await dashboard.goto()
  await dashboard.fillClientFilter(clientName)
  await dashboard.statusFilter.selectOption('draft')
  await dashboard.submitSearch()
  await expect(dashboard.submissionCount).toHaveText('0 submissions matching criteria')
  await expect(dashboard.submissionCards).toHaveCount(0)
})
