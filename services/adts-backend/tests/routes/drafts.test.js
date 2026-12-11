import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'
import {
  DraftConflictError,
  DraftNotFoundError,
  DraftValidationError
} from '../../src/client/drafts.js'

const existingDraft = {
  PK: 'DRAFT#123e4567-e89b-12d3-a456-426614174000',
  draftId: '123e4567-e89b-12d3-a456-426614174000',
  ownerId: 'local-test-owner',
  lastSavedPage: 'clientDetails',
  formData: { clientDetails: { name: 'Acme Farm' } },
  status: 'draft',
  revision: 1,
  createdAt: '2026-11-18T10:00:00.000Z',
  updatedAt: '2026-11-18T10:00:00.000Z',
  GSI1PK: 'USER#local-test-owner',
  GSI1SK: '2026-11-18T10:00:00.000Z#DRAFT#123e4567-e89b-12d3-a456-426614174000'
}

const legacyDraft = {
  PK: 'DRAFT#oidc-demo-draft',
  submissionId: 'oidc-demo-draft',
  ownerId: 'local-test-owner',
  lastSavedPage: 'species',
  formData: { animalDetails: { species: 'Cattle' } },
  status: 'Draft',
  revision: 2,
  createdAt: '2026-11-27T09:45:00.000Z',
  updatedAt: '2026-11-27T10:00:00.000Z'
}

