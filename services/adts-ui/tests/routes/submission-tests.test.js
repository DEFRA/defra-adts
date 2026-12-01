import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const url = '/submission-04-tests'
const product = {
  productId: 'TC0033MZN',
  name: 'Microscopic exam and staining of a Smear',
  productType: 'Microscopy',
  sampleTypes: [{ sampleName: 'Swab' }],
  price: 16.2
}

describe('Submission choose tests page', () => {
  let server

  beforeAll(async () => {
    process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    server = await createServer()
  })

  beforeEach(() => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (requestUrl) => {
      if (requestUrl === 'http://localhost:3200/GetClients') {
        return new Response(JSON.stringify([]), { status: 200 })
      }
      if (requestUrl.startsWith('http://localhost:3200/v1/products?')) {
        return new Response(JSON.stringify([product]), { status: 200 })
      }
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response(JSON.stringify({
          draftId: '123e4567-e89b-12d3-a456-426614174000',
          revision: 1
        }), { status: 201 })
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

  const post = (payload, headers = {}) => server.inject({ method: 'POST', url, payload, headers })

  test('renders manual keyword search and the empty basket', async () => {
    const response = await server.inject({ method: 'GET', url })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('4. Choose tests')
    expect(response.payload).toContain('name="advice" type="radio" value="no" checked')
    expect(response.payload).toContain('name="searchTerm"')
    expect(response.payload).toContain('data-test-search-submit>Search</button>')
    expect(response.payload).toContain('No tests in basket')
  })

  test('searches by the entered keyword and displays the result count', async () => {
    const response = await post({ advice: 'no', intent: 'search', searchTerm: 'smear' })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('<form method="post" action="/submission-04-tests">')
    expect(response.payload).toContain('aria-label="Submission progress"')
    expect(response.payload).toContain('name="advice" type="radio" value="no" checked')
    expect(response.payload).toContain('name="searchTerm" value="smear"')
    expect(response.payload).toContain('1 tests found')
    expect(response.payload).toContain(product.name)
    expect(response.payload).toContain('Swab')
    expect(response.payload).toContain('Your basket')
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:3200/v1/products?filter=smear'
    )
  })

  test('serves just the results fragment for live search requests', async () => {
    const response = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=smear&advice=no`
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('data-test-results')
    expect(response.payload).toContain('1 tests found')
    expect(response.payload).toContain(product.name)
    expect(response.payload).not.toContain('4. Choose tests')
  })

  test('does not search manually when advice is selected', async () => {
    const response = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=smear&advice=yes`
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Manual test search is available when you select No')
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/v1/products?')
    )
  })

  test('shows a no-results state when the search is empty', async () => {
    globalThis.fetch.mockImplementation(async (requestUrl) => {
      if (requestUrl === 'http://localhost:3200/GetClients') {
        return new Response('[]', { status: 200 })
      }
      if (requestUrl.startsWith('http://localhost:3200/v1/products?')) {
        return new Response('[]', { status: 200 })
      }
      return new Response('{}', { status: 404 })
    })

    const response = await post({ advice: 'no', intent: 'search', searchTerm: 'unmatched' })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('No tests found')
    expect(response.payload).not.toContain('0 tests found')
  })

  test('adds a matching test to the saved basket', async () => {
    const response = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: product.productId
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('has been added to your basket')
    expect(response.payload).toContain('Your basket')
    expect(response.payload).toContain(product.productId)
    expect(response.request.response.source.context.submissionFormState.formData.chooseTests)
      .toEqual({
        advice: 'no',
        tests: [{ productId: product.productId, name: product.name }]
      })
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    expect(JSON.parse(saveRequest[1].body)).toMatchObject({
      lastSavedPage: 'chooseTests',
      formData: {
        chooseTests: {
          advice: 'no',
          tests: [{ productId: product.productId, name: product.name }]
        }
      }
    })
  })

  test('requires a search term before searching', async () => {
    const response = await post({ advice: 'no', intent: 'search', searchTerm: ' ' })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Enter a test, disease or sample term')
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/v1/products?')
    )
  })

  test('does not search when advice is selected', async () => {
    const response = await post({ advice: 'yes', intent: 'search', searchTerm: 'smear' })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Select No to search for tests manually')
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/v1/products?')
    )
  })
})
