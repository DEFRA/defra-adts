import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

describe('LIMS submissions source integration', () => {
  let server
  const docClient = { send: jest.fn() }
  const originalEnvironment = {
    NODE_ENV: process.env.NODE_ENV,
    AUTH_MOCK_SUBJECT: process.env.AUTH_MOCK_SUBJECT,
    PORT: process.env.PORT,
    SUBMISSIONS_SERVICE_URL: process.env.SUBMISSIONS_SERVICE_URL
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

  const mockMapping = () =>
    docClient.send.mockResolvedValue({ Item: { PK: 'user-456', limsId: 'PVS001' } })

  test('searches LIMS for Draft submissions instead of reading DynamoDB', async () => {
    mockMapping()
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([
      {
        draftSubmissionId: 'draft-001',
        submissionId: '',
        status: 'Draft',
        clientName: 'Acme Farm',
        clientFarm: 'North Field',
        clinician: 'Dr Alice Morgan',
        submittedDate: '2026-10-20T00:00:00.000Z',
        products: []
      },
      {
        submissionId: 'sub-001',
        status: 'Submitted',
        clientName: 'Acme Farm',
        clientFarm: 'North Field',
        clinician: 'Dr Alice Morgan',
        products: []
      }
    ]), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/submissions?status=draft'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result.results).toEqual([expect.objectContaining({
      id: 'draft-001',
      isDraft: true,
      statuses: ['Draft'],
      client: 'Acme Farm'
    })])
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3100/v1/submissions?pvsId=PVS001'
    )
    expect(docClient.send).toHaveBeenCalledTimes(1)
  })

  test('searches LIMS submissions and maps the response', async () => {
    mockMapping()
    const limsPayload = [{
      draftSubmissionId: '',
      submissionId: 'sub-001',
      status: 'Submitted',
      clientName: 'Acme Farm',
      clientFarm: 'Home Farm',
      clinician: 'Dr Vet',
      submittedDate: '2026-10-20T00:00:00.000Z',
      products: []
    }]
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(limsPayload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }))

    const response = await server.inject({
      method: 'GET',
      url: '/submissions?status=submitted&client=Acme'
    })

    expect(response.statusCode).toBe(200)
    expect(docClient.send).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('http://localhost:3100/v1/submissions?pvsId=PVS001')
    )
    expect(response.result.totalCount).toBe(1)
    expect(response.result.results[0]).toMatchObject({
      id: 'sub-001',
      statuses: ['Submitted'],
      client: 'Acme Farm'
    })
  })

  test('includes cancelled LIMS drafts in the cancelled search', async () => {
    mockMapping()
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([
      {
        draftSubmissionId: 'cancelled-draft',
        submissionId: '',
        status: 'Cancelled',
        clientName: 'Acme Farm'
      },
      {
        draftSubmissionId: '',
        submissionId: 'submitted-record',
        status: 'Cancelled',
        clientName: 'Acme Farm'
      }
    ]), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/submissions?status=cancelled'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result.results).toEqual([
      expect.objectContaining({
        id: 'cancelled-draft',
        isDraft: true,
        statuses: ['Cancelled']
      }),
      expect.objectContaining({
        id: 'submitted-record',
        isDraft: false,
        statuses: ['Cancelled']
      })
    ])
  })
})
