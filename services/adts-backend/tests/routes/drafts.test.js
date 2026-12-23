import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' }
})

describe('LIMS draft proxy routes', () => {
  let server
  let fetchSpy
  const docClient = { send: jest.fn() }
  const environment = {
    PORT: process.env.PORT,
    NODE_ENV: process.env.NODE_ENV,
    AUTH_MODE: process.env.AUTH_MODE,
    AUTH_MOCK_SUBJECT: process.env.AUTH_MOCK_SUBJECT,
    SUBMISSIONS_SERVICE_URL: process.env.SUBMISSIONS_SERVICE_URL
  }

  const mockMapping = (result = { Item: { PK: 'local-test-subject', limsId: 'PVS001' } }) => {
    docClient.send.mockResolvedValue(result)
  }

  beforeAll(async () => {
    process.env.PORT = '3200'
    process.env.NODE_ENV = 'development'
    process.env.AUTH_MODE = 'mock'
    process.env.AUTH_MOCK_SUBJECT = 'local-test-subject'
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    server = await createServer({ docClient })
  })

  afterEach(() => {
    jest.restoreAllMocks()
    fetchSpy = undefined
    docClient.send.mockReset()
  })

  afterAll(async () => {
    await server.stop()
    for (const [key, value] of Object.entries(environment)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  })

  test('creates a LIMS draft with the trusted PVS ID and returns its ID', async () => {
    mockMapping()
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ draftId: '101' }, 201)
    )

    const response = await server.inject({
      method: 'POST',
      url: '/drafts',
      payload: {
        draftSubmissionId: null,
        pvsId: 'UNTRUSTED',
        clientName: 'Acme Farm'
      }
    })

    expect(response.statusCode).toBe(201)
    expect(response.result).toEqual({ draftId: '101' })
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3100/v1/drafts',
      expect.objectContaining({ method: 'POST' })
    )
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toMatchObject({
      draftSubmissionId: null,
      pvsId: 'PVS001',
      clientName: 'Acme Farm'
    })
    expect(docClient.send.mock.calls[0][0].input).toEqual({
      TableName: 'adts-ci-lims-mapping',
      Key: { PK: 'local-test-subject' }
    })
  })

  test('updates an existing LIMS draft using its draft ID', async () => {
    mockMapping()
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ draftId: '101' })
    )

    const response = await server.inject({
      method: 'POST',
      url: '/drafts',
      payload: { draftSubmissionId: '101', pvsId: 'UNTRUSTED' }
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual({ draftId: '101' })
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3100/v1/drafts/101',
      expect.objectContaining({ method: 'PUT' })
    )
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body).pvsId).toBe('PVS001')
  })

  test('retrieves a LIMS draft scoped by the trusted PVS ID', async () => {
    mockMapping()
    const draft = { draftSubmissionId: '101', status: 'Draft' }
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(draft))

    const response = await server.inject({ method: 'GET', url: '/drafts/101' })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual(draft)
    const requestUrl = new URL(fetchSpy.mock.calls[0][0])
    expect(requestUrl.pathname).toBe('/v1/drafts/101')
    expect(requestUrl.searchParams.get('pvsId')).toBe('PVS001')
  })

  test('cancels a LIMS draft through the cancellation service', async () => {
    mockMapping()
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ hasErrors: false, errorMessages: [] })
    )

    const response = await server.inject({ method: 'DELETE', url: '/drafts/101' })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual({ hasErrors: false, errorMessages: [] })
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3100/v1/cancellation-requests',
      expect.objectContaining({ method: 'POST' })
    )
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toEqual({
      pvsId: 'PVS001',
      draftId: '101',
      clinician: 'Local ADTS user'
    })
  })

  test('preserves no-content responses from the submissions service', async () => {
    mockMapping()
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 })
    )

    const response = await server.inject({ method: 'GET', url: '/drafts/101' })

    expect(response.statusCode).toBe(204)
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3100/v1/drafts/101?pvsId=PVS001',
      {}
    )
  })

  test('denies draft access when the authenticated CI user has no LIMS mapping', async () => {
    mockMapping({})
    fetchSpy = jest.spyOn(globalThis, 'fetch')

    const response = await server.inject({
      method: 'POST',
      url: '/drafts',
      payload: { draftSubmissionId: null }
    })

    expect(response.statusCode).toBe(403)
    expect(response.result).toEqual({
      code: 'LIMS_ID_NOT_CONFIGURED',
      error: 'The organisation is not associated with a LIMS practice'
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test('denies draft cancellation when the authenticated CI user has no LIMS mapping', async () => {
    mockMapping({})
    fetchSpy = jest.spyOn(globalThis, 'fetch')

    const response = await server.inject({ method: 'DELETE', url: '/drafts/101' })

    expect(response.statusCode).toBe(403)
    expect(response.result).toEqual({
      code: 'LIMS_ID_NOT_CONFIGURED',
      error: 'The organisation is not associated with a LIMS practice'
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test('reports a LIMS mapping failure without attempting a draft request', async () => {
    docClient.send.mockRejectedValue(new Error('DynamoDB unavailable'))
    jest.spyOn(console, 'error').mockImplementation(() => {})
    fetchSpy = jest.spyOn(globalThis, 'fetch')

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/101'
    })

    expect(response.statusCode).toBe(502)
    expect(response.result).toEqual({ error: 'Unable to retrieve LIMS ID mapping' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test('returns an explicit error when the submissions service responds with invalid JSON', async () => {
    mockMapping()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('not json', { status: 200 })
    )

    const response = await server.inject({ method: 'GET', url: '/drafts/101' })

    expect(response.statusCode).toBe(502)
    expect(response.result).toEqual({ error: 'Invalid response from submissions service' })
  })

  test('forwards service errors and reports transport failures explicitly', async () => {
    mockMapping()
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ category: 'business_error' }, 422)
    )

    const serviceError = await server.inject({
      method: 'POST',
      url: '/drafts',
      payload: { draftSubmissionId: null }
    })

    expect(serviceError.statusCode).toBe(422)
    expect(serviceError.result).toEqual({ category: 'business_error' })

    fetchSpy.mockRejectedValueOnce(new Error('Connection refused'))
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const unavailable = await server.inject({ method: 'GET', url: '/drafts/101' })

    expect(unavailable.statusCode).toBe(502)
    expect(unavailable.result).toEqual({ error: 'Unable to reach submissions service' })
  })
})
