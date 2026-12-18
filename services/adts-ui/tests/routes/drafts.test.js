import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const getCookieHeader = (response) => response.headers['set-cookie']?.[0]?.split(';')[0] || ''

describe('Continue draft route', () => {
  let server

  beforeAll(async () => {
    process.env.PORT = '3000'
    process.env.LOCAL_DRAFT_OWNER_ID = 'user-456'
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
    server = await createServer()
  })

  afterAll(async () => {
    await server.stop()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('restores saved answers and opens the last saved page', async () => {
    const formData = {
      clientDetails: { name: 'Acme Farm', farmName: 'North Field' },
      animalDetails: { speciesId: '7', species: 'Sheep' },
      clinicalHistory: { contactedAboutSameCase: 'no' }
    }
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/drafts/draft-001')) {
        return new Response(JSON.stringify({
          draftId: 'draft-001',
          displayReference: 14,
          status: 'Draft',
          revision: 3,
          lastSavedPage: 'species',
          formData
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }

      return new Response(JSON.stringify([{ speciesId: '7', name: 'Sheep' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })

    const continueResponse = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })

    expect(continueResponse.statusCode).toBe(302)
    expect(continueResponse.headers.location).toBe('/submission-02-species')
    expect(globalThis.fetch.mock.calls[0][1].headers)
      .toEqual({ 'x-local-draft-owner-id': 'user-456' })

    const resumedPage = await server.inject({
      method: 'GET',
      url: '/submission-02-species',
      headers: { cookie: getCookieHeader(continueResponse) }
    })

    expect(resumedPage.statusCode).toBe(200)
    expect(resumedPage.payload).toContain('Draft ID:')
    expect(resumedPage.payload).toContain('<strong>14</strong>')
    expect(resumedPage.payload).toContain('value="Sheep" selected')
    expect(resumedPage.request.response.source.context.submissionFormState).toEqual({
      draftId: 'draft-001',
      displayReference: 14,
      draftRevision: 3,
      lastSavedPage: 'species',
      formData
    })
  })

  test.each([
    ['submission-01-client-details', '/submission-01-client-details'],
    ['submission-02-species', '/submission-02-species'],
    ['submission-02-animal-details', '/submission-02-animal-details'],
    ['submission-03-clinical-history', '/submission-03-clinical-history'],
    ['deliveryAddress', '/submission-06-delivery-address'],
    ['submission-06-delivery-address', '/submission-06-delivery-address']
  ])('resumes a draft saved with legacy page name %s', async (lastSavedPage, resumePath) => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      draftId: 'draft-001',
      status: 'Draft',
      revision: 1,
      lastSavedPage,
      formData: { animalDetails: { speciesId: '7' } }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(resumePath)
  })

  test('resumes a draft with selected tests on the basket page', async () => {
    const formData = {
      clientDetails: { name: 'Acme Farm' },
      animalDetails: { speciesId: '7', species: 'Sheep', numberOfAnimals: 1 },
      chooseTests: {
        advice: 'no',
        tests: [{ productId: 'TC0101', name: 'Bacterial culture', price: 20.7, quantity: 1 }]
      }
    }
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      draftId: 'draft-001',
      status: 'Draft',
      revision: 2,
      lastSavedPage: 'chooseTests',
      formData
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const continueResponse = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })
    const resumedPage = await server.inject({
      method: 'GET',
      url: '/submission-05-basket',
      headers: { cookie: getCookieHeader(continueResponse) }
    })

    expect(continueResponse.statusCode).toBe(302)
    expect(continueResponse.headers.location).toBe('/submission-05-basket')
    expect(resumedPage.statusCode).toBe(200)
    expect(resumedPage.payload).toContain('Bacterial culture')
    expect(resumedPage.payload).toContain('£20.70')
  })

  test('resumes a draft saved on the basket page with its selected tests', async () => {
    const formData = {
      clientDetails: { name: 'Acme Farm' },
      animalDetails: { speciesId: '7', species: 'Sheep', numberOfAnimals: 1 },
      chooseTests: {
        advice: 'no',
        tests: [{
          productId: 'TC0101',
          name: 'Bacterial culture',
          price: 20.7,
          quantity: 1,
          sampleTypes: [{ sampleId: 'SWAB', sampleName: 'Swab' }]
        }]
      }
    }
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      draftId: 'draft-001',
      status: 'Draft',
      revision: 3,
      lastSavedPage: 'basket',
      formData
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const continueResponse = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })
    const resumedPage = await server.inject({
      method: 'GET',
      url: '/submission-05-basket',
      headers: { cookie: getCookieHeader(continueResponse) }
    })

    expect(continueResponse.statusCode).toBe(302)
    expect(continueResponse.headers.location).toBe('/submission-05-basket')
    expect(resumedPage.statusCode).toBe(200)
    expect(resumedPage.payload).toContain('Bacterial culture')
    expect(resumedPage.payload).toContain('£20.70')
    expect(resumedPage.payload).toContain('Swab')
  })

  test('resumes a draft on choose tests when its basket is empty', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      draftId: 'draft-001',
      status: 'Draft',
      revision: 3,
      lastSavedPage: 'basket',
      formData: {
        clientDetails: { name: 'Acme Farm' },
        animalDetails: { speciesId: '7', species: 'Sheep', numberOfAnimals: 1 },
        chooseTests: { advice: 'no', tests: [] }
      }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const continueResponse = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })

    expect(continueResponse.statusCode).toBe(302)
    expect(continueResponse.headers.location).toBe('/submission-04-tests')
  })

  test('does not carry previous test searches into a continued draft', async () => {
    const formData = {
      animalDetails: { speciesId: '7', species: 'Sheep' },
      chooseTests: { advice: 'no', tests: [] }
    }
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/drafts/draft-002')) {
        return new Response(JSON.stringify({
          draftId: 'draft-002',
          status: 'Draft',
          revision: 1,
          lastSavedPage: 'chooseTests',
          formData
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }

      if (String(url).startsWith('http://localhost:3200/v1/products?')) {
        return new Response(JSON.stringify([{
          productId: 'TC-OLD',
          name: 'Previous submission test'
        }]), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }

      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })
    })

    const previousSearch = await server.inject({
      method: 'GET',
      url: '/submission-04-tests/results?searchTerm=old-query&advice=no'
    })
    const continueResponse = await server.inject({
      method: 'GET',
      url: '/drafts/draft-002/continue',
      headers: { cookie: getCookieHeader(previousSearch) }
    })
    const resumedResponse = await server.inject({
      method: 'POST',
      url: '/submission-04-tests',
      payload: { advice: 'no', intent: 'continue' },
      headers: { cookie: getCookieHeader(continueResponse) }
    })

    expect(continueResponse.headers.location).toBe('/submission-04-tests')
    expect(resumedResponse.statusCode).toBe(400)
    expect(resumedResponse.payload).not.toContain('Previous submission test')
    expect(resumedResponse.payload).not.toContain('old-query')
    expect(globalThis.fetch.mock.calls.filter(([url]) =>
      String(url).startsWith('http://localhost:3200/v1/products?')
    )).toHaveLength(1)
  })

  test('continues saving a resumed draft with its current revision', async () => {
    const formData = {
      clientDetails: { name: 'Acme Farm' },
      animalDetails: {
        speciesId: '7',
        species: 'Sheep',
        numberOfAnimals: 1,
        ageCategory: 'ADULT',
        purpose: 'FIBRE'
      }
    }
    let savedDraft
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
      if (String(url).endsWith('/drafts/draft-001')) {
        return new Response(JSON.stringify({
          draftId: 'draft-001',
          status: 'Draft',
          revision: 3,
          lastSavedPage: 'animalDetails',
          formData
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }

      if (String(url).endsWith('/GetAnimalDetails?speciesId=7')) {
        return new Response(JSON.stringify({
          speciesId: '7',
          ageCategories: [{ value: 'ADULT', label: 'Adult' }],
          ageUnits: [],
          purposes: [{ value: 'FIBRE', label: 'Fibre' }],
          keepingTypes: [],
          breeds: [],
          sexes: [],
          organicAccreditationApplicable: false
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }

      if (String(url).endsWith('/drafts') && options?.method === 'POST') {
        savedDraft = JSON.parse(options.body)
        return new Response(JSON.stringify({ draftId: 'draft-001', revision: 4 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      }

      return new Response('{}', { status: 404 })
    })

    const continueResponse = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })
    const postResponse = await server.inject({
      method: 'POST',
      url: '/submission-02-animal-details',
      headers: { cookie: getCookieHeader(continueResponse) },
      payload: { ageCategory: 'ADULT', purpose: 'FIBRE', numberOfAnimals: '1' }
    })

    expect(postResponse.statusCode).toBe(302)
    expect(postResponse.headers.location).toBe('/submission-03-clinical-history')
    expect(savedDraft).toMatchObject({
      draftId: 'draft-001',
      revision: 3,
      lastSavedPage: 'animalDetails'
    })
    const saveRequest = globalThis.fetch.mock.calls.find(([url, options]) =>
      String(url).endsWith('/drafts') && options?.method === 'POST'
    )
    expect(saveRequest[1].headers).toEqual({
      'Content-Type': 'application/json',
      'x-local-draft-owner-id': 'user-456'
    })
  })

  test('shows an interruption page with cancellation and continue choices without deleting the draft', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      draftId: 'draft-001',
      displayReference: 8,
      status: 'Draft',
      revision: 1,
      lastSavedPage: 'clientDetails',
      formData: {}
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/cancel'
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('<h1 class="govuk-heading-l govuk-!-margin-top-4">Cancel submission</h1>')
    expect(response.payload).toMatch(/href="\/auth\/account"[^>]*>\s*My Account\s*<\/a>/)
    expect(response.payload).toContain('action="/auth/sign-out"')
    expect(response.payload).toContain('Sign out')
    expect(response.payload).toContain('Draft ID: 8')
    expect(response.payload).toContain('All the submission data will be lost.')
    expect(response.payload).toContain('Are you sure you want to cancel?')
    expect(response.payload).toContain('Yes, cancel this submission')
    expect(response.payload).toContain('No, continue with submission')
    expect(response.payload).toContain('href="/results?status=draft">Close</a>')
    expect(fetchMock.mock.calls).toHaveLength(1)
    expect(fetchMock.mock.calls[0][1].method).toBeUndefined()
  })

  test.each([404, 502])('shows an explicit cancellation error when loading the draft returns %i', async (statusCode) => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(
      JSON.stringify({ error: 'Draft load failed' }),
      { status: statusCode, headers: { 'Content-Type': 'application/json' } }
    ))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/cancel'
    })

    expect(response.statusCode).toBe(statusCode)
    expect(response.payload).toContain('Unable to cancel draft')
    expect(response.payload).toContain('We could not load this draft. Try again later.')
  })

  test('does not offer cancellation for a draft that is no longer in Draft status', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      draftId: 'draft-001',
      status: 'Submitted',
      revision: 1,
      lastSavedPage: 'clientDetails',
      formData: {}
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/cancel'
    })

    expect(response.statusCode).toBe(422)
    expect(response.payload).toContain('Unable to cancel draft')
    expect(response.payload).toContain('saved progress is unavailable')
  })

  test('deletes the draft only after confirmation and returns to draft submissions', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, options) => {
      if (options?.method === 'DELETE') {
        return new Response(null, { status: 204 })
      }

      return new Response(JSON.stringify({
        draftId: 'draft-001',
        status: 'Draft',
        revision: 1,
        lastSavedPage: 'clientDetails',
        formData: {}
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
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
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3200/drafts/draft-001',
      { method: 'DELETE', headers: { 'x-local-draft-owner-id': 'user-456' } }
    )
    expect(response.request.yar.get('submissionFormState')).toBeNull()
  })

  test('keeps the draft and reports an error when cancellation fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(
      JSON.stringify({ error: 'Unable to cancel draft' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    ))

    const response = await server.inject({
      method: 'POST',
      url: '/drafts/draft-001/cancel'
    })

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('Unable to cancel draft')
    expect(response.payload).toContain('We could not cancel this draft. Try again later.')
  })

  test('reports a cancellation conflict without redirecting', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(
      JSON.stringify({ error: 'Draft has changed' }),
      { status: 409, headers: { 'Content-Type': 'application/json' } }
    ))

    const response = await server.inject({
      method: 'POST',
      url: '/drafts/draft-001/cancel'
    })

    expect(response.statusCode).toBe(409)
    expect(response.payload).toContain('This draft has changed. Check the draft and try again.')
  })

  test('does not send a draft with an unknown saved page to the beginning of the journey', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      draftId: 'draft-001',
      status: 'Draft',
      revision: 1,
      lastSavedPage: 'unknown-page',
      formData: {}
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })

    expect(response.statusCode).toBe(422)
    expect(response.payload).toContain('saved progress is unavailable')
    expect(response.payload).toContain('href="/assets/css/application.css"')
    expect(response.payload).toContain('src="/assets/js/all.js"')
  })

  test('does not fall back to an earlier step when required saved context is missing', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      draftId: 'draft-001',
      status: 'Draft',
      revision: 1,
      lastSavedPage: 'animalDetails',
      formData: { animalDetails: {} }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/draft-001/continue'
    })

    expect(response.statusCode).toBe(422)
    expect(response.payload).toContain('saved progress is unavailable')
  })

  test('shows an explicit error when the backend cannot load a draft', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(
      JSON.stringify({ error: 'Draft not found' }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    ))

    const response = await server.inject({
      method: 'GET',
      url: '/drafts/missing-draft/continue'
    })

    expect(response.statusCode).toBe(404)
    expect(response.payload).toContain('We could not load this draft')
  })
})
