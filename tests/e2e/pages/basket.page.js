import { expect } from '@playwright/test'

export class BasketPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page

    this.heading = page.getByRole('heading', { level: 1, name: '5. Your basket' })
    this.basketRows = page.getByRole('row')
    this.subtotal = page.getByText(/^Subtotal \(/)
    this.vat = page.getByText(/^VAT:/)
    this.total = page.getByText(/^Total:/)
    this.continueButton = page.getByRole('button', { name: 'Continue', exact: true })
    this.addAnotherTestLink = page.getByRole('button', { name: 'Add another test', exact: true })
    this.addAnotherTest = this.addAnotherTestLink
    this.backLink = page.getByRole('link', { name: 'Back', exact: true })
    this.removeButtons = page.locator('.app-basket-remove')
    this.sampleTypeSelectors = page.locator('select[id^="sampleType-"]')
  }

  async goto() {
    await this.page.goto('/submission-05-basket')
  }

  item(productCode) {
    return this.page.locator('tbody').filter({ hasText: productCode })
  }

  removeButton(productCode) {
    return this.page.getByRole('button', { name: `Remove ${productCode} from basket`, exact: true })
  }

  remove(productCode) {
    return this.removeButton(productCode)
  }

  sampleType(index) {
    return this.page.getByLabel('Sample type').nth(index)
  }

  sampleId(itemIndex, animalIndex = 0) {
    return this.page.locator(`#sampleId-${itemIndex}-${animalIndex}`)
  }

  async expectLoaded() {
    await expect(this.heading).toBeVisible()
  }
}
