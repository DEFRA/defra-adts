import { expect } from '@playwright/test'

export class TestsPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page

    this.heading = page.getByRole('heading', { level: 1, name: '4. Choose tests' })
    this.adviceNo = page.getByRole('radio', { name: 'No', exact: true })
    this.adviceYes = page.getByRole('radio', { name: 'Yes', exact: true })
    this.searchInput = page.getByRole('searchbox', {
      name: /Enter any terms related to the tests you need/
    })
    this.searchTerm = this.searchInput
    this.results = page.locator('[data-test-results]')
    this.testResults = this.results
    this.viewBasketLink = page.getByRole('link', { name: 'View basket' })
    this.continueButton = page.getByRole('button', { name: 'Continue', exact: true })
  }

  async goto() {
    await this.page.goto('/submission-04-tests')
  }

  async chooseManualSearch() {
    await this.adviceNo.check()
    await expect(this.searchInput).toBeVisible()
  }

  async search(term) {
    await this.searchInput.fill(term)
    await expect(this.results).toContainText('found')
  }

  addTest(productId) {
    return this.page.getByRole('button', { name: `Add ${productId} to basket`, exact: true })
  }

  addButton(productId) {
    return this.addTest(productId)
  }

  async addTestToBasket(productId) {
    await this.addTest(productId).click()
  }
}