describe('Draft save route', () => {
  let server
  const docClient = { send: jest.fn() }
  const originalOwner = process.env.LOCAL_DRAFT_OWNER_ID
  const originalNodeEnv = process.env.NODE_ENV

  const mockMappingThen = (...responses) => {
    const remaining = [...responses]
    docClient.send.mockImplementation(({ input }) => {
      if (input.TableName === 'adts-ci-lims-mapping') {
        return Promise.resolve({ Item: { PK: 'local-test-owner', limsId: 'PVS001' } })
      }
      const response = remaining.shift()
      return response instanceof Error ? Promise.reject(response) : Promise.resolve(response || {})
    })
  }

  beforeAll(async () => {
    process.env.PORT = '3200'
    process.env.LOCAL_DRAFT_OWNER_ID = 'local-test-owner'
    process.env.NODE_ENV = 'development'
    server = await createServer({ docClient })
  })

  afterEach(() => {
    jest.restoreAllMocks()
    docClient.send.mockReset()
    process.env.LOCAL_DRAFT_OWNER_ID = 'local-test-owner'
    process.env.NODE_ENV = 'development'
  })

  afterAll(async () => {
    await server.stop()
    if (originalOwner === undefined) {
      delete process.env.LOCAL_DRAFT_OWNER_ID
    } else {
      process.env.LOCAL_DRAFT_OWNER_ID = originalOwner
    }
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV
    } else {
      process.env.NODE_ENV = originalNodeEnv
    }
  })

  const post = (payload, headers = {}) =>
    server.inject({ method: 'POST', url: '/drafts', payload, headers })

  const remove = (draftId, headers = {}) =>
    server.inject({ method: 'DELETE', url: `/drafts/${draftId}`, headers })

  test('creates a DynamoDB draft using the local development owner', async () => {
    mockMappingThen({ Attributes: { sequence: 1 } }, {})

    const response = await post({
      lastSavedPage: 'clientDetails',
      formData: { clientDetails: { name: 'Acme Farm' } }
    })

    expect(response.statusCode).toBe(201)
    expect(response.result).toMatchObject({
      displayReference: 1,
      revision: 1,
      lastSavedPage: 'clientDetails'
    })
    expect(response.result.draftId).toMatch(/^[\da-f-]{36}$/i)
    expect(docClient.send.mock.calls[2][0].input.Item).toMatchObject({
      displayReference: 1,
      ownerId: 'local-test-owner',
      lastSavedPage: 'clientDetails',
      formData: { clientDetails: { name: 'Acme Farm' } }
    })
  })

  test('uses the authenticated owner ID for live-mode draft creation', async () => {
    const originalAuthMode = server.app.authMode
    const originalLocalOwner = process.env.LOCAL_DRAFT_OWNER_ID
    const originalNodeEnv = process.env.NODE_ENV
    server.app.authMode = 'live'
    process.env.NODE_ENV = 'production'
    delete process.env.LOCAL_DRAFT_OWNER_ID
    mockMappingThen({ Attributes: { sequence: 1 } }, {})

    try {
      const response = await post({
        lastSavedPage: 'clientDetails',
        formData: { clientDetails: { name: 'Acme Farm' } }
      }, { 'x-local-draft-owner-id': 'issuer|subject-123' })

      expect(response.statusCode).toBe(201)
      expect(docClient.send.mock.calls[2][0].input.Item.ownerId).toBe('issuer|subject-123')
    } finally {
      server.app.authMode = originalAuthMode
      process.env.NODE_ENV = originalNodeEnv
      if (originalLocalOwner === undefined) {
        delete process.env.LOCAL_DRAFT_OWNER_ID
      } else {
        process.env.LOCAL_DRAFT_OWNER_ID = originalLocalOwner
      }
    }
  })

  test('updates an existing draft with its expected revision', async () => {
    mockMappingThen(
      { Item: existingDraft },
      {
        Attributes: {
          ...existingDraft,
          lastSavedPage: 'clinicalHistory',
          formData: { clinicalHistory: { sampleTakenDate: '2026-11-18' } },
          revision: 2,
          updatedAt: '2026-11-18T11:00:00.000Z'
        }
      }
    )

    const response = await post({
      draftId: existingDraft.draftId,
      revision: 1,
      lastSavedPage: 'clinicalHistory',
      formData: { clinicalHistory: { sampleTakenDate: '2026-11-18' } }
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toMatchObject({
      draftId: existingDraft.draftId,
      revision: 2,
      lastSavedPage: 'clinicalHistory'
    })
    expect(docClient.send).toHaveBeenCalledTimes(3)
  })

  test('updates a legacy draft with a non-UUID ID and title-case status', async () => {
    const formData = { animalDetails: { species: 'Cattle', speciesId: 'CATTLE' } }
    mockMappingThen(
      { Item: legacyDraft },
      {
        Attributes: {
          ...legacyDraft,
          lastSavedPage: 'species',
          formData,
          revision: 3,
          updatedAt: '2026-11-27T11:00:00.000Z'
        }
      }
    )

    const response = await post({
      draftId: 'oidc-demo-draft',
      revision: 2,
      lastSavedPage: 'species',
      formData
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toMatchObject({
      draftId: 'oidc-demo-draft',
      revision: 3,
      lastSavedPage: 'species'
    })
    expect(docClient.send.mock.calls[2][0].input.ExpressionAttributeValues[':expectedStatus'])
      .toBe('Draft')
  })

  test('rejects invalid snapshots and client-supplied owner IDs', async () => {
    const invalidPage = await post({
      lastSavedPage: 'arbitrary-page',
      formData: {}
    })
    const suppliedOwner = await post({
      ownerId: 'another-owner',
      lastSavedPage: 'clientDetails',
      formData: {}
    })

    expect(invalidPage.statusCode).toBe(400)
    expect(suppliedOwner.statusCode).toBe(400)
    expect(docClient.send).not.toHaveBeenCalled()
  })

  test('does not use the local owner fallback in production', async () => {
    process.env.NODE_ENV = 'production'
    delete process.env.LOCAL_DRAFT_OWNER_ID

    const response = await post({
      lastSavedPage: 'clientDetails',
      formData: {}
    })

    expect(response.statusCode).toBe(401)
    expect(docClient.send).not.toHaveBeenCalled()
    process.env.LOCAL_DRAFT_OWNER_ID = 'local-test-owner'
  })

  test('returns a gateway error when DynamoDB cannot save the draft', async () => {
    mockMappingThen(new Error('DynamoDB unavailable'))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await post({
      lastSavedPage: 'clientDetails',
      formData: {}
    })

    expect(response.statusCode).toBe(502)
    expect(response.result).toEqual({ error: 'Unable to save draft' })
    expect(console.error).toHaveBeenCalledWith('Error saving draft:', 'DynamoDB unavailable')
  })

  test.each([
    [new DraftValidationError('Invalid draft'), 400],
    [new DraftNotFoundError(), 404],
    [new DraftConflictError(), 409]
  ])('maps draft save errors to HTTP status %s', async (error, expectedStatus) => {
    mockMappingThen(error)

    const response = await post({
      lastSavedPage: 'clientDetails',
      formData: {}
    })

    expect(response.statusCode).toBe(expectedStatus)
    expect(response.result.error).toBe(error.message)
  })

  test('cancels an owned draft after confirmation', async () => {
    mockMappingThen({ Item: existingDraft }, {})

    const response = await remove(existingDraft.draftId)

    expect(response.statusCode).toBe(204)
    expect(docClient.send).toHaveBeenCalledTimes(2)
    expect(docClient.send.mock.calls[1][0].input).toMatchObject({
      Key: { PK: `DRAFT#${existingDraft.draftId}` },
      UpdateExpression: 'SET #status = :cancelled, #updatedAt = :updatedAt',
      ExpressionAttributeValues: {
        ':ownerId': 'local-test-owner',
        ':status': 'draft',
        ':cancelled': 'cancelled'
      }
    })
  })

  test('returns not found when the draft does not exist', async () => {
    mockMappingThen({})

    const response = await remove(existingDraft.draftId)

    expect(response.statusCode).toBe(404)
    expect(response.result).toEqual({ error: 'Draft not found' })
  })

  test('returns conflict when the record is no longer a draft', async () => {
    mockMappingThen({ Item: { ...existingDraft, status: 'submitted' } })

    const response = await remove(existingDraft.draftId)

    expect(response.statusCode).toBe(409)
    expect(response.result).toEqual({
      error: 'Draft has changed or can no longer be updated'
    })
  })

  test('reports an unexpected storage error when cancelling a draft', async () => {
    mockMappingThen({ Item: existingDraft }, new Error('DynamoDB unavailable'))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await remove(existingDraft.draftId)

    expect(response.statusCode).toBe(502)
    expect(response.result).toEqual({ error: 'Unable to cancel draft' })
    expect(console.error).toHaveBeenCalledWith('Error cancelling draft:', 'DynamoDB unavailable')
  })

  test('requires an authenticated owner and reports failures when cancelling drafts', async () => {
    process.env.NODE_ENV = 'production'
    delete process.env.LOCAL_DRAFT_OWNER_ID
    const unauthenticated = await remove(existingDraft.draftId)
    expect(unauthenticated.statusCode).toBe(401)
    expect(docClient.send).not.toHaveBeenCalled()

    process.env.NODE_ENV = 'development'
    process.env.LOCAL_DRAFT_OWNER_ID = 'local-test-owner'
    mockMappingThen({})
    const missing = await remove(existingDraft.draftId)
    expect(missing.statusCode).toBe(404)
  })

  test('denies draft creation when the CI user has no LIMS mapping', async () => {
    docClient.send.mockResolvedValue({})

    const response = await post({
      lastSavedPage: 'clientDetails',
      formData: { clientDetails: { name: 'Acme Farm' } }
    })

    expect(response.statusCode).toBe(403)
    expect(response.result).toEqual({
      error: 'No LIMS practice is associated with this account'
    })
    expect(docClient.send).toHaveBeenCalledTimes(1)
  })
})
