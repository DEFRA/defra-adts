import { expect, test } from '@playwright/test'

test('Basket page avoids horizontal page overflow on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/submission-01-client-details')

  const clientInput = page.getByLabel('Client')
  await clientInput.fill('Example Farm')
  await page.getByRole('option', {
    name: 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789',
    exact: true
  }).click()
  await page.getByRole('radio', { name: 'Yes', exact: true }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-02-species$/)

  await page.goto('/submission-04-tests?advice=no&searchTerm=respiratory')
  await page.getByRole('button', { name: 'Add PC0384 to basket' }).click()
  await expect(page.getByText('Bov.Resp.Dis. Serol. Package A has been added to your basket.'))
    .toBeVisible()
  await page.getByRole('button', { name: 'View basket' }).click()
  await expect(page.getByRole('heading', { name: '5. Your basket' })).toBeVisible()
  await expect(page.locator('.app-basket-table-wrapper')).toBeVisible()

  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth)
  expect(documentWidth).toBeLessThanOrEqual(viewportWidth)
})
