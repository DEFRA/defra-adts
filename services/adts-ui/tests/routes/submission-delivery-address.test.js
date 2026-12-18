import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const url = '/submission-06-delivery-address'
const addressResponse = {
  singleAddress: {
    address: {
      address1: 'Test Laboratory',
      address2: 'Test Road',
      address3: 'Test County, AA1 1AA',
      labPhone: '01234 567890',
      labEmail: 'lab@example.test',
      labId: 'LAB1',
      rmLicence: ''
    },
    tests: []
  },
  separateAddresses: []
}
const submissionState = {
  draftId: '123e4567-e89b-12d3-a456-426614174000',
  draftRevision: 1,
  formData: {
    clientDetails: { name: 'Acme Farm' },
    animalDetails: { species: 'Cattle' },
    chooseTests: { tests: [{ productId: 'TEST-1', name: 'Test 1' }] }
  }
}
const getCookieHeader = (response) => response.headers['set-cookie']?.[0]?.split(';')[0] || ''

describe('Submission delivery address page', () => {
  let server

  beforeAll(async () => {
    process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    server = await createServer()
    server.route({
      method: 'GET',
      path: '/test-seed-delivery-address',
      handler: (request, h) => {
        request.yar.set('submissionFormState', request.query.nodraft
          ? { formData: {} }
          : submissionState)
        return h.response('Delivery address seeded')
      }
    })
  })

  beforeEach(() => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (requestUrl) => {
      if (requestUrl === 'http://localhost:3200/v1/drafts/123e4567-e89b-12d3-a456-426614174000/delivery-addresses') {
        return new Response(JSON.stringify(addressResponse), { status: 200 })
      }
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response(JSON.stringify({
          draftId: submissionState.draftId,
          displayReference: 12,
          revision: 2
        }), { status: 200 })
      }
      return new Response('{}', { status: 404 })
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await server.stop()
  })

  const seed = async (query = '') => {
    const response = await server.inject({ method: 'GET', url: `/test-seed-delivery-address${query}` })
    return getCookieHeader(response)
  }

  test('AC1/AC2: explains single-lab routing and displays the laboratory address and contacts', async () => {
    const cookie = await seed()
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Your tests will be carried out at one laboratory.')
    expect(response.payload).toContain('Send samples to')
    expect(response.payload).toContain('Test Laboratory')
    expect(response.payload).toContain('Test Road')
    expect(response.payload).toContain('Test County, AA1 1AA')
    expect(response.payload).toContain('Telephone:')
    expect(response.payload).toContain('class="app-delivery-address-card__phone-text">01234 567890</span>')
    expect(response.payload).toContain('href="tel:01234567890"')
    expect(response.payload).toContain('href="mailto:lab@example.test"')
    expect(response.payload).toContain(
      'You can print the address label and dispatch note when you have completed your submission.'
    )
    expect(response.payload).not.toContain('Please note')
    expect(response.payload).toContain('aria-current="step"')
  })

  test('AC3: saves the confirmed laboratory destination and continues to review', async () => {
    const cookie = await seed()
    const page = await server.inject({ method: 'GET', url, headers: { cookie } })
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie: getCookieHeader(page) },
      payload: { action: 'continue' }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/submission-07-review-and-submit')
    expect(globalThis.fetch.mock.calls.some(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )).toBe(true)
    expect(response.request.yar.get('submissionFormState')).toMatchObject({
      lastSavedPage: 'deliveryAddress',
      formData: {
        deliveryAddress: {
          labId: 'LAB1',
          labPhone: '01234 567890',
          labEmail: 'lab@example.test'
        }
      }
    })
  })

  test('does not continue when LIMS does not return a valid single-lab address', async () => {
    globalThis.fetch.mockResolvedValue(new Response(JSON.stringify({
      singleAddress: null,
      separateAddresses: []
    }), { status: 200 }))
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const cookie = await seed()
    const page = await server.inject({ method: 'GET', url, headers: { cookie } })
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie: getCookieHeader(page) },
      payload: { action: 'continue' }
    })

    expect(response.statusCode).toBe(502)
    expect(response.headers.location).toBeUndefined()
    expect(response.payload).toContain('The laboratory delivery address could not be displayed.')
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })

  test('stays on the page and retains the confirmed address when saving fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    globalThis.fetch.mockImplementation(async (requestUrl) => {
      if (requestUrl === 'http://localhost:3200/v1/drafts/123e4567-e89b-12d3-a456-426614174000/delivery-addresses') {
        return new Response(JSON.stringify(addressResponse), { status: 200 })
      }
      return new Response('{}', { status: 502 })
    })
    const cookie = await seed()
    const page = await server.inject({ method: 'GET', url, headers: { cookie } })
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie: getCookieHeader(page) },
      payload: { action: 'continue' }
    })

    expect(response.statusCode).toBe(502)
    expect(response.headers.location).toBeUndefined()
    expect(response.payload).toContain('We could not save your draft')
    expect(response.payload).toContain('01234 567890')
  })

  test('shows an error without calling the backend when there is no saved draft', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const cookie = await seed('?nodraft=1')
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('The laboratory delivery address could not be displayed.')
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('delivery-addresses')
    )
  })

  test('shows an error when the backend lookup fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    globalThis.fetch.mockResolvedValue(new Response('{}', { status: 502 }))
    const cookie = await seed()
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('The laboratory delivery address could not be displayed.')
    expect(response.payload).not.toContain('Continue')
  })

  test.each(['labPhone', 'labEmail', 'labId'])(
    'does not display an address that is missing %s',
    async (field) => {
      jest.spyOn(console, 'error').mockImplementation(() => {})
      const address = { ...addressResponse.singleAddress.address, [field]: ' ' }
      globalThis.fetch.mockResolvedValue(new Response(JSON.stringify({
        singleAddress: { address },
        separateAddresses: []
      }), { status: 200 }))
      const cookie = await seed()
      const response = await server.inject({ method: 'GET', url, headers: { cookie } })

      expect(response.statusCode).toBe(502)
      expect(response.payload).not.toContain('Test Laboratory')
    }
  )

  test('does not continue when the address was not displayed first', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue' }
    })

    expect(response.statusCode).toBe(502)
    expect(response.headers.location).toBeUndefined()
  })
})
