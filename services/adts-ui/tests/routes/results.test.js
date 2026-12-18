/**
 * Route-level tests for the /results page.
 *
 * Covers:
 * - DASH-03a: Submitted submission rendering (card + status tag + fields)
 * - DASH-03b: Draft submission rendering (orange tag + no-tests message)
 * - DASH-12 AC4: Submission count rendering above results
 * - Empty state rendering
 *
 * @story DASH-03a, DASH-03b, DASH-03d, DASH-03e, DASH-12
 */

import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'
import results from '../../src/routes/results.js'

describe('Results route validation', () => {
  test('logs validation failures and returns the localized response when present', () => {
    let route
    results({
      route: (registeredRoute) => {
        route = registeredRoute
      }
    })

    const request = { log: jest.fn() }
    const localizedResponse = { statusCode: 400 }
    const h = { continue: Symbol('continue') }
    const failAction = route.options.validate.failAction

    expect(failAction(request, h, {
      message: 'Invalid filter',
      localised: localizedResponse
    })).toBe(localizedResponse)
    expect(request.log).toHaveBeenCalledWith(
      ['results-filter', 'validation-warning'],
      'Invalid filter'
    )

    expect(failAction(request, h, {
      message: 'Invalid filter'
    })).toBe(h.continue)
  })
})

