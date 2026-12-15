import { expect } from '@playwright/test'
import { test } from '../fixtures/submission-flow.js'

/**
 * @story submission-clinical-history
 * @acs navigation, validation, conditional-contact, saved-answer-persistence
 */
test.describe('Clinical history page', () => {
  test('shows and preserves errors for an invalid sample date', async ({ clinicalHistoryPage }) => {
    const page = clinicalHistoryPage
    const sampleTakenDate = page.getByRole('group', { name: 'Date the sample was taken' })
    await sampleTakenDate.getByRole('textbox', { name: 'Day' }).fill('31')
    await sampleTakenDate.getByRole('textbox', { name: 'Month' }).fill('2')
    await sampleTakenDate.getByRole('textbox', { name: 'Year' }).fill('2025')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
    await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Enter a real date for when the sample was taken' }))
      .toHaveAttribute('href', '#sampleTakenDate-day')
    await expect(sampleTakenDate.getByRole('textbox', { name: 'Day' })).toHaveValue('31')
    await expect(sampleTakenDate.getByRole('textbox', { name: 'Month' })).toHaveValue('2')
    await expect(sampleTakenDate.getByRole('textbox', { name: 'Year' })).toHaveValue('2025')
  })

  test('uses keyboard-accessible conditional fields and restores saved answers', async ({ clinicalHistoryPage }) => {
    const page = clinicalHistoryPage
    const sameCaseYes = page.getByRole('radio', { name: 'Yes', exact: true })
    const sameCaseNo = page.getByRole('radio', { name: 'No', exact: true })
    const conditionalReference = page.locator('#previous-submission-reference')
    const contactMethod = page.getByRole('checkbox', { name: 'By phone', exact: true })
    const clinicalSign = page
      .getByRole('group', { name: 'Select clinical signs in order of importance' })
      .getByRole('checkbox')
      .first()

    await expect(page.getByRole('heading', { level: 1, name: '3. Clinical history' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back', exact: true }))
      .toHaveAttribute('href', '/submission-02-animal-details')

    const sampleTakenDate = page.getByRole('group', { name: 'Date the sample was taken' })
    await sampleTakenDate.getByRole('textbox', { name: 'Day' }).fill('5')
    await sampleTakenDate.getByRole('textbox', { name: 'Month' }).fill('3')
    await sampleTakenDate.getByRole('textbox', { name: 'Year' }).fill('2025')

    await sameCaseYes.focus()
    await sameCaseYes.press('Space')
    await expect(conditionalReference).toBeVisible()

    await sameCaseNo.focus()
    await sameCaseNo.press('Space')
    await expect(conditionalReference).toBeHidden()

    await sameCaseYes.focus()
    await sameCaseYes.press('Space')
    await expect(conditionalReference).toBeVisible()
    await contactMethod.focus()
    await contactMethod.press('Space')

    await clinicalSign.focus()
    await clinicalSign.press('Space')
    await page.getByLabel('Written clinical history (optional)').fill('Reduced appetite in one animal.')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-04-tests$/)
    await page.getByRole('link', { name: 'Back', exact: true }).click()

    await expect(page).toHaveURL(/\/submission-03-clinical-history$/)
    await expect(sampleTakenDate.getByRole('textbox', { name: 'Day' })).toHaveValue('05')
    await expect(sampleTakenDate.getByRole('textbox', { name: 'Month' })).toHaveValue('03')
    await expect(sampleTakenDate.getByRole('textbox', { name: 'Year' })).toHaveValue('2025')
    await expect(sameCaseYes).toBeChecked()
    await expect(conditionalReference).toBeVisible()
    await expect(contactMethod).toBeChecked()
    await expect(clinicalSign).toBeChecked()
    await expect(page.getByLabel('Written clinical history (optional)'))
      .toHaveValue('Reduced appetite in one animal.')
  })
})
