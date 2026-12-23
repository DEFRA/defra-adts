import { test, expect } from '@playwright/test'
import { DashboardPage } from '../pages/dashboard.page.js'

test.describe('Dashboard submission management', () => {
  /** @type {DashboardPage} */
  let dashboard

  test.beforeEach(async ({ page }) => {
    dashboard = new DashboardPage(page)
    await dashboard.goto()
  })

  test('shows the submission management heading and search filters', async () => {
    await expect(dashboard.submissionManagementHeading).toBeVisible()
    await expect(dashboard.clientFilter).toBeVisible()
    await expect(dashboard.clinicianFilter).toBeVisible()
    await expect(dashboard.statusFilter).toBeVisible()
    await expect(dashboard.submittedDateFilter).toBeVisible()
  })

  test('filters results by client and clinician', async ({ page }) => {
    await dashboard.fillClientFilter('Hillside Dairy Ltd')
    await page.getByLabel('Clinician').fill('Dr Alice Hartley')
    await dashboard.statusFilter.selectOption('show_all')
    await dashboard.submittedDateFilter.selectOption('18_months')
    await dashboard.submitSearch()

    await expect(page).toHaveURL(/\/results\?/)
    const search = new URL(page.url()).searchParams
    expect(search.get('client')).toBe('Hillside Dairy Ltd')
    expect(search.get('clinician')).toBe('Dr Alice Hartley')
    expect(search.get('status')).toBe('show_all')
    expect(search.get('submitted-date')).toBe('18_months')
    await expect(dashboard.submissionCount).toHaveText('2 submissions matching criteria')
    await expect(dashboard.submissionCards).toHaveCount(2)

    for (const id of ['VI-26-900006', 'VI-26-900007']) {
      await expect(dashboard.submissionCards.filter({ hasText: id })).toHaveCount(1)
    }
  })

  test('shows matching submissions with their statuses, details, and available actions', async ({ page }) => {
    await dashboard.fillClientFilter('Example Farm')
    await dashboard.submitSearch()

    await expect(page).toHaveURL(/\/results\?/)
    // "Example Farm" is a shared test client used by many other specs, which may
    // concurrently create additional draft submissions for it. Assert the known
    // fixed submissions are present rather than an exact total count.
    await expect(dashboard.submissionCount).toHaveText(/^\d+ submissions matching criteria$/)

    for (const { id, status } of [
      { id: 'VI-26-900001', status: 'In progress' },
      { id: 'VI-26-900002', status: 'Submitted' },
      { id: 'VI-26-900003', status: 'Cancelled' },
      { id: 'VI-26-900004', status: 'Submitted' },
      { id: 'VI-26-900005', status: 'All tests complete' },
      { id: 'VI-26-900012', status: 'Submitted' },
      { id: 'VI-26-900013', status: 'Submitted' },
      { id: 'VI-26-900014', status: 'Submitted' },
      { id: 'VI-26-900015', status: 'Submitted' },
      { id: 'VI-26-900023', status: 'In progress' }
    ]) {
      const card = dashboard.submissionCards.filter({
        has: page.getByRole('heading', { name: id, exact: true })
      })

      await expect(card).toHaveCount(1)
      await expect(card.getByText(status, { exact: true })).toBeVisible()
      await expect(card.getByRole('link', { name: `View submission ${id}` }))
        .toHaveAttribute('href', `/submissions/${id}`)
    }

    const overdueCard = dashboard.submissionCards.filter({
      has: page.getByRole('heading', { name: 'VI-26-900004', exact: true })
    })
    await expect(overdueCard.getByText('Samples overdue', { exact: true })).toBeVisible()

    const completedCard = dashboard.submissionCards.filter({
      has: page.getByRole('heading', { name: 'VI-26-900005', exact: true })
    })
    await expect(completedCard.getByRole('link', { name: 'View results' }))
      .toHaveAttribute('href', '/reports/report?submissionId=VI-26-900005')

    const firstCard = dashboard.submissionCards.filter({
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

  test('shows report links only when LIMS results are available', async ({ page }) => {
    await dashboard.statusFilter.selectOption('in_progress')
    await dashboard.submitSearch()
    await expect(page).toHaveURL(/status=in_progress/)
    await expect(dashboard.submissionCards).toHaveCount(2)

    const resultsAvailableCard = dashboard.submissionCards
      .filter({ hasText: 'VI-26-900023' })
    await expect(resultsAvailableCard.getByText('In progress', { exact: true })).toBeVisible()
    await expect(resultsAvailableCard.getByRole('link', { name: 'View results' }))
      .toHaveAttribute('href', '/reports/report?submissionId=VI-26-900023')
    await expect(resultsAvailableCard.getByRole('link', { name: 'View PDF' }))
      .toHaveAttribute('href', '/reports/pdf?draftSubmissionId=VI-26-900023')

    const noResultsCard = dashboard.submissionCards
      .filter({ hasText: 'VI-26-900001' })
    await expect(noResultsCard.getByText('In progress', { exact: true })).toBeVisible()
    await expect(noResultsCard.getByRole('link', { name: 'View results' })).toHaveCount(0)
    await expect(noResultsCard.getByRole('link', { name: 'View PDF' })).toHaveCount(0)
  })
})
