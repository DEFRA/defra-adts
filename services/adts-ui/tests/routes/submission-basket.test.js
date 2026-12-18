import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const url = '/submission-05-basket'
const getCookieHeader = (response) => response.headers['set-cookie']?.[0]?.split(';')[0] || ''

const basketState = (items) => ({
  draftId: '123e4567-e89b-12d3-a456-426614174000',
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
    productType: 'Culture',
    maximumTurnaround: 7,
    averageTurnaround: 5,
    sampleTypes: [
      { sampleId: 'CAECAL', sampleName: 'Caecal Contents', isPooled: true },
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
        } else if (request.query.type === 'paired') {
          items = [
            {
              productId: 'PC0385',
              testCode: 'PC0385',
              name: 'Bov.Resp.Dis. Serol. Package B',
              price: 76.2,
              productType: 'Package',
              isFOP: false,
              isSOP: false,
              sampleTypes: [{ sampleId: 'SERUM', sampleName: 'Serum', isPairable: true }]
            },
            {
              productId: 'TC0364',
              testCode: 'TC0364',
              name: 'Histophilus somni CFT',
              price: 38.3,
              productType: 'CFT',
              isFOP: false,
              isSOP: false,
              sampleTypes: [{ sampleId: 'SERUM', sampleName: 'Serum', isPairable: true }]
            },
            selectedItems[1]
          ]
          basket = { items }
        } else if (request.query.type === 'non-pooled') {
          items = [{ ...selectedItems[0], sampleType: 'FAECES' }]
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
        const state = basketState(items)
        const formData = { ...state.formData, basket }
        if (request.query.animals) {
          formData.animalDetails = {
            numberOfAnimals: Number(request.query.animals),
            animalIds: ['EAR001', 'EAR002']
          }
        }
        if (request.query.type === 'choose-tests') {
          delete formData.basket
          formData.chooseTests = { advice: 'no', tests: items }
        }
        request.yar.set('submissionFormState', { ...state, formData })
        return h.response('Basket seeded')
      }
    })
  })

  beforeEach(() => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (requestUrl) => {
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response(JSON.stringify({
          draftId: '123e4567-e89b-12d3-a456-426614174000'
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
    expect(response.payload).toContain('href="/auth/account"')
    expect(response.payload).toMatch(/href="\/auth\/account"[^>]*>\s*My Account\s*</)
    expect(response.payload).toContain('action="/auth/sign-out"')
    expect(response.payload).toContain('>Sign out</button>')
    expect(response.payload).toContain('Brachyspira culture')
    expect(response.payload).toContain('TC0331')
    expect(response.payload).toContain('Salmonella test')
    expect(response.payload).toContain('TC0452')
    expect(response.payload).toMatch(
      /View your selected items\.<\/p>\s*<hr class="govuk-section-break govuk-section-break--visible app-client-details-divider">/
    )
    expect(response.payload).toContain('£37.20')
    expect(response.payload).toContain('£10.10')
    expect(response.payload).toContain('£47.30')
    expect(response.payload).toContain('£9.46')
    expect(response.payload).toContain('£56.76')
    expect(response.payload).toMatch(
      /<p class="govuk-body govuk-!-text-align-right">Subtotal \(2 items\): £47\.30<\/p>/
    )
    expect(response.payload).toMatch(
      /<p class="govuk-body govuk-!-text-align-right">VAT: £9\.46<\/p>/
    )
    expect(response.payload).toContain('Add sample ID')
    expect(response.payload).toContain('Pool group')
    expect(response.payload).toContain('Sample 001 for test TC0331')
    expect(response.payload).toContain('Maximum turnaround days: 7')
    expect(response.payload).toContain('Average turnaround days: 5')
    expect(response.payload).toContain('govuk-!-font-weight-bold" for="sampleType-0">Sample type</label>')
    expect(response.payload).not.toContain('id="poolGroup-0-0"')
    expect(response.payload).toMatch(/<select class="govuk-select"\s+id="sampleType-0" name="sampleType0"/)
    expect(response.payload).toContain('<option value="CAECAL">Caecal Contents</option>')
    expect(response.payload).toContain('<option value="FAECES">Faeces</option>')
    expect(response.payload).not.toContain('id="sampleType-1"')
  })

  test('prices each animal separately and totals the number of samples', async () => {
    const cookie = await seed('animals=2')
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Subtotal (4 items)')
    expect(response.payload).toContain('£94.60')
    expect(response.payload).toContain('£18.92')
    expect(response.payload).toContain('£113.52')
    expect(response.payload).toContain('name="sampleId0_0"')
    expect(response.payload).toContain('name="sampleId0_1"')
    expect(response.payload).toContain('EAR001')
    expect(response.payload).toContain('EAR002')
  })

  test('enables pool group input for a selected pooled sample type', async () => {
    const cookie = await seed('type=saved')
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toMatch(/id="poolGroup-0-0"[^>]*value=""\s*>/)
  })

  test('does not show a pool group input for a non-pooled sample type', async () => {
    const cookie = await seed('type=non-pooled')
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(200)
    expect(response.payload).not.toContain('id="poolGroup-0-0"')
  })

  test('shows each paired-serology question alongside its pairable item', async () => {
    const cookie = await seed('type=paired')
    const response = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(response.statusCode).toBe(200)
    expect(response.payload.match(/Will the second sample also be sent with this submission\?/g))
      .toHaveLength(2)
    expect(response.payload.indexOf('Bov.Resp.Dis. Serol. Package B'))
      .toBeLessThan(response.payload.indexOf('name="isSOP0"'))
    expect(response.payload.indexOf('name="isSOP0"'))
      .toBeLessThan(response.payload.indexOf('Histophilus somni CFT'))
    expect(response.payload.indexOf('Histophilus somni CFT'))
      .toBeLessThan(response.payload.indexOf('name="isSOP1"'))
    expect(response.payload).toMatch(/name="isSOP0"[^>]*value="false"[^>]*checked/)
    expect(response.payload).toContain('Salmonella test')
  })

  test.each([
    [
      'searchTerm=smear&advice=no',
      '/submission-04-tests?advice=no&searchTerm=smear'
    ],
    [
      'advice=yes&clinicalCategory=ENTERIC&sampleType=Swab',
      '/submission-04-tests?advice=yes&clinicalCategory=ENTERIC&sampleType=Swab'
    ],
    [
      'advice=yes&clinicalCategory=ENTERIC',
      '/submission-04-tests?advice=yes&clinicalCategory=ENTERIC'
    ]
  ])('keeps the single back link connected to filtered results (%s)', async (filters, expectedUrl) => {
    const cookie = await seed()
    const filteredResults = await server.inject({
      method: 'GET',
      url: `/submission-04-tests/results?${filters}`,
      headers: { cookie }
    })
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie: getCookieHeader(filteredResults) }
    })

    expect(response.statusCode).toBe(200)
    expect(response.request.response.source.context.addMoreTestsUrl).toBe(expectedUrl)
    expect(response.payload).toContain('>Back</a>')
    expect(response.payload.match(/class="govuk-back-link"/g)).toHaveLength(1)
    expect(response.payload).toContain(expectedUrl.replaceAll('&', '&amp;'))
    expect(response.payload).toMatch(/>\s*Add another test\s*<\/a>/)
    expect(response.payload).toContain('govuk-button--secondary')
  })

  test('shows the reference empty-basket message after removing the only test', async () => {
    const cookie = await seed('type=single')
    const removeResponse = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { action: 'remove', productId: 'TC0331' }
    })
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie: getCookieHeader(removeResponse) }
    })

    expect(removeResponse.statusCode).toBe(302)
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('No tests in basket')
    expect(response.payload).toContain('Subtotal (0 items): £0.00')
    expect(response.payload).toContain('VAT: £0.00')
    expect(response.payload).toContain('Total: £0.00')
    expect(response.payload).not.toContain('Your basket is empty')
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
    const savedPayload = JSON.parse(saveRequest[1].body)
    expect(savedPayload).toMatchObject({
      draftSubmissionId: '123e4567-e89b-12d3-a456-426614174000',
      products: [{ productId: 'TC0452' }]
    })
    expect(savedPayload).not.toHaveProperty('formData')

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

  test('shows and saves tests when continuing from a draft saved on Choose tests', async () => {
    const cookie = await seed('type=choose-tests')
    const page = await server.inject({ method: 'GET', url, headers: { cookie } })

    expect(page.statusCode).toBe(200)
    expect(page.payload).toContain('Brachyspira culture')
    expect(page.payload).toContain('£37.20')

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
    const savedDraft = JSON.parse(saveRequest[1].body)
    expect(savedDraft.products[0].productId).toBe('TC0331')
    expect(savedDraft.products[0].sampleTypes).toEqual([
      { packageProductId: '', sampleType: 'FAECES' },
      { packageProductId: '', sampleType: 'CAECAL' }
    ])
    expect(savedDraft).not.toHaveProperty('formData')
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
    const savedProduct = JSON.parse(saveRequest[1].body).products[0]
    expect(savedProduct.sampleTypes[0]).toEqual({
      packageProductId: '',
      sampleType: 'FAECES'
    })
  })

  test('saves sample IDs with the selected tests before continuing', async () => {
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: {
        action: 'continue',
        sampleType0: 'FAECES',
        sampleId0_0: 'LAB-001',
        sampleId0_1: 'LAB-002',
        poolGroupId0_0: 'IGNORED'
      }
    })

    expect(response.statusCode).toBe(302)
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    expect(JSON.parse(saveRequest[1].body).products[0].animalSamples).toEqual([
      { animalId: 0, animalName: '001', sampleId: 'LAB-001', poolGroup: null }
    ])
  })

  test('saves pool group IDs for pooled samples', async () => {
    const cookie = await seed()
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: {
        action: 'continue',
        sampleType0: 'CAECAL',
        poolGroupId0_0: '23'
      }
    })

    expect(response.statusCode).toBe(302)
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    expect(JSON.parse(saveRequest[1].body).products[0].animalSamples).toEqual([
      { animalId: 0, animalName: '001', sampleId: '', poolGroup: 23 }
    ])
  })

  test('saves the paired-serology selection on each eligible test item', async () => {
    const cookie = await seed('type=paired')
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: {
        action: 'continue',
        isSOP0: 'true',
        isSOP1: 'false'
      }
    })

    expect(response.statusCode).toBe(302)
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    const savedItems = JSON.parse(saveRequest[1].body).formData.chooseTests.tests
    expect(savedItems[0]).toMatchObject({ isFOP: true, isSOP: true })
    expect(savedItems[1]).toMatchObject({ isFOP: true, isSOP: false })
    expect(savedItems[2]).not.toHaveProperty('isSOP')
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
    expect(page.payload).toContain('<strong>Sample type</strong> Faeces')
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
    expect(JSON.parse(saveRequest[1].body).products[0].sampleTypes[0].sampleType)
      .toBe('FAECES')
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
    expect(JSON.parse(saveRequest[1].body).products[0].sampleTypes).toEqual([])
  })
})
