import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const url = '/submission-05-basket'
const getCookieHeader = (response) => response.headers['set-cookie']?.[0]?.split(';')[0] || ''

const basketState = (items) => ({
  draftId: '123e4567-e89b-12d3-a456-426614174000',
  draftRevision: 1,
  formData: {
    clientDetails: { name: 'Acme Farm' },
    basket: { items }
  }
})

const selectedItems = [
  { productId: 'TC0331', testCode: 'TC0331', name: 'Brachyspira culture', price: 37.2 },
  { productId: 'TC0452', testCode: 'TC0452', name: 'Salmonella test', price: 10.1 }
]

describe('Submission basket page', () => {
  let server

  beforeAll(async () => {
    process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    server = await createServer()
    server.route({
      method: 'GET',
      path: '/test-seed-basket',
      handler: (request, h) => {
        const items = request.query.empty === 'true' ? [] : selectedItems
        request.yar.set('submissionFormState', basketState(items))
        return h.response('Basket seeded')
      }
    })
  })

  beforeEach(() => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (requestUrl) => {
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response(JSON.stringify({
          draftId: '123e4567-e89b-12d3-a456-426614174000',
          revision: 2
        }), { status: 200 })
      }
      return new Response('[]', { status: 200 })
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await server.stop()
  })

  const seed = async (empty = false) => {
    const response = await server.inject({
      method: 'GET',
      url: `/test-seed-basket${empty ? '?empty=true' : ''}`
    })
    return getCookieHeader(response)
  }

  test('AC1/AC3: displays distinct tests, prices, subtotal, VAT and total', async () => {
    const cookie = await seed()
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Brachyspira culture')
    expect(response.payload).toContain('TC0331')
    expect(response.payload).toContain('Salmonella test')
    expect(response.payload).toContain('TC0452')
    expect(response.payload).toContain('£37.20')
    expect(response.payload).toContain('£10.10')
    expect(response.payload).toContain('£47.30')
    expect(response.payload).toContain('£9.46')
    expect(response.payload).toContain('£56.76')
  })

  test('AC2: removes one test, saves the changed basket and recalculates totals', async () => {
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'remove', productId: 'TC0331' }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(url)
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    expect(JSON.parse(saveRequest[1].body)).toMatchObject({
      lastSavedPage: 'basket',
      formData: {
        basket: {
          items: [{ productId: 'TC0452', name: 'Salmonella test', testCode: 'TC0452', price: 10.1 }]
        }
      }
    })

    const refreshed = await server.inject({
      method: 'GET',
      url,
      headers: { cookie: getCookieHeader(response) }
    })
    expect(refreshed.payload).not.toContain('Brachyspira culture')
    expect(refreshed.payload).toContain('Salmonella test')
    expect(refreshed.payload).toContain('Subtotal (1 item)')
    expect(refreshed.payload).toContain('£10.10')
    expect(refreshed.payload).toContain('£2.02')
    expect(refreshed.payload).toContain('£12.12')
  })

  test('requires at least one test before continuing', async () => {
    const cookie = await seed(true)
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue' }
    })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Add at least one test to your basket before continuing.')
  })
})
