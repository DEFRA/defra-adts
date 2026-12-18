export class DashboardPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page

    this.submissionManagementHeading = page.getByRole('heading', {
      name: 'View completed submissions or edit draft submissions'
    })

    this.clientFilter = page.getByLabel('Client')
    this.clinicianFilter = page.getByLabel('Clinician')
    this.statusFilter = page.getByLabel('Status')
    this.submittedDateFilter = page.getByLabel('Submitted date')

    this.searchButton = page.getByRole('button', { name: 'Search' })
    this.submissionCount = page.getByText(/^\d+ submissions? matching criteria$/)
    this.submissionCards = page.locator('.app-result-card')
  }

  async goto() {
    await this.page.goto('/')
  }

  async fillClientFilter(value) {
    await this.clientFilter.fill(value)
  }

  async submitSearch() {
    await this.searchButton.click()
  }
}