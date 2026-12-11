import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'
import {
  loadAdvisorProducts,
  renderAdvisorResults,
  renderPage,
  renderSearchResults
} from '../../src/routes/submissionTestsHelpers.js'

const url = '/submission-04-tests'
const speciesDetails = {
  speciesId: '1',
  isAvian: false,
  isMammal: true,
  isRuminant: true,
  clinicalSigns: [{ value: 'ENTERIC', label: 'Enteric' }]
}
const product = {
  productId: 'TC0033MZN',
  name: 'Microscopic exam and staining of a Smear',
  productType: 'Microscopy',
  maximumTurnaround: 7,
  averageTurnaround: 5,
  sampleTypes: [{ sampleId: 'SWAB', sampleName: 'Swab' }],
  price: 16.2
}
const otherProduct = {
  productId: 'PC0203',
  name: 'Synthetic mastitis test',
  sampleTypes: [{ sampleName: 'Milk' }]
}
const packageProduct = {
  productId: 'PC0384',
  name: 'Bovine respiratory disease serology package A',
  constituentTests: [
    { productId: 'TC0367', price: 7.5 },
    { productId: 'TC0379', price: '11.30' },
    { productId: 'TC0376', price: 11.6 },
    { productId: 'TC0390-2', price: 4.6 }
  ]
}
const pricedPackageProduct = {
  productId: 'PC0385',
  name: 'Bovine respiratory disease serology package B',
  price: 76.2
}
const pricedTestProduct = {
  productId: 'TC0101',
  name: 'Primary bacterial culture and presumptive identification',
  price: 20.7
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
      if (requestUrl === 'http://localhost:3200/GetSpecies') {
        return new Response(JSON.stringify([{ speciesId: '1', name: 'Cattle' }]), { status: 200 })
      }
      if (requestUrl === 'http://localhost:3200/GetAnimalDetails?speciesId=1') {
        return new Response(JSON.stringify(speciesDetails), { status: 200 })
      }
      if (requestUrl.startsWith('http://localhost:3200/v1/products?')) {
        const filter = new URL(requestUrl).searchParams.get('filter')
        const results = filter === 'other'
          ? [otherProduct]
          : filter === 'package'
            ? [packageProduct]
            : filter === 'PC0385'
              ? [pricedPackageProduct]
              : filter === 'TC0101'
                ? [pricedTestProduct]
                : [product]
        return new Response(JSON.stringify(results), { status: 200 })
      }
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response(JSON.stringify({
          draftId: '123e4567-e89b-12d3-a456-426614174000',
          displayReference: 1,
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
  const getCookieHeader = (response) => response.headers['set-cookie']?.[0]?.split(';')[0] || ''
  const selectSpecies = (species = 'Cattle') => server.inject({
    method: 'POST',
    url: '/submission-02-species',
    payload: { species }
  })
  const setSpeciesFixture = ({ name, speciesId, details }) => {
    const fetchImplementation = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl === 'http://localhost:3200/GetSpecies') {
        return new Response(JSON.stringify([{ speciesId, name }]), { status: 200 })
      }
      if (requestUrl === `http://localhost:3200/GetAnimalDetails?speciesId=${speciesId}`) {
        return new Response(JSON.stringify(details), { status: 200 })
      }
      return fetchImplementation(requestUrl, options)
    })
  }
  const setAnimalCount = async (count) => {
    const speciesResponse = await selectSpecies()
    return server.inject({
      method: 'POST',
      url: '/submission-02-animal-details',
      payload: { numberOfAnimals: String(count) },
      headers: { cookie: getCookieHeader(speciesResponse) }
    })
  }

  test('renders manual keyword search and the empty basket', async () => {
    const response = await server.inject({ method: 'GET', url })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('href="/auth/account"')
    expect(response.payload).toContain('action="/auth/sign-out"')
    expect(response.payload).toMatch(/href="\/auth\/account"[^>]*>\s*My Account\s*</)
    expect(response.payload).toContain('>Sign out</button>')
    expect(response.payload).toContain('4. Choose tests')
    expect(response.payload).toContain('name="advice" type="radio" value="no" checked')
    expect(response.payload).toContain('name="searchTerm"')
    expect(response.payload).toMatch(
      /<noscript>\s*<button class="govuk-button govuk-button--secondary" type="submit">Search<\/button>\s*<\/noscript>/
    )
    expect(response.payload).toContain('id="test-results" data-test-results aria-live="polite" aria-atomic="true" tabindex="-1"')
    expect(response.payload).toMatch(
      /<noscript>\s*<button class="govuk-button govuk-button--secondary" type="submit">Update advice choice<\/button>\s*<\/noscript>/
    )
    expect(response.payload).toContain('No tests in basket')
    expect(response.payload).toMatch(/Total items<\/dt>\s*<dd[^>]*>0<\/dd>/)
    expect(response.payload).toContain('£0.00')
    expect(response.request.response.source.context.basketSummary)
      .toEqual({ totalItems: 0, totalCost: '0.00' })
    expect(response.payload).toContain('<button class="govuk-button" type="submit">Continue</button>')
  })

  test('renders filtered advisor results inside the full page layout', async () => {
    const speciesResponse = await selectSpecies()
    const response = await server.inject({
      method: 'GET',
      url: `${url}?advice=yes&clinicalCategory=ENTERIC`,
      headers: { cookie: getCookieHeader(speciesResponse) }
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('/assets/css/application.css')
    expect(response.payload).toContain('/assets/js/all.js')
    expect(response.payload).toContain(product.name)
    expect(response.payload).toContain('value="ENTERIC" selected')
  })

  test('renders filtered manual results inside the full page layout', async () => {
    const response = await server.inject({
      method: 'GET',
      url: `${url}?advice=no&searchTerm=smear`
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('/assets/css/application.css')
    expect(response.payload).toContain('/assets/js/all.js')
    expect(response.payload).toContain(product.name)
    expect(response.payload).toContain('value="smear"')
  })

  test('blocks continuing with an empty basket and displays an error summary', async () => {
    const response = await post({ advice: 'no', intent: 'continue' })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('class="govuk-error-summary"')
    expect(response.payload).toMatch(
      /<a href="#test-results">Please add at least one test to the basket<\/a>/
    )
    expect(response.payload.indexOf('Please add at least one test to the basket'))
      .toBeLessThan(response.payload.indexOf('Do you need advice choosing tests?'))
  })

  test('keeps the last search results when continuing with an empty basket', async () => {
    const searchResponse = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=smear&advice=no`
    })
    const response = await post(
      { advice: 'no', intent: 'continue' },
      { cookie: getCookieHeader(searchResponse) }
    )

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Please add at least one test to the basket')
    expect(response.payload).toContain('name="searchTerm" value="smear"')
    expect(response.payload).toContain('1 test found')
    expect(response.payload).toContain(product.name)
    expect(response.payload).toContain('Single price £16.20')
    expect(response.payload).toContain(`Add ${product.productId} to basket`)
    expect(response.payload).toContain(
      `<button class="govuk-button govuk-button--secondary" type="submit">Add ${product.productId} to basket</button>`
    )
    expect(response.payload).toMatch(
      /<a href="#test-results">Please add at least one test to the basket<\/a>/
    )
  })

  test('keeps manually searched results after continuing with an empty basket without JavaScript', async () => {
    const searchResponse = await post({
      advice: 'no',
      intent: 'search',
      searchTerm: 'smear'
    })
    const response = await post(
      { advice: 'no', intent: 'continue' },
      { cookie: getCookieHeader(searchResponse) }
    )

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('name="searchTerm" value="smear"')
    expect(response.payload).toContain('1 test found')
    expect(response.payload).toContain(product.name)
  })

  test('does not restore search results after the search is cleared', async () => {
    const searchResponse = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=smear&advice=no`
    })
    const clearSearchResponse = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=&advice=no`,
      headers: { cookie: getCookieHeader(searchResponse) }
    })
    const response = await post(
      { advice: 'no', intent: 'continue' },
      { cookie: getCookieHeader(clearSearchResponse) }
    )

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Please add at least one test to the basket')
    expect(response.payload).not.toContain(product.name)
  })

  test('does not carry search results into a new submission', async () => {
    const searchResponse = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=smear&advice=no`
    })
    const startResponse = await server.inject({
      method: 'GET',
      url: '/submission-01-client-details/start?type=sick',
      headers: { cookie: getCookieHeader(searchResponse) }
    })
    const response = await post(
      { advice: 'no', intent: 'continue' },
      { cookie: getCookieHeader(startResponse) }
    )

    expect(startResponse.statusCode).toBe(302)
    expect(response.statusCode).toBe(400)
    expect(response.payload).not.toContain(product.name)
    expect(response.payload).not.toContain('1 test found')
  })

  test('continues to the basket step when at least one test has been added', async () => {
    const addResponse = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: product.productId
    })

    const response = await post(
      { advice: 'no', intent: 'continue' },
      { cookie: getCookieHeader(addResponse) }
    )

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/submission-05-basket')

    const basketResponse = await server.inject({
      method: 'GET',
      url: '/submission-05-basket',
      headers: { cookie: getCookieHeader(response) }
    })
    expect(basketResponse.statusCode).toBe(200)
    expect(basketResponse.payload).toContain(product.name)
    expect(basketResponse.payload).toContain('£16.20')
    expect(basketResponse.payload).toContain('Swab')
  })

  test('searches by the entered keyword and displays the result count', async () => {
    const response = await post({ advice: 'no', intent: 'search', searchTerm: 'smear' })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('<form method="post" action="/submission-04-tests">')
    expect(response.payload).toContain('aria-label="Submission progress"')
    expect(response.payload).toContain('name="advice" type="radio" value="no" checked')
    expect(response.payload).toContain('name="searchTerm" value="smear"')
    expect(response.payload).toContain('1 test found')
    expect(response.payload).toContain(product.name)
    expect(response.payload).toContain('Maximum turnaround days: 7')
    expect(response.payload).toContain('Average turnaround days: 5')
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
    expect(response.payload).toContain('1 test found')
    expect(response.payload).toContain(product.name)
    expect(response.payload).not.toContain('4. Choose tests')
  })

  test('does not search manually when advice is selected', async () => {
    const response = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=smear&advice=yes`
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Advisor recommendations are not available')
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/v1/products?')
    )
  })

  test('shows advice for the previously selected species and searches LIMS by category', async () => {
    const speciesResponse = await selectSpecies()
    const adviceResponse = await post(
      { advice: 'yes', intent: 'selectAdvice' },
      { cookie: getCookieHeader(speciesResponse) }
    )

    expect(adviceResponse.statusCode).toBe(200)
    expect(adviceResponse.payload).toMatch(
      /<noscript>\s*<button class="govuk-button govuk-button--secondary" type="submit">Get recommendations<\/button>\s*<\/noscript>/
    )
    expect(adviceResponse.payload).toContain(
      'Please note that test advice is for farmed livestock (cattle, small ruminants, pigs) and farmed birds only.'
    )
    expect(adviceResponse.payload).toContain('<option value="ENTERIC">Enteric</option>')

    const response = await post(
      { advice: 'yes', intent: 'advisorSearch', clinicalCategory: 'ENTERIC' },
      { cookie: getCookieHeader(adviceResponse) }
    )

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('1 recommended test found')
    expect(response.payload).toContain(product.name)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:3200/v1/products?filter=Enteric&species=1'
    )
  })

  test('filters advisor results by sample type and adds the recommendation to the basket', async () => {
    const speciesResponse = await selectSpecies()
    const adviceResponse = await post(
      { advice: 'yes', intent: 'selectAdvice' },
      { cookie: getCookieHeader(speciesResponse) }
    )
    const response = await post({
      advice: 'yes',
      intent: 'advisorSearch',
      clinicalCategory: 'ENTERIC',
      sampleType: 'Blood'
    }, { cookie: getCookieHeader(adviceResponse) })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('No recommended tests found')
    expect(response.payload).not.toContain(product.name)

    const addResponse = await post({
      advice: 'yes',
      intent: 'addToBasket',
      clinicalCategory: 'ENTERIC',
      sampleType: 'Swab',
      productId: product.productId
    }, { cookie: getCookieHeader(adviceResponse) })

    expect(addResponse.statusCode).toBe(200)
    expect(addResponse.payload).toContain('has been added to your basket')
    expect(addResponse.payload).toContain('Maximum turnaround days: 7')
    expect(addResponse.payload).toContain('Average turnaround days: 5')
    expect(addResponse.request.response.source.context.submissionFormState.formData.chooseTests)
      .toEqual({
        advice: 'yes',
        tests: [{
          productId: product.productId,
          name: product.name,
          price: product.price,
          productType: product.productType,
          maximumTurnaround: product.maximumTurnaround,
          averageTurnaround: product.averageTurnaround,
          sampleTypes: product.sampleTypes,
          quantity: 1
        }]
      })
  })

  test('keeps advisor recommendations after continuing with an empty basket', async () => {
    const speciesResponse = await selectSpecies()
    const adviceResponse = await post(
      { advice: 'yes', intent: 'selectAdvice' },
      { cookie: getCookieHeader(speciesResponse) }
    )
    const advisorResponse = await post({
      advice: 'yes',
      intent: 'advisorSearch',
      clinicalCategory: 'ENTERIC',
      sampleType: 'Swab'
    }, { cookie: getCookieHeader(adviceResponse) })
    expect(advisorResponse.statusCode).toBe(200)
    expect(advisorResponse.payload).toContain(product.name)

    const response = await post({
      advice: 'yes',
      intent: 'continue',
      clinicalCategory: 'ENTERIC',
      sampleType: 'Swab'
    }, { cookie: getCookieHeader(adviceResponse) })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('1 recommended test found')
    expect(response.payload).toContain(product.name)
    expect(response.payload).toContain('value="ENTERIC" selected')
    expect(response.payload).toContain('value="Swab" selected')
    expect(response.payload).toMatch(
      /<a href="#test-results">Please add at least one test to the basket<\/a>/
    )
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:3200/v1/products?filter=Enteric&species=1'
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
        tests: [{
          productId: product.productId,
          name: product.name,
          price: product.price,
          productType: product.productType,
          maximumTurnaround: product.maximumTurnaround,
          averageTurnaround: product.averageTurnaround,
          sampleTypes: product.sampleTypes,
          quantity: 1
        }]
      })
    expect(response.request.response.source.context.basketSummary)
      .toEqual({ totalItems: 1, totalCost: '16.20' })
    expect(response.payload).toContain('£16.20')
    const saveRequest = globalThis.fetch.mock.calls.find(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )
    expect(JSON.parse(saveRequest[1].body)).toMatchObject({
      lastSavedPage: 'chooseTests',
      formData: {
        chooseTests: {
          advice: 'no',
          tests: [{
            productId: product.productId,
            name: product.name,
            price: product.price,
            productType: product.productType,
            maximumTurnaround: product.maximumTurnaround,
            averageTurnaround: product.averageTurnaround,
            sampleTypes: product.sampleTypes,
            quantity: 1
          }]
        }
      }
    })
  })

  test('uses constituent prices when a bundle has no direct price', async () => {
    const searchResponse = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=package&advice=no`
    })
    const response = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'package',
      productId: packageProduct.productId
    }, { cookie: getCookieHeader(searchResponse) })

    expect(searchResponse.payload).toContain('Single price £35.00')
    expect(searchResponse.payload).toContain('class="app-result-card govuk-!-margin-bottom-6"')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('has been added to your basket')
    expect(response.request.response.source.context.submissionFormState.formData.chooseTests.tests)
      .toEqual([{
        productId: packageProduct.productId,
        name: packageProduct.name,
        price: 35,
        quantity: 1
      }])
    expect(response.request.response.source.context.basketSummary)
      .toEqual({ totalItems: 1, totalCost: '35.00' })
    expect(response.payload).toContain('£35.00')
  })

  test('shows the combined total for PC0384, PC0385, and TC0101', async () => {
    const firstSearch = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=package&advice=no`
    })
    const firstAdd = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'package',
      productId: packageProduct.productId
    }, { cookie: getCookieHeader(firstSearch) })
    const secondAdd = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'PC0385',
      productId: pricedPackageProduct.productId
    }, { cookie: getCookieHeader(firstAdd) })
    const thirdAdd = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'TC0101',
      productId: pricedTestProduct.productId
    }, { cookie: getCookieHeader(secondAdd) })

    expect(thirdAdd.statusCode).toBe(200)
    expect(thirdAdd.request.response.source.context.basketSummary)
      .toEqual({ totalItems: 3, totalCost: '131.90' })
    expect(thirdAdd.payload).toContain('£131.90')
  })

  test('sets each distinct test quantity to the number of animals', async () => {
    const animalDetailsResponse = await setAnimalCount(3)
    const firstAdd = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: product.productId
    }, { cookie: getCookieHeader(animalDetailsResponse) })
    const secondAdd = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'other',
      productId: otherProduct.productId
    }, { cookie: getCookieHeader(firstAdd) })

    expect(secondAdd.statusCode).toBe(200)
    expect(secondAdd.request.response.source.context.submissionFormState.formData.chooseTests)
      .toEqual({
        advice: 'no',
        tests: [
          {
            productId: product.productId,
            name: product.name,
            price: product.price,
            productType: product.productType,
            maximumTurnaround: product.maximumTurnaround,
            averageTurnaround: product.averageTurnaround,
            sampleTypes: product.sampleTypes,
            quantity: 3
          },
          {
            productId: otherProduct.productId,
            name: otherProduct.name,
            sampleTypes: otherProduct.sampleTypes,
            quantity: 3
          }
        ]
      })
    expect(secondAdd.payload).toContain('Total items')
    expect(secondAdd.payload).toMatch(/Total items<\/dt>\s*<dd[^>]*>6<\/dd>/)
    expect(secondAdd.payload).toContain('Price unavailable')
  })

  test('shows total basket items and cost for each animal', async () => {
    const animalDetailsResponse = await setAnimalCount(2)
    const summaryProducts = [
      { ...product, productId: 'TC-PRICE-A', name: 'Test A', price: 25.7 },
      { ...otherProduct, productId: 'TC-PRICE-B', name: 'Test B', price: 26.8 }
    ]
    const fetchImplementation = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl.startsWith('http://localhost:3200/v1/products?filter=smear')) {
        return new Response(JSON.stringify([summaryProducts[0]]), { status: 200 })
      }
      if (requestUrl.startsWith('http://localhost:3200/v1/products?filter=other')) {
        return new Response(JSON.stringify([summaryProducts[1]]), { status: 200 })
      }
      return fetchImplementation(requestUrl, options)
    })

    const firstAdd = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: summaryProducts[0].productId
    }, { cookie: getCookieHeader(animalDetailsResponse) })
    const secondAdd = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'other',
      productId: summaryProducts[1].productId
    }, { cookie: getCookieHeader(firstAdd) })

    expect(secondAdd.statusCode).toBe(200)
    expect(secondAdd.payload).toMatch(/Total items<\/dt>\s*<dd[^>]*>4<\/dd>/)
    expect(secondAdd.payload).toContain('£105.00')
    expect(secondAdd.payload).toContain('Prices are indicative only')
    expect(secondAdd.payload).toContain('href="/submission-05-basket"')
    expect(secondAdd.payload).toContain('class="govuk-grid-column-two-thirds"')
    expect(secondAdd.payload).toContain('class="govuk-grid-column-one-third"')
  })

  test('refreshes basket quantities if the number of animals changes before continuing', async () => {
    const animalDetailsResponse = await setAnimalCount(1)
    const addResponse = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: product.productId
    }, { cookie: getCookieHeader(animalDetailsResponse) })
    const changedAnimalCount = await server.inject({
      method: 'POST',
      url: '/submission-02-animal-details',
      payload: { numberOfAnimals: '3' },
      headers: { cookie: getCookieHeader(addResponse) }
    })
    const continueResponse = await post(
      { advice: 'no', intent: 'continue' },
      { cookie: getCookieHeader(changedAnimalCount) }
    )
    const lastDraftSave = globalThis.fetch.mock.calls
      .filter(([requestUrl]) => requestUrl === 'http://localhost:3200/drafts')
      .at(-1)

    expect(continueResponse.statusCode).toBe(302)
    expect(JSON.parse(lastDraftSave[1].body).formData.chooseTests.tests)
      .toEqual([{
        productId: product.productId,
        name: product.name,
        price: product.price,
        productType: product.productType,
        maximumTurnaround: product.maximumTurnaround,
        averageTurnaround: product.averageTurnaround,
        sampleTypes: product.sampleTypes,
        quantity: 3
      }])
  })

  test('does not add the same test to the basket twice', async () => {
    const payload = {
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: product.productId
    }
    const firstAdd = await post(payload)
    const duplicateAdd = await post(payload, { cookie: getCookieHeader(firstAdd) })

    expect(duplicateAdd.statusCode).toBe(200)
    expect(duplicateAdd.payload).toContain(`${product.name} is already in your basket.`)
    expect(duplicateAdd.request.response.source.context.submissionFormState.formData.chooseTests)
      .toEqual({
        advice: 'no',
        tests: [{
          productId: product.productId,
          name: product.name,
          price: product.price,
          productType: product.productType,
          maximumTurnaround: product.maximumTurnaround,
          averageTurnaround: product.averageTurnaround,
          sampleTypes: product.sampleTypes,
          quantity: 1
        }]
      })
    expect(globalThis.fetch.mock.calls.filter(([requestUrl]) =>
      requestUrl === 'http://localhost:3200/drafts'
    )).toHaveLength(1)
  })

  test('requires a search term before searching', async () => {
    const response = await post({ advice: 'no', intent: 'search', searchTerm: ' ' })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Enter a test, disease or sample term')
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/v1/products?')
    )
  })

  test('does not return an advisor category without selecting one', async () => {
    const speciesResponse = await selectSpecies()
    const response = await post(
      { advice: 'yes', intent: 'advisorSearch' },
      { cookie: getCookieHeader(speciesResponse) }
    )

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Select a clinical sign or disease category')
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/v1/products?')
    )
  })

  test('applies helper defaults and prevents manual results in advisor mode', async () => {
    const request = {}
    const view = {}
    const h = { view: jest.fn(() => view) }
    const state = { formData: { clientDetails: { name: 'Test client' } } }

    await renderPage(request, h, state)
    expect(h.view).toHaveBeenCalledWith(
      'submission-tests.njk',
      expect.objectContaining({ mode: 'manual', advice: 'no', results: [] })
    )

    h.view.mockClear()
    await renderSearchResults(request, h, state, 'smear', 'yes')
    expect(h.view).toHaveBeenCalledWith(
      'submission-test-results.njk',
      expect.objectContaining({ adviceError: true, results: [], hasSearched: false })
    )

    h.view.mockClear()
    await renderAdvisorResults(request, h, { formData: {} }, 'ENTERIC')
    expect(h.view).toHaveBeenCalledWith(
      'submission-test-results.njk',
      expect.objectContaining({ advisorUnavailable: true })
    )
    await expect(loadAdvisorProducts({ formData: {} }, 'ENTERIC', request))
      .resolves.toEqual({ data: { unavailable: true } })
  })

  test.each([
    {
      name: 'Pig',
      speciesId: 'PIG',
      details: { isAvian: false, isRuminant: false, clinicalSigns: [{ value: 'RESPIRATORY', label: 'Respiratory' }] },
      expectedCategory: '<option value="RESPIRATORY">Respiratory</option>'
    },
    {
      name: 'Sheep',
      speciesId: 'SHEEP',
      details: { isAvian: false, isRuminant: true, clinicalSigns: [{ value: 'RESPIRATORY', label: 'Respiratory' }] },
      expectedCategory: '<option value="RESPIRATORY">Respiratory</option>'
    },
    {
      name: 'Chicken',
      speciesId: 'BIRDS',
      details: { isAvian: true, isRuminant: false, clinicalSigns: [] },
      expectedCategory: '<option value="Waterfowl diseases">Waterfowl diseases</option>'
    },
    {
      name: 'Other',
      speciesId: 'OTHER',
      details: { isAvian: false, isRuminant: false, clinicalSigns: [] },
      expectedCategory: null
    }
  ])('supports advisor availability for $name', async ({
    name,
    speciesId,
    details,
    expectedCategory
  }) => {
    setSpeciesFixture({ name, speciesId, details })
    const speciesResponse = await selectSpecies(name)
    const response = await post(
      { advice: 'yes', intent: 'selectAdvice' },
      { cookie: getCookieHeader(speciesResponse) }
    )

    expect(response.statusCode).toBe(200)
    if (expectedCategory) {
      expect(response.payload).toContain(expectedCategory)
    } else {
      expect(response.payload).toContain('Advisor recommendations are not available')
    }
  })

  test('handles advisor result success, validation, and backend failures', async () => {
    const speciesResponse = await selectSpecies()
    const cookie = { cookie: getCookieHeader(speciesResponse) }

    const emptySearch = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=&advice=no`
    })
    expect(emptySearch.statusCode).toBe(200)
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/v1/products?')
    )

    const success = await server.inject({
      method: 'GET',
      url: `${url}/results?advice=yes&clinicalCategory=ENTERIC`,
      headers: cookie
    })
    expect(success.statusCode).toBe(200)
    expect(success.payload).toContain(product.name)

    const invalidCategory = await server.inject({
      method: 'GET',
      url: `${url}/results?advice=yes&clinicalCategory=INVALID`,
      headers: cookie
    })
    expect(invalidCategory.statusCode).toBe(400)

    const fetchImplementation = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl.startsWith('http://localhost:3200/v1/products?')) {
        return new Response('{}', { status: 503 })
      }
      return fetchImplementation(requestUrl, options)
    })
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const manualPostFailure = await post({ advice: 'no', intent: 'search', searchTerm: 'smear' })
    const manualGetFailure = await server.inject({
      method: 'GET',
      url: `${url}/results?searchTerm=smear&advice=no`
    })
    const advisorGetFailure = await server.inject({
      method: 'GET',
      url: `${url}/results?advice=yes&clinicalCategory=ENTERIC`,
      headers: cookie
    })

    expect(manualPostFailure.statusCode).toBe(502)
    expect(manualGetFailure.statusCode).toBe(502)
    expect(advisorGetFailure.statusCode).toBe(502)
  })

  test('normalizes advisor sample types from supported LIMS shapes', async () => {
    const speciesResponse = await selectSpecies()
    const adviceResponse = await post(
      { advice: 'yes', intent: 'selectAdvice' },
      { cookie: getCookieHeader(speciesResponse) }
    )
    const fetchImplementation = globalThis.fetch.getMockImplementation()
    const sampleTypeProduct = {
      ...product,
      productId: 'TC-SAMPLE-TYPES',
      name: 'Sample type variants',
      sampleTypes: [
        'Swab',
        { testSampleName: 'Blood' },
        { sampleType: 'Milk' },
        { name: 'Serum' },
        { sampleId: 'PLASMA' },
        { sampleName: 'Swab' }
      ]
    }
    const productWithoutSampleTypes = {
      ...otherProduct,
      productId: 'TC-NO-SAMPLE-TYPES',
      name: 'No sample types',
      sampleTypes: 'not-an-array'
    }
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl.startsWith('http://localhost:3200/v1/products?filter=Enteric')) {
        return new Response(JSON.stringify([sampleTypeProduct, productWithoutSampleTypes]), { status: 200 })
      }
      return fetchImplementation(requestUrl, options)
    })

    const response = await post({
      advice: 'yes',
      intent: 'advisorSearch',
      clinicalCategory: 'ENTERIC',
      sampleType: 'blood'
    }, { cookie: getCookieHeader(adviceResponse) })

    expect(response.statusCode).toBe(200)
    for (const sampleType of ['Swab', 'Blood', 'Milk', 'Serum', 'PLASMA']) {
      expect(response.payload).toContain(sampleType)
    }
    expect(response.payload).toContain(sampleTypeProduct.name)
    expect(response.payload).not.toContain(productWithoutSampleTypes.name)
  })

  test.each([
    {
      product: { ...product, productId: 'TC-LABEL', name: ' ', label: 'Label fallback' },
      expectedName: 'Label fallback'
    },
    {
      product: { ...product, productId: 'TC-ID', name: ' ', label: ' ' },
      expectedName: 'TC-ID'
    }
  ])('uses the available product name when adding tests', async ({ product: result, expectedName }) => {
    const fetchImplementation = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl.startsWith('http://localhost:3200/v1/products?filter=fallback')) {
        return new Response(JSON.stringify([result]), { status: 200 })
      }
      return fetchImplementation(requestUrl, options)
    })

    const response = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'fallback',
      productId: result.productId
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain(`${expectedName} has been added to your basket.`)
  })

  test('shows an error when the requested test is no longer in search results', async () => {
    const response = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: 'NOT-IN-RESULTS'
    })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('This test is no longer available. Search again to refresh the results.')
  })

  test('shows a save error when continuing cannot persist the basket', async () => {
    const addResponse = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: product.productId
    })
    const fetchImplementation = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response('{}', { status: 503 })
      }
      return fetchImplementation(requestUrl, options)
    })
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await post(
      { advice: 'no', intent: 'continue' },
      { cookie: getCookieHeader(addResponse) }
    )

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('We could not save your draft. Try again. Your changes have not been saved.')
  })

  test('shows a save error when adding a test cannot be persisted', async () => {
    const fetchImplementation = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response('{}', { status: 503 })
      }
      return fetchImplementation(requestUrl, options)
    })
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await post({
      advice: 'no',
      intent: 'addToBasket',
      searchTerm: 'smear',
      productId: product.productId
    })

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('We could not save your draft. Try again. Your changes have not been saved.')
  })

  test('shows an error when advisor animal details are unavailable', async () => {
    const speciesResponse = await selectSpecies()
    const fetchImplementation = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl === 'http://localhost:3200/GetAnimalDetails?speciesId=1') {
        return new Response('{}', { status: 503 })
      }
      return fetchImplementation(requestUrl, options)
    })
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await post(
      { advice: 'yes', intent: 'advisorSearch', clinicalCategory: 'ENTERIC' },
      { cookie: getCookieHeader(speciesResponse) }
    )

    expect(response.statusCode).toBe(502)
  })
})
