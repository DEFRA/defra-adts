import { afterAll, beforeAll, describe, expect, test } from '@jest/globals'
import { DeleteCommand, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { createDocumentClient, referenceDataTable } from '../../src/data/dynamo.js'
import { ConflictError, createMessage, getMessage, updateMessage } from '../../src/data/informationMessage/repository.js'

process.env.DYNAMODB_ENDPOINT ??= 'http://localhost:8000'
process.env.AWS_ACCESS_KEY_ID ??= 'local'
process.env.AWS_SECRET_ACCESS_KEY ??= 'local'

const KEY = { PK: 'REF#INFORMATION_MESSAGE', SK: 'ID#1' }
const values = { title: 'Integration', content: 'Integration text', messageType: 'Error', displayOnLoginPage: false }

describe('information message with local DynamoDB', () => {
  const docClient = createDocumentClient()
  let original

  const rawItem = async () => (await docClient.send(new GetCommand({ TableName: referenceDataTable(), Key: KEY }))).Item

  beforeAll(async () => {
    original = await rawItem()
    await docClient.send(new DeleteCommand({ TableName: referenceDataTable(), Key: KEY }))
  })

  afterAll(async () => {
    await docClient.send(new DeleteCommand({ TableName: referenceDataTable(), Key: KEY }))
    if (original) {
      await docClient.send(new PutCommand({ TableName: referenceDataTable(), Item: original }))
    }
  })

  test('create succeeds once, a second create conflicts and update touches only edited attributes', async () => {
    await createMessage(docClient, values, '2026-01-01T00:00:00.000Z')
    await expect(createMessage(docClient, values, 'later')).rejects.toBeInstanceOf(ConflictError)

    await updateMessage(docClient, { ...values, title: 'First' }, '2026-02-01T00:00:00.000Z')
    await updateMessage(docClient, { ...values, title: 'Second', messageType: 'Information', displayOnLoginPage: true }, '2026-03-01T00:00:00.000Z')

    expect(await rawItem()).toEqual({
      ...KEY,
      type: 'Information',
      title: 'Second',
      description: 'Integration text',
      isDisabled: false,
      index: 1,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-03-01T00:00:00.000Z'
    })
  })

  test('a legacy type and missing isDisabled read back as no type and ticked', async () => {
    await docClient.send(new PutCommand({
      TableName: referenceDataTable(),
      Item: { ...KEY, type: 'INFORMATION_MESSAGE', title: 'Legacy', description: 'Old', index: 1 }
    }))

    expect(await getMessage(docClient)).toMatchObject({ messageType: null, displayOnLoginPage: true })
  })
})
