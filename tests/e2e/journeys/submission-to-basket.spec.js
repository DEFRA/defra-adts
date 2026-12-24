import { expect } from '@playwright/test'
import { test } from '../fixtures/submission-flow.js'
import { BasketPage } from '../pages/basket.page.js'

/**
 * @story submission-to-basket
 * @acs client-selection, species-and-animal-details, clinical-history, choose-tests, basket-contents
 */
test.describe('Sick animal submission journey', () => {
  test('takes an existing client from the dashboard through to the basket', async ({ existingClientTestsPage }) => {
    const testsPage = existingClientTestsPage
    const { page } = testsPage
    const totalItems = page.getByText('Total items', { exact: true }).locator('xpath=following-sibling::dd')

    await expect(testsPage.heading).toBeVisible()
    await expect(page.getByText('No tests in basket')).toBeVisible()

    await testsPage.search('PC0203')
    await testsPage.addTestToBasket('PC0203')
    await expect(page.getByText(/has been added to your basket/)).toBeVisible()
    await expect(totalItems).toHaveText('1')

    await testsPage.search('PC0384')
    await testsPage.addTestToBasket('PC0384')
    await expect(totalItems).toHaveText('2')

    await testsPage.continueButton.click()
    await expect(page).toHaveURL(/\/submission-05-basket$/)

    const basket = new BasketPage(page)
    await basket.expectLoaded()

    const singleSampleTest = basket.item('PC0203')
    await expect(singleSampleTest.getByRole('heading', { name: 'Synthetic mastitis test' })).toBeVisible()
    await expect(singleSampleTest).toContainText('Serum')
    await expect(singleSampleTest).toContainText('£12.50')

    const packageTest = basket.item('PC0384')
    await expect(packageTest.getByRole('heading', { name: 'Bov.Resp.Dis. Serol. Package A' })).toBeVisible()
    await expect(packageTest).toContainText('Clotted Blood')
    await expect(packageTest).toContainText('£35.00')

    await expect(basket.subtotal).toHaveText('Subtotal (2 items): £47.50')
    await expect(basket.vat).toHaveText('VAT: £9.50')
    await expect(basket.total).toHaveText('Total: £57.00')
    await expect(basket.removeButton('PC0203')).toBeVisible()
    await expect(basket.removeButton('PC0384')).toBeVisible()
    await expect(basket.addAnotherTestLink).toBeVisible()
    await expect(basket.continueButton).toBeVisible()
  })
})
