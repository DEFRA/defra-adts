import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

describe('Backend API contracts', () => {
  let server
  const docClient = { send: jest.fn() }
  const originalEnvironment = {
    NODE_ENV: process.env.NODE_ENV,
    AUTH_MOCK_SUBJECT: process.env.AUTH_MOCK_SUBJECT
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'development'
    process.env.AUTH_MOCK_SUBJECT = 'user-456'
    process.env.PORT = '3200'
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    server = await createServer({ docClient })
  })

  afterAll(async () => {
    await server.stop()
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  })

  afterEach(() => {
    jest.restoreAllMocks()
    docClient.send.mockReset()
  })

  test('GET /health returns the agreed contract shape', async () => {
    const response = await server.inject({ method: 'GET', url: '/health' })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual({ status: 'UP' })
    expect(Object.keys(response.result)).toEqual(['status'])
  })

  test('GET /GetSpecies maps DynamoDB records to the API contract shape', async () => {
    docClient.send.mockResolvedValue({
      Items: [
        { code: 'CHICKEN', description: 'Chicken' },
        { code: 'CATTLE', description: 'Cattle' }
      ]
    })

    const response = await server.inject({ method: 'GET', url: '/GetSpecies' })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual([
      { speciesId: 'CHICKEN', name: 'Chicken' },
      { speciesId: 'CATTLE', name: 'Cattle' }
    ])
    expect(response.result.every((item) =>
      Object.keys(item).length === 2 &&
      Object.hasOwn(item, 'speciesId') &&
      Object.hasOwn(item, 'name')
    )).toBe(true)
  })

  test('GET /submissions?status=draft returns the Draft search contract', async () => {
    docClient.send.mockResolvedValue({ Item: { PK: 'user-456', limsId: 'PVS001' } })
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([{
      draftSubmissionId: 'draft-001',
      submissionId: '',
      status: 'Draft',
      clientName: 'Acme Farm',
      clinician: 'Dr Alice Morgan',
      products: []
    }]), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/submissions?status=draft'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result.totalCount).toBe(1)
    expect(response.result.results).toHaveLength(1)
    expect(response.result.results[0]).toMatchObject({
      id: 'draft-001',
      statuses: ['Draft'],
      isDraft: true,
      client: 'Acme Farm',
      clinician: 'Dr Alice Morgan'
    })
  })

  test('GET /submissions for non-Draft status calls LIMS and returns mapped results', async () => {
    const limsPayload = [{
      draftSubmissionId: '',
      submissionId: 'SUB-123',
      status: 'Submitted',
      clientName: 'Test Client',
      clientFarm: 'Test Farm',
      clinician: 'Dr Test',
      submittedDate: '2026-10-20T00:00:00.000Z',
      products: []
    }]
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(limsPayload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }))
    docClient.send.mockResolvedValue({ Item: { PK: 'mock-user', limsId: 'PVS001' } })

    const response = await server.inject({ method: 'GET', url: '/submissions?status=submitted' })

    expect(response.statusCode).toBe(200)
    expect(response.result.totalCount).toBe(1)
    expect(response.result.results[0]).toMatchObject({
      id: 'SUB-123',
      statuses: ['Submitted']
    })
  })
})
