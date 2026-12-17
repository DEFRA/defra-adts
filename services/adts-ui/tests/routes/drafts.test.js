import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const getCookieHeader = (response) => response.headers['set-cookie']?.[0]?.split(';')[0] || ''

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' }
})

const limsDraft = (overrides = {}) => ({
  draftSubmissionId: 'draft-001',
  status: 'Draft',
  submissionType: 'DIAG',
  clientName: 'Acme Farm',
  clientFarm: 'North Field',
  clientAddress: '1 Farm Road',
  clientPostcode: 'AB1 2CD',
  clientCounty: 'Kent',
  clientCPHH: '12/345/6789',
  areAnimalsAtFarmAddress: true,
  products: [],
  ...overrides
})

describe('LIMS draft routes', () => {
  let server
  const environment = {
    PORT: process.env.PORT,
    BACKEND_SERVICE_URL: process.env.BACKEND_SERVICE_URL,
    SESSION_SECRET: process.env.SESSION_SECRET,
    AUTH_MODE: process.env.AUTH_MODE
  }

  beforeAll(async () => {
    process.env.PORT = '3000'
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
    process.env.AUTH_MODE = 'mock'
    server = await createServer()
  })

  afterEach(() => {
    jest.restoreAllMocks()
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

  test('continues a LIMS draft and restores its mapped form state', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/drafts/draft-001')) {
        return jsonResponse(limsDraft({ animalSpeciesId: '7' }))
      }
      if (String(url).endsWith('/GetSpecies')) {
        return jsonResponse([{ speciesId: '7', name: 'Sheep' }])
      }
      return jsonResponse([])
    })

    const continueResponse = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })

    expect(continueResponse.statusCode).toBe(302)
    expect(continueResponse.headers.location).toBe('/submission-02-species')
    expect(continueResponse.request.yar.get('submissionFormState')).toMatchObject({
      draftId: 'draft-001',
      lastSavedPage: 'species',
      formData: {
        submissionType: 'sick',
        clientDetails: {
          name: 'Acme Farm',
          farmName: 'North Field',
          addressLine1: '1 Farm Road',
          animalsAtClientAddress: 'yes'
        },
        animalDetails: { speciesId: '7', species: 'Sheep' }
      }
    })
    expect(fetchMock.mock.calls[0]).toEqual(['http://localhost:3200/drafts/draft-001'])
    expect(fetchMock.mock.calls.some(([, options]) =>
      options?.headers?.['x-local-draft-owner-id']
    )).toBe(false)
  })

  test('continues a LIMS draft with its selected test restored to the basket', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/drafts/draft-001')) {
        return jsonResponse(limsDraft({
          animalSpeciesId: '7',
          products: [{
            productId: 'TC0101',
            productType: 'TEST',
            animalSamples: [{ animalId: 0, animalName: 'EWE-1', sampleId: 'SWAB', poolGroup: null }],
            sampleTypes: [{ packageProductId: '', sampleType: 'SWAB' }]
          }]
        }))
      }
      if (String(url).endsWith('/GetSpecies')) {
        return jsonResponse([{ speciesId: '7', name: 'Sheep' }])
      }
      if (String(url).startsWith('http://localhost:3200/v1/products?')) {
        return jsonResponse([{
          productId: 'TC0101',
          name: 'Primary bacterial culture and presumptive identification',
          productType: 'TEST',
          price: 20.7,
          sampleTypes: [
            { sampleId: 'FAECES', sampleName: 'Faeces', isPooled: false },
            { sampleId: 'SWAB', sampleName: 'Swab', isPooled: false }
          ]
        }])
      }
      return jsonResponse([])
    })

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/submission-05-basket')
    expect(response.request.yar.get('submissionFormState')).toMatchObject({
      draftId: 'draft-001',
      lastSavedPage: 'basket',
      formData: {
        chooseTests: {
          tests: [{
            productId: 'TC0101',
            name: 'Primary bacterial culture and presumptive identification',
            price: 20.7,
            samples: [{ sampleId: 'SWAB' }],
            sampleType: 'SWAB'
          }]
        }
      }
    })
    expect(fetchMock.mock.calls.some(([url]) =>
      String(url) === 'http://localhost:3200/v1/products?filter=TC0101&species=7'
    )).toBe(true)

    const basketResponse = await server.inject({
      method: 'GET',
      url: '/submission-05-basket',
      headers: { cookie: getCookieHeader(response) }
    })

    expect(basketResponse.statusCode).toBe(200)
    expect(basketResponse.payload).toContain('Primary bacterial culture and presumptive identification')
    expect(basketResponse.payload).toContain('£20.70')
    expect(basketResponse.payload).toContain('value="SWAB" selected')
  })

  test.each([
    ['a submitted record', limsDraft({ status: 'Submitted' })],
    ['a record with a different LIMS ID', limsDraft({ draftSubmissionId: 'draft-002' })]
  ])('does not continue %s', async (_description, draft) => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(draft))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })

    expect(response.statusCode).toBe(422)
    expect(response.payload).toContain('saved progress is unavailable')
  })

  test('shows an explicit error when LIMS cannot load a draft', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(
      { error: 'Draft not found' },
      404
    ))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/missing-draft/continue'
    })

    expect(response.statusCode).toBe(404)
    expect(response.payload).toContain('We could not load this draft')
  })

  test('loads the LIMS draft before offering cancellation', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(limsDraft())
    )

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/cancel'
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('<h1 class="govuk-heading-l govuk-!-margin-top-4">Cancel submission</h1>')
    expect(response.payload).toContain('Draft ID: draft-001')
    expect(response.payload).toContain('All the submission data will be lost.')
    expect(response.payload).toContain('Yes, cancel this submission')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('cancels the LIMS draft only after confirmation', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, options) => {
      if (options?.method === 'DELETE') {
        return new Response(null, { status: 204 })
      }
      return jsonResponse(limsDraft())
    })

    const continueResponse = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })
    const response = await server.inject({
      method: 'POST',
      url: '/drafts/draft-001/cancel',
      headers: { cookie: getCookieHeader(continueResponse) }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/results?status=cancelled')
    expect(fetchMock.mock.calls.map(([, options]) => options?.method)).toEqual([undefined, 'DELETE'])
    expect(fetchMock.mock.calls[1][0]).toBe('http://localhost:3200/drafts/draft-001')
    expect(response.request.yar.get('submissionFormState')).toBeNull()
  })

  test('keeps the draft and shows actionable guidance when cancellation fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(
      { error: 'Unable to cancel draft' },
      502
    ))

    const response = await server.inject({
      method: 'POST',
      url: '/drafts/draft-001/cancel'
    })

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('Unable to cancel draft')
    expect(response.payload).toContain('Please try again later or contact ADTS')
  })
})
