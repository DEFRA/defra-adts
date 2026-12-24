import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createRequire } from 'node:module'

test.describe.configure({ mode: 'serial' })

const PATH = '/information-message'
const save = (page) => page.getByRole('button', { name: 'Save changes' }).click()
const backendRequire = createRequire(new URL('../../../services/adts-backend/package.json', import.meta.url))
const { DynamoDBClient } = backendRequire('@aws-sdk/client-dynamodb')
const { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand } = backendRequire('@aws-sdk/lib-dynamodb')
const messageKey = { PK: 'REF#INFORMATION_MESSAGE', SK: 'ID#1' }
const messageTable = process.env.REFERENCE_DATA_TABLE || 'adts-reference-data'
const dynamoClient = DynamoDBDocumentClient.from(new DynamoDBClient({
  region: 'eu-west-2',
  endpoint: 'http://localhost:8000',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' }
}))

const getStoredMessage = async () => (await dynamoClient.send(new GetCommand({
  TableName: messageTable,
  Key: messageKey
}))).Item

const restoreStoredMessage = async (message) => {
  await dynamoClient.send(new DeleteCommand({ TableName: messageTable, Key: messageKey }))
  if (message) {
    await dynamoClient.send(new PutCommand({ TableName: messageTable, Item: message }))
  }
}

// The record is shared local data, so the original values are put back after the journey.
let original

test.describe('Information message administration', () => {
  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto(PATH)
    original = {
      title: await page.getByLabel('Title').inputValue(),
      content: await page.getByLabel('Content').inputValue(),
      info: await page.getByLabel('Information', { exact: true }).isChecked(),
      error: await page.getByLabel('Error', { exact: true }).isChecked(),
      display: await page.getByLabel('Display message on home page').isChecked()
    }
    await page.close()
  })

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto(PATH)
    await page.getByLabel('Title').fill(original.title)
    await page.getByLabel('Content').fill(original.content)
    await page.getByLabel(original.error ? 'Error' : 'Information', { exact: true }).check()
    await page.getByLabel('Display message on home page').setChecked(original.display)
    await save(page)
    await page.close()
  })

  test('shows the edit form with the production layout', async ({ page }) => {
    await page.goto(PATH)

    await expect(page.getByRole('heading', { level: 1, name: /information message/ })).toBeVisible()
    await expect(page.getByLabel('Title')).toBeVisible()
    await expect(page.getByLabel('Content')).toBeVisible()
    await expect(page.getByRole('group', { name: 'What type of message is this?' })).toBeVisible()
    await expect(page.getByLabel('Display message on home page')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', PATH)
  })

  test('limits the title input to 150 characters', async ({ page }) => {
    await page.goto(PATH)
    const title = page.getByLabel('Title')

    await expect(title).toHaveAttribute('maxlength', '150')
    await title.fill('x'.repeat(151))
    await expect(title).toHaveValue('x'.repeat(150))
  })

  test('creates the first message from the empty form and reloads it without creating another', async ({ page }) => {
    const storedMessage = await getStoredMessage()

    try {
      await restoreStoredMessage(undefined)
      await page.goto(PATH)

      await expect(page.getByRole('heading', { level: 1, name: 'Add information message' })).toBeVisible()
      await expect(page.getByLabel('Title')).toHaveValue('')
      await expect(page.getByLabel('Content')).toHaveValue('')
      await expect(page.getByLabel('Information', { exact: true })).not.toBeChecked()
      await expect(page.getByLabel('Error', { exact: true })).not.toBeChecked()
      await expect(page.getByLabel('Display message on home page')).toBeChecked()

      await page.getByLabel('Title').fill('E2E created title')
      await page.getByLabel('Content').fill('E2E created content')
      await page.getByLabel('Error', { exact: true }).check()
      await save(page)

      await expect(page.getByText('Information message created')).toBeVisible()
      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Edit information message' })).toBeVisible()
      await expect(page.getByLabel('Title')).toHaveValue('E2E created title')
      await expect(page.getByLabel('Content')).toHaveValue('E2E created content')
      await expect(page.getByLabel('Error', { exact: true })).toBeChecked()
      await expect(page.getByLabel('Display message on home page')).toBeChecked()

      await save(page)
      await expect(page.getByText('No changes to save')).toBeVisible()
      await expect(await getStoredMessage()).toMatchObject({
        ...messageKey,
        title: 'E2E created title',
        description: 'E2E created content',
        type: 'Error',
        isDisabled: false
      })
    } finally {
      await restoreStoredMessage(storedMessage)
    }
  })

  test('saves a changed message and shows it after reload', async ({ page }) => {
    await page.goto(PATH)
    await page.getByLabel('Title').fill('E2E title')
    await page.getByLabel('Content').fill('E2E content')
    await page.getByLabel('Error', { exact: true }).check()
    await page.getByLabel('Display message on home page').uncheck()
    await save(page)

    await expect(page.getByText('Information message saved')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Title')).toHaveValue('E2E title')
    await expect(page.getByLabel('Content')).toHaveValue('E2E content')
    await expect(page.getByLabel('Error', { exact: true })).toBeChecked()
    await expect(page.getByLabel('Display message on home page')).not.toBeChecked()
  })

  test('displays saved content line breaks on the home page', async ({ page }) => {
    await page.goto(PATH)
    await page.getByLabel('Title').fill('E2E multiline message')
    await page.getByLabel('Content').fill('First line\nSecond line')
    await page.getByLabel('Information', { exact: true }).check()
    await page.getByLabel('Display message on home page').check()
    await save(page)
    await expect(page.getByText('Information message saved')).toBeVisible()

    await page.goto('/')
    const content = page.locator('[data-testid="information-message"] .app-message__content')
    await expect(content).toHaveText('First line\nSecond line')
    await expect(content).toHaveCSS('white-space', 'pre-line')
  })

  test('saving again without changes reports no changes', async ({ page }) => {
    await page.goto(PATH)
    await save(page)

    await expect(page.getByText('No changes to save')).toBeVisible()
  })

  test('stores script and markup input as clean text', async ({ page }) => {
    await page.goto(PATH)
    await page.getByLabel('Title').fill('<b>Safe</b><script>alert(1)</script>')
    await page.getByLabel('Content').fill('Line one\n<img src=x onerror=alert(1)>Line two')
    await save(page)
    await page.reload()

    await expect(page.getByLabel('Title')).toHaveValue('Safealert(1)')
    await expect(page.getByLabel('Content')).toHaveValue('Line one\nLine two')
  })

  test('shows an error summary linked to the empty title and keeps other values', async ({ page }) => {
    await page.goto(PATH)
    await page.getByLabel('Title').fill('')
    await page.getByLabel('Content').fill('Kept content')
    await save(page)

    await expect(page.getByRole('alert').getByText('There is a problem')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Enter a title' })).toHaveAttribute('href', '#title')
    await expect(page.getByLabel('Content')).toHaveValue('Kept content')
  })

  test('all page content is contained by landmarks and has no axe violations', async ({ page }) => {
    await page.goto(PATH)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .withRules(['region'])
      .analyze()

    expect(results.violations.map(({ id }) => id)).toEqual([])
  })
})
