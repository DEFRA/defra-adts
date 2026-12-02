import { expect, test } from '@playwright/test'

const limsUrl = 'http://localhost:8500'

test.describe('Client lookup via LIMS', () => {
  const clientAutocomplete = (page) => page.getByLabel('Client')
  const animalAddressAutocomplete = (page) => page.getByLabel('Animal address')

  test('renders LIMS clients as options and queries LIMS server-side', async ({ page }) => {
    const response = await page.goto('/submission-01-client-details')
    const html = await response.text()

    await expect(clientAutocomplete(page)).toBeVisible()
    expect(html).toContain(
      '<option value="client-001">Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789</option>'
    )
    expect(html).toContain('<option value="42">Second Example Farm</option>')

    const limsRequests = await (await page.request.get(`${limsUrl}/__requests`)).json()
    expect(limsRequests).toContainEqual({ pvsId: 'PVS001', filter: '' })
  })

  test('finds an existing client by address or CPH', async ({ page }) => {
    const exampleFarm = 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789'

    for (const searchTerm of ['1 Test Lane', '12/345/6789']) {
      await page.goto('/submission-01-client-details')
      await clientAutocomplete(page).fill(searchTerm)

      const matchingClient = page.getByRole('option', { name: exampleFarm, exact: true })
      await expect(matchingClient).toBeVisible()
      await matchingClient.click()
      await expect(clientAutocomplete(page)).toHaveValue(exampleFarm)
    }
  })

  test('shows an empty state and manual-entry option when no client matches', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await clientAutocomplete(page).fill('No matching client 999')

    await expect(page.getByRole('option', { name: 'No results found' })).toBeVisible()
    await expect(page.getByRole('option', { name: 'No results found' })).toBeDisabled()
    await expect(page.getByRole('link', { name: /create a new client/i })).toBeVisible()
  })

  test('creates a manual client, returns to client details, and continues to species', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await page.getByRole('link', { name: /create a new client/i }).click()
    await expect(page).toHaveURL(/\/submission-01-client-address\?intent=new$/)

    await page.getByRole('textbox', { name: 'Client name', exact: true }).fill('Manual E2E Client')
    await page.getByRole('textbox', { name: 'Farm name', exact: true }).fill('Synthetic Farm')
    await page.getByRole('textbox', { name: 'Address line 1', exact: true }).fill('1 Synthetic Road')
    await page.getByRole('textbox', { name: 'Postcode', exact: true }).fill('AB1 2CD')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await expect(page.getByRole('combobox', { name: 'Client' }))
      .toHaveValue('Manual E2E Client, Synthetic Farm, 1 Synthetic Road, AB1 2CD')
    await expect(page.getByRole('link', { name: 'Edit', exact: true }))
      .toHaveAttribute('href', '/submission-01-client-address?intent=edit')

    await page.getByRole('radio', { name: 'Yes', exact: true }).check()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-species$/)
  })

  test('requires a client selection after returning from species', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await clientAutocomplete(page).fill('Example Farm')
    await page.getByRole('option', {
      name: 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789',
      exact: true
    }).click()
    await page.getByRole('radio', { name: 'Yes', exact: true }).check()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-species$/)

    await page.getByRole('link', { name: 'Back', exact: true }).click()
    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await clientAutocomplete(page).fill('')
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await expect(page.getByText('Select a client from the list, or enter client details manually.'))
      .toBeVisible()
  })

  test('requires an animal address when animals are not at the client address', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await page.getByRole('combobox', { name: 'Client' }).fill('Example Farm')
    await page.getByRole('option', {
      name: 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789',
      exact: true
    }).click()
    await page.getByRole('radio', { name: 'No', exact: true }).check()
    await page.getByRole('button', { name: 'Continue' }).click()

    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await expect(page.getByRole('link', { name: 'Enter or select an animal address' }))
      .toBeVisible()
  })

  test('does not expose the LIMS identifier to the browser', async ({ page }) => {
    const browserUrls = []
    page.on('request', (request) => browserUrls.push(request.url()))

    await page.goto('/submission-01-client-details')
    const html = await page.content()

    expect(html).not.toContain('E2E-PVS-001')
    expect(browserUrls.filter((url) => url.includes('E2E-PVS-001') || url.includes('getClients'))).toEqual([])
  })

  test('does not render selected client or animal address summaries', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await clientAutocomplete(page).fill('Example Farm')
    await page.getByRole('option', {
      name: 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789',
      exact: true
    }).click()
    await page.getByRole('radio', { name: 'No', exact: true }).check()
    await animalAddressAutocomplete(page).fill('Second Example Farm')
    await page.getByRole('option', { name: 'Second Example Farm', exact: true }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/submission-02-species$/)

    await page.goto('/submission-01-client-details')

    await expect(page.getByText('Selected client', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Selected animal address', { exact: true })).toHaveCount(0)
    await expect(page.locator('.govuk-inset-text')).toHaveCount(0)
    await expect(page.locator('[data-client-edit-button]')).toBeVisible()
    await expect(page.locator('[data-animal-address-edit-button]')).toBeVisible()
  })

  test('keeps the edit button visible for a manually entered animal address', async ({ page }) => {
    await page.goto('/submission-01-client-details')
    await clientAutocomplete(page).fill('Example Farm')
    await page.getByRole('option', {
      name: 'Example Farm, North Field, 1 Test Lane, Teston, Dorset, ZZ1 1ZZ, 12/345/6789',
      exact: true
    }).click()
    await page.getByRole('radio', { name: 'No', exact: true }).check()
    await page.getByRole('link', { name: "create a new animal's address" }).click()
    await expect(page).toHaveURL(/\/submission-01-animal-address/)

    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Manual animal address')
    await page.getByRole('textbox', { name: 'Address line 1', exact: true }).fill('1 Animal Lane')
    await page.getByRole('textbox', { name: 'Postcode', exact: true }).fill('AB1 2CD')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page).toHaveURL(/\/submission-01-client-details$/)
    await expect(page.locator('[data-animal-address-edit-button]')).toBeVisible()
    await page.locator('[data-animal-address-edit-button]').click()
    await expect(page).toHaveURL(/\/submission-01-animal-address\?intent=edit$/)
    await expect(page.getByRole('heading', { name: 'Edit animal address' })).toBeVisible()
  })
})
 