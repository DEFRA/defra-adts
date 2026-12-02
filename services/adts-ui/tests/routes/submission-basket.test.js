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
  {
    productId: 'TC0331',
    testCode: 'TC0331',
    name: 'Brachyspira culture',
    price: 37.2,
    sampleTypes: [
      { sampleId: 'CAECAL', sampleName: 'Caecal Contents' },
      { sampleId: 'FAECES', sampleName: 'Faeces' }
    ]
  },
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
        let items = selectedItems
        let basket = { items }
        if (request.query.empty === 'true') {
          items = []
          basket = { items }
        } else if (request.query.type === 'single') {
          items = [{
            ...selectedItems[0],
            sampleTypes: [{ sampleId: 'FAECES', sampleName: 'Faeces' }]
          }]
          basket = { items }
        } else if (request.query.type === 'saved') {
          items = [{ ...selectedItems[0], sampleType: 'CAECAL' }, selectedItems[1]]
          basket = { items }
        } else if (request.query.type === 'none') {
          items = [{ ...selectedItems[0], sampleTypes: undefined, sampleType: 'STALE' }]
          basket = { items }
        } else if (request.query.type === 'sample-types-not-array') {
          basket = { items: [{ ...selectedItems[0], sampleTypes: 'invalid' }] }
        } else if (request.query.type === 'sample-type-incomplete') {
          basket = { items: [{ ...selectedItems[0], sampleTypes: [{ sampleId: '', sampleName: '' }] }] }
        } else if (request.query.type === 'invalid-item') {
          basket = { items: [null] }
        } else if (request.query.type === 'missing-item-details') {
          basket = { items: [{ ...selectedItems[0], productId: '', name: '' }] }
        } else if (request.query.type === 'invalid-price') {
          basket = { items: [{ ...selectedItems[0], price: '37.20' }] }
        } else if (request.query.type === 'invalid-basket') {
          basket = null
        } else if (request.query.type === 'invalid-items') {
          basket = { items: 'invalid' }
        }
        request.yar.set('submissionFormState', {
          ...basketState(items),
          formData: { ...basketState(items).formData, basket }
        })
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

  const seed = async (type) => {
    const response = await server.inject({
      method: 'GET',
      url: `/test-seed-basket${type ? `?${type}` : ''}`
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
    expect(response.payload).toMatch(/<select class="govuk-select"\s+id="sampleType-0" name="sampleType0"/)
    expect(response.payload).toContain('<option value="CAECAL">Caecal Contents</option>')
    expect(response.payload).toContain('<option value="FAECES">Faeces</option>')
    expect(response.payload).not.toContain('id="sampleType-1"')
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
    const cookie = await seed('empty=true')
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue' }
    })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Add at least one test to your basket before continuing.')
  })

  test('AC2/AC3: blocks progression with an error identifying each test missing a sample type', async () => {
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue' }
    })

    expect(response.statusCode).toBe(400)
    expect(response.headers.location).toBeUndefined()
    expect(response.payload).toContain('class="govuk-error-summary"')
    expect(response.payload).toContain('Product TC0331 is in basket but no sample type is selected')
    expect(response.payload).toContain('href="#sampleType-0"')
    expect(response.payload).toContain('id="sampleType-0-error"')
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  test('saves the chosen sample type before continuing', async () => {
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue', sampleType0: 'FAECES' }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/submission-06-delivery-address')
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    expect(JSON.parse(saveRequest[1].body).formData.basket.items[0].sampleType).toBe('FAECES')
  })

  test('does not reuse a saved sample type when the user clears the selection', async () => {
    const cookie = await seed('type=saved')
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue', sampleType0: '' }
    })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Product TC0331 is in basket but no sample type is selected')
    expect(response.payload).toMatch(/<option value="" selected>Select a sample type<\/option>/)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  test.each([
    'sample-types-not-array',
    'sample-type-incomplete',
    'invalid-item',
    'missing-item-details',
    'invalid-price',
    'invalid-basket',
    'invalid-items'
  ])('rejects invalid basket data: %s', async (type) => {
    const cookie = await seed(`type=${type}`)
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('The selected tests could not be loaded')
  })

  test('does not process actions when the saved basket is invalid', async () => {
    const cookie = await seed('type=invalid-basket')
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue' }
    })

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('The selected tests could not be loaded')
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  test('shows an error when the requested basket item cannot be removed', async () => {
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { removeProductId: 'UNKNOWN' }
    })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Select a test that is in your basket to remove it.')
  })

  test('shows an error when the basket action is not supported', async () => {
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'invalid' }
    })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Choose an action to update your basket.')
  })

  test('does not redirect when saving the basket fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    globalThis.fetch.mockImplementation(async () => new Response('Unavailable', { status: 502 }))
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'remove', productId: 'TC0452' }
    })

    expect(response.statusCode).toBe(502)
    expect(response.headers.location).toBeUndefined()
    expect(response.payload).toContain('We could not save your draft')
  })

  test('AC1: auto-selects a single sample type and omits the selector', async () => {
    const cookie = await seed('type=single')
    const page = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(page.payload).toContain('name="sampleType0" value="FAECES"')
    expect(page.payload).toContain('Sample type</span>Faeces')
    expect(page.payload).not.toContain('<select')

    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue' }
    })
    expect(response.statusCode).toBe(302)
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    expect(JSON.parse(saveRequest[1].body).formData.basket.items[0].sampleType).toBe('FAECES')
  })

  test('AC1: omits sample type when the test has no sample type options', async () => {
    const cookie = await seed('type=none')
    const page = await server.inject({ method: 'GET', url, headers: { cookie } })
    expect(page.payload).not.toContain('Sample type')
    expect(page.payload).not.toContain('<select')

    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'continue' }
    })
    expect(response.statusCode).toBe(302)
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    expect(JSON.parse(saveRequest[1].body).formData.basket.items[0]).not.toHaveProperty('sampleType')
  })
})