describe('UI Results Card Rendering Integration Pipeline', () => {
  let server

  beforeAll(async () => {
    process.env.PORT = 3000
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    process.env.SESSION_SECRET = 'abcdefghijklmnopqrstuvwxyz123456'
    server = await createServer()
  })

  afterAll(async () => {
    await server.stop()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('omits the status filter for Show all while retaining other filters and the selected option', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      results: [],
      totalCount: 0
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }))

    const response = await server.inject({
      method: 'GET',
      url: '/results?client=Acme&status=show_all&submitted-date=6_months'
    })

    expect(response.statusCode).toBe(200)
    const backendUrl = new URL(fetchMock.mock.calls[0][0])
    expect(backendUrl.pathname).toBe('/submissions')
    expect(Object.fromEntries(backendUrl.searchParams)).toEqual({
      client: 'Acme',
      clinician: '',
      'submitted-date': '6_months'
    })
    expect(response.request.response.source.context.filteredValues.status).toBe('show_all')
    expect(response.payload).toContain('<option value="show_all" selected>Show all</option>')
  })

  test('sends the local draft owner when showing all statuses in development', async () => {
    const originalEnv = { NODE_ENV: process.env.NODE_ENV, owner: process.env.LOCAL_DRAFT_OWNER_ID }
    process.env.NODE_ENV = 'development'
    process.env.LOCAL_DRAFT_OWNER_ID = 'user-456'
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      results: [],
      totalCount: 0
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    let route
    results({
      route: (registeredRoute) => {
        route = registeredRoute
      }
    })

    try {
      await route.handler({
        query: { client: '', clinician: '', status: 'show_all', 'submitted-date': '' },
        yar: { set: jest.fn(), touch: jest.fn() },
        server: {
          app: {
            authMode: 'mock',
            getAuthSession: () => ({})
          }
        }
      }, {
        view: jest.fn()
      })
    } finally {
      process.env.NODE_ENV = originalEnv.NODE_ENV
      if (originalEnv.owner === undefined) {
        delete process.env.LOCAL_DRAFT_OWNER_ID
      } else {
        process.env.LOCAL_DRAFT_OWNER_ID = originalEnv.owner
      }
    }

    expect(fetchMock.mock.calls[0][1]).toEqual({ headers: { 'x-local-draft-owner-id': 'user-456' } })
  })

  test('should accurately bind LIMS adapter payloads into GOV.UK layout elements', async () => {
    const mockLimsData = {
      results: [
        {
          id: '14-M0002-02-26',
          statuses: ['Submitted'],
          samplesMissing: true,
          samplesTo: 'APHA Carmarthen',
          client: 'OLD MCDONALD',
          clientFarm: 'ANIMAL FARM',
          species: 'Goat',
          clinician: 'Dave Simonds',
          orderSubmitted: '12/Feb/2026',
          hasTests: true,
          tests: [
            {
              name: 'Worm egg and/or Cocc. Oocyst Count (TC0060)',
              type: 'McMaster method',
              sampleType: 'Caecal Contents',
              qty: '1'
            }
          ]
        }
      ],
      totalCount: 1
    }

    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      expect(url).toContain('/submissions')
      expect(url).toContain('client=OLD')
      return new Response(JSON.stringify(mockLimsData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })

    const response = await server.inject({
      method: 'GET',
      url: '/results?client=OLD+MCDONALD'
    })

    expect(response.statusCode).toBe(200)

    const htmlOutput = response.payload

    expect(htmlOutput).toContain('Submission search results')
    expect(htmlOutput).toContain('1 submissions matching criteria')
    expect(htmlOutput).toContain('14-M0002-02-26')
    expect(htmlOutput).toContain('href="/submissions/14-M0002-02-26"')
    expect(htmlOutput).toContain('View submission 14-M0002-02-26')
    expect(htmlOutput).toContain('govuk-tag--yellow')
    expect(htmlOutput).toContain('govuk-tag--red')
    expect(htmlOutput).toContain('Samples Missing')
    expect(htmlOutput).toContain('APHA Carmarthen')
    expect(htmlOutput).toContain('OLD MCDONALD')
    expect(htmlOutput).toContain('ANIMAL FARM')
    expect(htmlOutput).toContain('Goat')
    expect(htmlOutput).toContain('Dave Simonds')
    expect(htmlOutput).toContain('12/Feb/2026')
    expect(htmlOutput).toContain('app-result-card__test-row--header')
    expect(htmlOutput).not.toContain('View results')
    expect(htmlOutput).not.toContain('View PDF')
  })

  test.each([true, false])(
    'should render result links for an in-progress submission when LIMS resultsAvailable is %s',
    async (limsResultsAvailable) => {
      const mockLimsData = {
        results: [
          {
            id: '123456',
            statuses: ['In progress'],
            samplesTo: 'APHA Weybridge',
            client: 'BITTADON FARMS LTD',
            clientFarm: 'CHURCH FARM',
            species: 'Cattle',
            clinician: 'Arturas Puodziunas',
            orderSubmitted: '18/Sep/2026',
            limsResultsAvailable,
            hasTests: true,
            tests: [
              {
                name: 'Worm egg and/or Cocc. Oocyst Count (TC0060)',
                type: 'McMaster method',
                sampleType: 'Caecal Contents',
                qty: '1'
              }
            ]
          }
        ],
        totalCount: 1
      }

      jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        expect(url).toContain('status=in_progress')
        return new Response(JSON.stringify(mockLimsData), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        })
      })

      const response = await server.inject({
        method: 'GET',
        url: '/results?status=in_progress'
      })

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('govuk-tag--green')
      expect(response.payload).toContain('In progress')
      if (limsResultsAvailable) {
        expect(response.payload).toContain('href="/reports/report?submissionId=123456"')
        expect(response.payload).toContain('View results')
        expect(response.payload).toContain('href="/reports/pdf?draftSubmissionId=123456"')
        expect(response.payload).toContain('View PDF')
      } else {
        expect(response.payload).not.toContain('View results')
        expect(response.payload).not.toContain('View PDF')
      }
    }
  )

  test('should render a draft submission with its draft status and no-tests message', async () => {
    const mockLimsData = {
      results: [
        {
          id: '4457',
          statuses: ['Draft'],
          isDraft: true,
          samplesTo: '---',
          client: '---',
          clientFarm: '---',
          species: '---',
          clinician: '---',
          orderSubmitted: '---',
          hasTests: false,
          tests: []
        }
      ],
      totalCount: 1
    }

    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      expect(url).toContain('status=draft')
      return new Response(JSON.stringify(mockLimsData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })

    const response = await server.inject({
      method: 'GET',
      url: '/results?status=draft'
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Draft ID: 4457')
    expect(response.payload).toContain('govuk-tag--orange')
    expect(response.payload).toContain('Submission contains no tests.')
    expect(response.payload).toContain('href="/drafts/4457/continue">Continue draft 4457</a>')
    expect(response.payload).toContain('href="/drafts/4457/cancel">Cancel draft 4457</a>')
  })

  test('shows a draft display reference while keeping the UUID in draft action URLs', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      results: [{
        id: 'internal-uuid',
        displayReference: 12,
        statuses: ['Draft'],
        isDraft: true,
        samplesTo: '---',
        client: 'Acme Farm',
        clientFarm: '---',
        species: '---',
        clinician: '---',
        orderSubmitted: '19/Nov/2026',
        hasTests: false,
        tests: []
      }],
      totalCount: 1
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({ method: 'GET', url: '/results?status=draft' })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Draft ID: 12')
    expect(response.payload).toContain('Continue draft 12')
    expect(response.payload).toContain('href="/drafts/internal-uuid/continue"')
    expect(response.payload).not.toContain('Draft ID: internal-uuid')
  })

  test('should render a cancelled submission with the GOV.UK grey status tag', async () => {
    const mockLimsData = {
      results: [
        {
          id: '16-C0001-11-25',
          statuses: ['Cancelled'],
          samplesTo: 'APHA Starcross',
          client: 'SPOURS, L',
          clientFarm: 'TWIZELL FARM',
          species: 'Cattle',
          clinician: 'Jon Drake',
          orderSubmitted: '18/Nov/2025',
          hasTests: true,
          tests: [
            {
              name: 'Salmonella Culture (TC0025)',
              type: 'Culture',
              sampleType: 'Faeces',
              qty: '1'
            }
          ]
        }
      ],
      totalCount: 1
    }

    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(JSON.stringify(mockLimsData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })

    const response = await server.inject({
      method: 'GET',
      url: '/results?status=cancelled'
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('16-C0001-11-25')
    expect(response.payload).toContain('govuk-tag--purple')
    expect(response.payload).toContain('Cancelled')
    expect(response.payload).toContain('Salmonella Culture (TC0025)')
    expect(response.payload).toContain('APHA Starcross')
  })

  test('shows cancelled drafts in search without submission actions', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      results: [{
        id: 'internal-uuid',
        displayReference: 12,
        statuses: ['Cancelled'],
        isDraft: true,
        samplesTo: '---',
        client: 'Acme Farm',
        clientFarm: '---',
        species: 'Cattle',
        clinician: 'Dr Alice Morgan',
        orderSubmitted: '20/Nov/2026',
        hasTests: false,
        tests: []
      }],
      totalCount: 1
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const response = await server.inject({
      method: 'GET',
      url: '/results?status=cancelled'
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Draft ID: 12')
    expect(response.payload).toContain('govuk-tag--purple')
    expect(response.payload).toContain('Cancelled')
    expect(response.payload).not.toContain('Continue draft 12')
    expect(response.payload).not.toContain('View submission internal-uuid')
  })

  test.each(['Tests complete', 'All tests complete'])(
    'renders the %s status with the GOV.UK teal tag',
    async (status) => {
      jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
        results: [{
          id: '16-C0001-11-25',
          statuses: [status],
          samplesTo: 'APHA Starcross',
          client: 'SPOURS, L',
          clientFarm: 'TWIZELL FARM',
          species: 'Cattle',
          clinician: 'Jon Drake',
          orderSubmitted: '18/Nov/2025',
          hasTests: true,
          tests: []
        }],
        totalCount: 1
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

      const response = await server.inject({
        method: 'GET',
        url: '/results?status=tests_complete'
      })

      expect(response.statusCode).toBe(200)
      expect(response.payload).toMatch(
        /<strong class="govuk-tag govuk-tag--teal[^"]*">All tests complete<\/strong>/
      )
    }
  )

  test('should render all submissions when filtered by status=samples_overdue', async () => {
    const mockLimsData = {
      results: [
        {
          id: '14-M0002-02-26',
          statuses: ['Submitted'],
          samplesOverdue: true,
          samplesTo: 'APHA Carmarthen',
          client: 'OLD MCDONALD',
          clientFarm: 'ANIMAL FARM',
          species: 'Goat',
          clinician: 'Dave Simonds',
          orderSubmitted: '12/Feb/2026',
          hasTests: true,
          tests: [
            {
              name: 'Worm egg and/or Cocc. Oocyst Count (TC0060)',
              type: 'McMaster method',
              sampleType: 'Caecal Contents',
              qty: '1'
            }
          ]
        },
        {
          id: '15-X0001-03-26',
          statuses: ['Submitted'],
          samplesOverdue: true,
          samplesTo: 'APHA Weybridge',
          client: 'BITTADON FARMS LTD',
          clientFarm: 'CHURCH FARM',
          species: 'Cattle',
          clinician: 'Jon Drake',
          orderSubmitted: '18/Jan/2026',
          hasTests: true,
          tests: [
            {
              name: 'Salmonella Culture (TC0025)',
              type: 'Culture',
              sampleType: 'Faeces',
              qty: '1'
            }
          ]
        }
      ],
      totalCount: 2
    }

    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      expect(url).toContain('status=samples_overdue')
      return new Response(JSON.stringify(mockLimsData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })

    const response = await server.inject({
      method: 'GET',
      url: '/results?status=samples_overdue'
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('2 submissions matching criteria')
    expect(response.payload).toContain('14-M0002-02-26')
    expect(response.payload).toContain('15-X0001-03-26')
    expect(response.payload).toContain('View submission 14-M0002-02-26')
    expect(response.payload).toContain('View submission 15-X0001-03-26')
    const overdueMatches = (response.payload.match(/govuk-tag--red/g) || []).length
    expect(overdueMatches).toBe(2)
    const submittedMatches = (response.payload.match(/govuk-tag--yellow/g) || []).length
    expect(submittedMatches).toBe(2)
    expect(response.payload).toMatch(
      /<strong class="govuk-tag govuk-tag--yellow[^"]*">Submitted<\/strong>[\s\S]*?<strong class="govuk-tag govuk-tag--red">Samples overdue<\/strong>/
    )
  })

  test('should render a clear empty state block if LIMS adapter query results are empty', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(JSON.stringify({ results: [], totalCount: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })

    const response = await server.inject({
      method: 'GET',
      url: '/results?client=NonExistent'
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('0 submissions matching criteria')
    expect(response.payload).toContain('No records found matching your query criteria.')
  })

  test('should preserve an empty submitted-date filter', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      expect(url).toContain('submitted-date=')
      return new Response(JSON.stringify({ results: [], totalCount: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })

    const response = await server.inject({
      method: 'GET',
      url: '/results?submitted-date='
    })

    expect(response.statusCode).toBe(200)
  })

  test('should show the empty results state when the submissions service responds unsuccessfully', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('Service unavailable', {
      status: 503
    }))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await server.inject({
      method: 'GET',
      url: '/results'
    })

    expect(response.statusCode).toBe(200)
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3200/submissions?client=&clinician=&submitted-date=18_months'
    )
    expect(response.payload).toContain('No records found matching your query criteria.')
    expect(console.error).toHaveBeenCalledWith(
      'Error contacting backend server:',
      'Backend responded with status: 503'
    )
  })
})
