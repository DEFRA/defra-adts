import { test, expect } from '@playwright/test'
import { DashboardPage } from '../pages/dashboard.page.js'

test.describe('Dashboard submission management', () => {
  /** @type {DashboardPage} */
  let dashboard

  test.beforeEach(async ({ page }) => {
    dashboard = new DashboardPage(page)
    await dashboard.goto()
  })

  test('section heading "View completed submissions or edit draft submissions" is displayed', async () => {
    await expect(dashboard.submissionManagementHeading).toBeVisible()
  })

  test('filter controls for Client, Clinician, Status, and Submitted date are displayed', async () => {
    await expect(dashboard.clientFilter).toBeVisible()
    await expect(dashboard.clinicianFilter).toBeVisible()
    await expect(dashboard.statusFilter).toBeVisible()
    await expect(dashboard.submittedDateFilter).toBeVisible()
  })

  test('search submits the filter and updates the URL', async ({ page }) => {
    await dashboard.fillClientFilter('OLD MCDONALD')
    await dashboard.submitSearch()
    await expect(page).toHaveURL(/client=OLD\+MCDONALD/)
  })

  test('search results display matching submission cards with details and actions', async ({ page }) => {
    await dashboard.fillClientFilter('Example Farm')
    await dashboard.submitSearch()

    await expect(page).toHaveURL(/\/results\?/)
    await expect(page.getByText('9 submissions matching criteria', { exact: true })).toBeVisible()

    const cards = page.locator('.app-result-card')
    await expect(cards).toHaveCount(9)

    for (const { id, status } of [
      { id: 'VI-26-900001', status: 'In progress' },
      { id: 'VI-26-900002', status: 'Submitted' },
      { id: 'VI-26-900003', status: 'Cancelled' },
      { id: 'VI-26-900004', status: 'Samples overdue' },
      { id: 'VI-26-900005', status: 'All tests complete' }
    ]) {
      const card = cards.filter({
        has: page.getByRole('heading', { name: id, exact: true })
      })

      await expect(card).toHaveCount(1)
      await expect(card.getByText(status, { exact: true })).toBeVisible()
      await expect(card.getByRole('link', { name: `View submission ${id}` }))
        .toHaveAttribute('href', `/submissions/${id}`)
    }

    const completedCard = cards.filter({
      has: page.getByRole('heading', { name: 'VI-26-900005', exact: true })
    })
    await expect(completedCard.getByRole('link', { name: 'View results' }))
      .toHaveAttribute('href', '/test-result?id=VI-26-900005')

    const firstCard = cards.filter({
      has: page.getByRole('heading', { name: 'VI-26-900001', exact: true })
    })
    for (const detail of [
      'Example Farm',
      'North Field',
      'CATTLE',
      'Example Vet',
      '20/Nov/2026',
      'Synthetic mastitis test',
      '3'
    ]) {
      await expect(firstCard.getByText(detail, { exact: true })).toBeVisible()
    }
  })
})
