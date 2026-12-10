/**
 * E2E tests for DASH-12 — Submission Management Section on Dashboard.
 *
 * @story DASH-12
 * @acs AC1, AC2, AC3, AC4
 * @journey Dashboard
 */

import { test, expect } from '@playwright/test'
import { DashboardPage } from '../pages/dashboard.page.js'

test.describe('DASH-12 — Dashboard submission management', () => {
  /** @type {DashboardPage} */
  let dashboard

  test.beforeEach(async ({ page }) => {
    dashboard = new DashboardPage(page)
    await dashboard.goto()
  })

  test('AC1: section heading "View completed submissions or edit draft submissions" is displayed', async () => {
    await expect(dashboard.submissionManagementHeading).toBeVisible()
  })

  test('AC2: filter controls for Client, Clinician, Status, Submitted date are displayed', async () => {
    await expect(dashboard.clientFilter).toBeVisible()
    await expect(dashboard.clinicianFilter).toBeVisible()
    await expect(dashboard.statusFilter).toBeVisible()
    await expect(dashboard.submittedDateFilter).toBeVisible()
  })

  test('AC3: Search button submits the filter and updates the URL', async ({ page }) => {
    await dashboard.fillClientFilter('OLD MCDONALD')
    await dashboard.submitSearch()
    await expect(page).toHaveURL(/client=OLD\+MCDONALD/)
  })

  test('AC4: submission count is displayed above the list after search', async ({ page }) => {
    await dashboard.fillClientFilter('OLD MCDONALD')
    await dashboard.submitSearch()
    await expect(page.locator('text=/\\d+ submissions? matching criteria/i')).toBeVisible()
  })

  test('in-progress submissions show result links only when LIMS results are available', async ({ page }) => {
    await dashboard.statusFilter.selectOption('in_progress')
    await dashboard.submitSearch()
    await expect(page).toHaveURL(/status=in_progress/)

    const resultsAvailableCard = page.locator('.app-result-card')
      .filter({ hasText: 'VI-26-900023' })
    await expect(resultsAvailableCard.getByText('In progress', { exact: true })).toBeVisible()
    await expect(resultsAvailableCard.getByRole('link', { name: 'View results' }))
      .toHaveAttribute('href', '/reports/report?submissionId=VI-26-900023')
    await expect(resultsAvailableCard.getByRole('link', { name: 'View PDF' }))
      .toHaveAttribute('href', '/reports/pdf?draftSubmissionId=VI-26-900023')

    const noResultsCard = page.locator('.app-result-card')
      .filter({ hasText: 'VI-26-900001' })
    await expect(noResultsCard.getByText('In progress', { exact: true })).toBeVisible()
    await expect(noResultsCard.getByRole('link', { name: 'View results' })).toHaveCount(0)
    await expect(noResultsCard.getByRole('link', { name: 'View PDF' })).toHaveCount(0)
  })
})
