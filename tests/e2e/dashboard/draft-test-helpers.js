import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'

export async function createDashboardDraft(page, flowName) {
  const clientName = `Dashboard ${flowName} ${randomUUID().slice(0, 8)}`

  await page.goto('/')
  await page.getByRole('button', { name: 'Sick animal submission', exact: true }).click()
  await page.getByRole('link', { name: /create a new client/i }).click()
  await page.getByRole('textbox', { name: 'Client name', exact: true }).fill(clientName)
  await page.getByRole('textbox', { name: 'Farm name', exact: true }).fill('Synthetic Farm')
  await page.getByRole('textbox', { name: 'Address line 1', exact: true }).fill('1 Synthetic Road')
  await page.getByRole('textbox', { name: 'Postcode', exact: true }).fill('AB1 2CD')
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(page.getByRole('combobox', { name: 'Client' }))
    .toHaveValue(`${clientName}, Synthetic Farm, 1 Synthetic Road, AB1 2CD`)
  await page.getByRole('radio', { name: 'Yes', exact: true }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/\/submission-02-species$/)

  return clientName
}
