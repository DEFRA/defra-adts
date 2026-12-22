import { expect, test } from '@playwright/test'

const goToClinicalHistory = async (page) => {
  await page.goto('/submission-02-species')
  await page.getByRole('combobox', { name: 'Species' }).fill('Cattle')
  await page.getByRole('option', { name: 'Cattle', exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-02-animal-details$/)
  await page.getByRole('radio', { name: 'Adult', exact: true }).check()
  await page.getByRole('radio', { name: 'Dairy', exact: true }).check()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
}

test.describe('Clinical history workflows', () => {
  test('filled-in clinical history matches its visual baseline', async ({ page }) => {
    await goToClinicalHistory(page)

    const sampleTakenDate = page.getByRole('group', { name: 'Date the sample was taken' })
    await sampleTakenDate.getByRole('textbox', { name: 'Day' }).fill('12')
    await sampleTakenDate.getByRole('textbox', { name: 'Month' }).fill('2')
    await sampleTakenDate.getByRole('textbox', { name: 'Year' }).fill('2026')
    await page.getByRole('radio', { name: 'No', exact: true }).check()

    await page.getByLabel('Total number of animals:').fill('20')
    await page.getByLabel('Number of breeding animals:').fill('12')
    await page.getByLabel('Number in affected group:').fill('4')
    await page.getByLabel('Number affected including dead:').fill('3')
    await page.getByLabel('Number dead:').fill('1')
    await page.getByRole('radio', { name: '4 days - 2 weeks', exact: true }).check()

    const clinicalSigns = page.getByRole('group', {
      name: 'Select clinical signs in order of importance'
    })
    await clinicalSigns.getByRole('checkbox', { name: 'Skin', exact: true }).check()
    await clinicalSigns.getByRole('checkbox', { name: 'Respiratory', exact: true }).check()
    await page.getByLabel('Written clinical history (optional)').fill(
      'Reduced appetite and respiratory signs observed in several animals.'
    )
    await page.getByRole('heading', { level: 1, name: '3. Clinical history' }).click()

    await expect(sampleTakenDate.getByRole('textbox', { name: 'Day' })).toHaveValue('12')
    await expect(clinicalSigns.getByRole('checkbox', { name: 'Skin', exact: true })).toBeChecked()
    await expect(page).toHaveScreenshot('clinical-history-filled-in.png', { fullPage: true })
  })

  test('same case contact details match their visual baseline', async ({ page }) => {
    await goToClinicalHistory(page)

    const sampleTakenDate = page.getByRole('group', { name: 'Date the sample was taken' })
    await sampleTakenDate.getByRole('textbox', { name: 'Day' }).fill('12')
    await sampleTakenDate.getByRole('textbox', { name: 'Month' }).fill('2')
    await sampleTakenDate.getByRole('textbox', { name: 'Year' }).fill('2026')
    await page.getByRole('radio', { name: 'Yes', exact: true }).check()

    const previousSubmission = page.locator('#previous-submission-reference')
    await expect(previousSubmission).toBeVisible()
    await expect(page.getByLabel('Find the previous submission reference (optional)')).toBeVisible()
    await page.getByRole('checkbox', { name: 'By phone', exact: true }).check()

    await expect(page.getByRole('checkbox', { name: 'By phone', exact: true })).toBeChecked()
    await page.getByRole('heading', { level: 1, name: '3. Clinical history' }).click()
    await expect(page).toHaveScreenshot('clinical-history-same-case-yes.png', { fullPage: true })
  })

  test('clinical history validation errors match their visual baseline', async ({ page }) => {
    await goToClinicalHistory(page)
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.getByRole('link', {
      name: 'Enter the date the sample was taken'
    })).toBeVisible()
    await expect(page.getByRole('link', {
      name: 'Select whether you have contacted us about the same case'
    })).toBeVisible()
    await expect(page.getByRole('link', {
      name: 'Select between 1 and 3 clinical signs'
    })).toBeVisible()

    await expect(page).toHaveScreenshot('clinical-history-errors.png', { fullPage: true })
  })
})
