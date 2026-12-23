import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const jsonResponse = (body) => new Response(JSON.stringify(body), {
  status: 200,
  headers: { 'Content-Type': 'application/json' }
})

const limsSubmission = {
  submissionId: 'SUB-1',
  status: 'Submitted',
  clientName: 'Acme Farm',
  clientFarm: 'Home Farm',
  clinician: 'Dr Vet',
  submittedDate: '2026-10-20T00:00:00.000Z',
  products: [{ productId: 'P1', name: 'Test A' }]
}

describe('Submissions service proxy routes', () => {
  let server
  const docClient = { send: jest.fn() }

  const mockMappingAndDraftResult = () =>
    docClient.send.mockResolvedValue({ Item: { PK: 'USER-456', limsId: 'PVS001' } })

  beforeAll(async () => {
    process.env.PORT = '3200'
    process.env.NODE_ENV = 'development'
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    server = await createServer({ docClient })
  })

  beforeEach(() => mockMappingAndDraftResult())

  afterAll(async () => {
    await server.stop()
  })

  afterEach(() => {
    jest.restoreAllMocks()
    docClient.send.mockReset()
  })

  test('forwards GET /v1/products to the submissions service', async () => {
    const payload = [{ id: 'result-1' }]
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }))

    const response = await server.inject({ method: 'GET', url: '/v1/products?filter=mastitis&species=CATTLE' })

    expect(globalThis.fetch).toHaveBeenCalledWith('http://localhost:3100/v1/products?filter=mastitis&species=CATTLE')
    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual(payload)
  })

  test('searches LIMS through the v1 submissions route and maps the results', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([
      limsSubmission,
      { ...limsSubmission, submissionId: 'SUB-2', clientName: 'Other Client', status: 'Cancelled' }
    ]))

    const response = await server.inject({
      method: 'GET',
      url: '/submissions?client=Acme&status=submitted&submitted-date=1_year'
    })

    const limsUrl = new URL(globalThis.fetch.mock.calls[0][0])
    expect(limsUrl.origin + limsUrl.pathname).toBe('http://localhost:3100/v1/submissions')
    expect(limsUrl.searchParams.get('pvsId')).toBe('PVS001')
    expect(limsUrl.searchParams.get('submittedDateBegin')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(response.statusCode).toBe(200)
    expect(response.result.totalCount).toBe(1)
    expect(response.result.results[0]).toMatchObject({
      id: 'SUB-1',
      statuses: ['Submitted'],
      client: 'Acme Farm',
      clientFarm: 'Home Farm',
      clinician: 'Dr Vet',
      orderSubmitted: '20/Oct/2026',
      hasTests: true,
      tests: [expect.objectContaining({ name: 'Test A' })]
    })
    expect(docClient.send).toHaveBeenCalledTimes(1)
  })

  test('returns only matching submission references for the requested client and farm', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([
      { submissionId: 'SUB-1', clientName: 'Acme Farm', clientFarm: 'North Field' },
      { submissionId: 'SUB-2', clientName: 'Acme Farm', clientFarm: 'South Field' },
      { submissionId: 'SUB-3', clientName: 'Beta Farm', clientFarm: 'North Field' },
      { submissionId: '', draftSubmissionId: 'DRAFT-1', clientName: 'Acme Farm', clientFarm: 'North Field' },
      { submissionId: 'SUB-1', clientName: 'Acme Farm', clientFarm: 'North Field' }
    ]))

    const response = await server.inject({
      method: 'GET',
      url: '/submission-references?clientId=C-456&clientName=Acme%20Farm&clientFarm=North%20Field'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual(['SUB-1'])
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:3100/v1/submissions?pvsId=PVS001&clientId=C-456'
    )
  })

  test('retrieves delivery addresses for a draft using the trusted LIMS practice ID', async () => {
    const addresses = {
      singleAddress: {
        address: { address1: 'Test Laboratory', labPhone: '01234 567890', labEmail: 'lab@example.test' }
      },
      separateAddresses: []
    }
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(addresses))
    docClient.send.mockResolvedValue({ Item: { PK: 'USER-456', limsId: 'PVS001' } })

    const response = await server.inject({
      method: 'GET',
      url: '/v1/drafts/DRAFT-123/delivery-addresses',
      headers: { 'x-local-draft-owner-id': 'user-456' }
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual(addresses)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:3100/v1/drafts/DRAFT-123/delivery-addresses?pvsId=PVS001',
      {}
    )
  })

  test('does not retrieve delivery addresses without a LIMS practice mapping', async () => {
    jest.spyOn(globalThis, 'fetch')
    docClient.send.mockResolvedValue({})

    const response = await server.inject({
      method: 'GET',
      url: '/v1/drafts/DRAFT-123/delivery-addresses',
      headers: { 'x-local-draft-owner-id': 'user-456' }
    })

    expect(response.statusCode).toBeGreaterThanOrEqual(400)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  test('requires a client filter when retrieving submission references', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch')

    const response = await server.inject({ method: 'GET', url: '/submission-references' })

    expect(response.statusCode).toBe(400)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test('returns a gateway error when submission references cannot be retrieved', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 503 }))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await server.inject({
      method: 'GET',
      url: '/submission-references?clientId=C-456'
    })

    expect(response.statusCode).toBe(502)
    expect(response.result).toEqual({ error: 'Unable to retrieve submission references' })
  })

  test('returns a gateway error when the submissions service search fails', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 503 }))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await server.inject({ method: 'GET', url: '/submissions' })

    expect(response.statusCode).toBe(502)
    expect(response.result).toEqual({ error: 'Unable to retrieve submissions' })
  })

  test('searches LIMS drafts when filtering by Draft status', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([
      {
        draftSubmissionId: 'DRAFT-1',
        submissionId: '',
        status: 'Draft',
        clientName: 'Acme Farm',
        clientFarm: 'Home Farm',
        clinician: 'Dr Vet',
        products: []
      },
      limsSubmission
    ]))

    const response = await server.inject({
      method: 'GET',
      url: '/submissions?status=draft'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result.totalCount).toBe(1)
    expect(response.result.results[0]).toMatchObject({
      id: 'DRAFT-1',
      isDraft: true,
      statuses: ['Draft'],
      client: 'Acme Farm'
    })
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:3100/v1/submissions?pvsId=PVS001'
    )
    expect(docClient.send).toHaveBeenCalledTimes(1)
  })

  test('returns LIMS drafts with other submissions, newest first, when showing all', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([
      limsSubmission,
      {
        draftSubmissionId: 'DRAFT-1',
        submissionId: '',
        status: 'Draft',
        clientName: 'Acme Farm',
        clientFarm: 'Home Farm',
        clinician: 'Dr Vet',
        changedStatusDate: '2026-12-17T14:30:00.000Z',
        products: []
      }
    ]))

    const response = await server.inject({ method: 'GET', url: '/submissions' })

    expect(response.statusCode).toBe(200)
    expect(response.result.results.map(({ id }) => id)).toEqual(['DRAFT-1', 'SUB-1'])
    expect(response.result.totalCount).toBe(2)
    expect(docClient.send).toHaveBeenCalledTimes(1)
  })

  test('returns a gateway error when the submissions service cannot be reached', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Connection refused'))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await server.inject({ method: 'GET', url: '/v1/products?filter=x' })

    expect(response.statusCode).toBe(502)
    expect(response.result).toEqual({ error: 'Unable to reach submissions service' })
    expect(console.error).toHaveBeenCalledWith('Error contacting submissions service:', 'Connection refused')
  })

  test('returns a gateway error when the submissions service returns invalid JSON', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Not JSON', {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await server.inject({ method: 'GET', url: '/v1/products?filter=x' })

    expect(response.statusCode).toBe(502)
    expect(response.result).toEqual({ error: 'Unable to reach submissions service' })
    expect(console.error).toHaveBeenCalledWith(
      'Error contacting submissions service:',
      expect.any(String)
    )
  })
})
