import { expect, test } from '@playwright/test'

const exampleFarmLabel = 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789'

const selectExampleFarm = async (page) => {
  await page.goto('/submission-01-client-details')
  await page.getByRole('combobox', { name: 'Client' }).fill('Example Farm')
  await page.getByRole('option', { name: exampleFarmLabel, exact: true }).click()
}

const selectExampleFarmAnimalAddress = async (page) => {
  await selectExampleFarm(page)
  await page.getByRole('radio', { name: 'No', exact: true }).check()
  await page.getByRole('combobox', { name: 'Animal address' }).fill('Example Farm')
  await page.getByRole('option', { name: exampleFarmLabel, exact: true }).click()
}

const expectValidationErrors = async (page) => {
  await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
  await expect(page.locator('.govuk-error-summary')).toBeVisible()
}

test.describe('Client details workflows', () => {
  test('client details with animals at the client address matches its visual baseline', async ({ page }) => {
    await selectExampleFarm(page)
    await page.getByRole('radio', { name: 'Yes', exact: true }).check()

    await expect(page.getByRole('combobox', { name: 'Client' })).toHaveValue(exampleFarmLabel)
    await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeChecked()
    await expect(page.getByRole('option')).toHaveCount(0)

    await expect(page).toHaveScreenshot('client-details-with-same-animal-address.png', { fullPage: true })
  })

  test('client details with animals not at the client address matches its visual baseline', async ({ page }) => {
    await selectExampleFarm(page)
    await page.getByRole('radio', { name: 'No', exact: true }).check()

    await expect(page.getByRole('radio', { name: 'No', exact: true })).toBeChecked()
    await expect(page.getByRole('combobox', { name: 'Animal address' })).toBeVisible()
    await expect(page.getByRole('option')).toHaveCount(0)

    await expect(page).toHaveScreenshot('client-details-with-different-animal-address.png', { fullPage: true })
  })

  test('client details validation errors match their visual baseline', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expectValidationErrors(page)

    await expect(page).toHaveScreenshot('client-details-errors.png', { fullPage: true })
  })

  test('create new client address page matches its visual baseline', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await page.getByRole('link', { name: /create a new client/i }).click()

    await expect(page).toHaveURL(/\/submission-01-client-address\?intent=new$/)
    await expect(page.getByRole('textbox', { name: 'Client name', exact: true })).toBeVisible()

    await expect(page).toHaveScreenshot('create-new-client-address.png', { fullPage: true })
  })

  test('create new client address validation errors match their visual baseline', async ({ page }) => {
    await page.goto('/submission-01-client-address?intent=new')
    await page.getByRole('button', { name: 'Save' }).click()
    await expectValidationErrors(page)

    await expect(page).toHaveScreenshot('create-new-client-address-errors.png', { fullPage: true })
  })

  test('create new animal address page matches its visual baseline', async ({ page }) => {
    await selectExampleFarm(page)
    await page.getByRole('radio', { name: 'No', exact: true }).check()
    await page.getByRole('link', { name: /create a new animal's address/i }).click()

    await expect(page).toHaveURL(/\/submission-01-animal-address/)
    await expect(page.getByRole('heading', { name: 'Create animal address' })).toBeVisible()

    await expect(page).toHaveScreenshot('create-new-animal-address.png', { fullPage: true })
  })

  test('create new animal address validation errors match their visual baseline', async ({ page }) => {
    await page.goto('/submission-01-animal-address?intent=new')
    await page.getByRole('button', { name: 'Save' }).click()
    await expectValidationErrors(page)

    await expect(page).toHaveScreenshot('create-new-animal-address-errors.png', { fullPage: true })
  })

  test('edit client address page matches its visual baseline', async ({ page }) => {
    await page.goto('/submission-01-client-address?intent=new')
    await page.getByRole('textbox', { name: 'Client name', exact: true }).fill('Manual Client')
    await page.getByRole('textbox', { name: 'Farm name', exact: true }).fill('Synthetic Farm')
    await page.getByRole('textbox', { name: 'Address line 1', exact: true }).fill('1 Synthetic Road')
    await page.getByRole('textbox', { name: 'Postcode', exact: true }).fill('AB1 2CD')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await page.getByRole('link', { name: 'Edit', exact: true }).click()

    await expect(page).toHaveURL(/\/submission-01-client-address\?intent=edit$/)
    await expect(page.getByRole('heading', { name: 'Edit client address' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Client name', exact: true })).toHaveValue('Manual Client')

    await expect(page).toHaveScreenshot('edit-client-address.png', { fullPage: true })
  })

  test('edit client address validation errors match their visual baseline', async ({ page }) => {
    await page.goto('/submission-01-client-address?intent=new')
    await page.getByRole('textbox', { name: 'Client name', exact: true }).fill('Manual Client')
    await page.getByRole('textbox', { name: 'Farm name', exact: true }).fill('Synthetic Farm')
    await page.getByRole('textbox', { name: 'Address line 1', exact: true }).fill('1 Synthetic Road')
    await page.getByRole('textbox', { name: 'Postcode', exact: true }).fill('AB1 2CD')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await page.getByRole('link', { name: 'Edit', exact: true }).click()
    await page.getByRole('textbox', { name: 'Client name', exact: true }).fill('')
    await page.getByRole('textbox', { name: 'Farm name', exact: true }).fill('')
    await page.getByRole('textbox', { name: 'Address line 1', exact: true }).fill('')
    await page.getByRole('textbox', { name: 'Postcode', exact: true }).fill('')
    await page.getByRole('button', { name: 'Save' }).click()
    await expectValidationErrors(page)

    await expect(page).toHaveScreenshot('edit-client-address-errors.png', { fullPage: true })
  })

  test('edit animal address page matches its visual baseline', async ({ page }) => {
    await selectExampleFarmAnimalAddress(page)
    await page.locator('[data-animal-address-edit-button]').click()

    await expect(page).toHaveURL(/\/submission-01-animal-address\?intent=edit/)
    await expect(page.getByRole('heading', { name: 'Edit animal address' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Example Farm')

    await expect(page).toHaveScreenshot('edit-animal-address.png', { fullPage: true })
  })

  test('edit animal address validation errors match their visual baseline', async ({ page }) => {
    await selectExampleFarmAnimalAddress(page)
    await page.locator('[data-animal-address-edit-button]').click()
    await page.getByRole('textbox', { name: 'Address line 1', exact: true }).fill('')
    await page.getByRole('textbox', { name: 'Postcode', exact: true }).fill('')
    await page.getByRole('button', { name: 'Save' }).click()
    await expectValidationErrors(page)

    await expect(page).toHaveScreenshot('edit-animal-address-errors.png', { fullPage: true })
  })
})
