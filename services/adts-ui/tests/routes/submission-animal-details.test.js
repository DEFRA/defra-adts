import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const url = '/submission-02-animal-details'
const getCookieHeader = (response) => response.headers['set-cookie']?.[0]?.split(';')[0] || ''

const sheepDetails = {
  speciesId: '2',
  ageCategories: [
    { value: 'lamb', label: 'Lamb' },
    { value: 'adult', label: 'Adult' },
    { value: 'unknown', label: 'Unknown' },
    { value: 'does-not-apply', label: "Doesn't Apply" }
  ],
  ageUnits: [
    { value: 'DAYS', label: 'Days' },
    { value: 'WEEKS', label: 'Weeks' },
    { value: 'MONTHS', label: 'Months' },
    { value: 'YEARS', label: 'Years' }
  ],
  purposes: [{ value: 'meat', label: 'Meat' }, { value: 'wool', label: 'Wool' }],
  keepingTypes: [{ value: 'outdoor', label: 'Outdoor' }],
  breeds: [{ value: 'texel', label: 'Texel' }],
  sexes: [{ value: 'ewe', label: 'Ewe' }, { value: 'ram', label: 'Ram' }],
  organicAccreditationApplicable: true
}

const goatDetails = {
  speciesId: '4',
  ageCategories: [{ value: 'kid', label: 'Kid' }],
  ageUnits: [
    { value: 'DAYS', label: 'Days' },
    { value: 'WEEKS', label: 'Weeks' },
    { value: 'MONTHS', label: 'Months' },
    { value: 'YEARS', label: 'Years' }
  ],
  purposes: [{ value: 'milk', label: 'Milk' }],
  keepingTypes: [],
  breeds: [],
  sexes: [],
  organicAccreditationApplicable: false
}

describe('Submission animal details page', () => {
  let server
  let detailsResponses

  beforeAll(async () => {
    process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    server = await createServer()
  })

  beforeEach(() => {
    detailsResponses = { 2: sheepDetails, 4: goatDetails }
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (requestUrl) => {
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response(JSON.stringify({
          draftId: '123e4567-e89b-12d3-a456-426614174000',
          displayReference: 1,
          revision: 1
        }), { status: 201 })
      }
      if (requestUrl === 'http://localhost:3200/GetSpecies') {
        return new Response(JSON.stringify([
          { speciesId: 2, name: 'Sheep' },
          { speciesId: 4, name: 'Goat' }
        ]), { status: 200 })
      }
      const match = /GetAnimalDetails\?speciesId=(\d+)/.exec(requestUrl)
      if (match) {
        return new Response(JSON.stringify(detailsResponses[match[1]]), { status: 200 })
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

  // Yar stores session state in the cookie, so each session tracks its latest cookie.
  const sessions = new WeakMap()
  const track = (session, response) => {
    const cookie = getCookieHeader(response)
    if (cookie) sessions.set(session, cookie)
    return response
  }
  const selectSpecies = async (species) => {
    const session = {}
    const response = await server.inject({ method: 'POST', url: '/submission-02-species', payload: { species } })
    track(session, response)
    return session
  }
  const get = async (session) => track(session, await server.inject({
    method: 'GET',
    url,
    headers: { cookie: sessions.get(session) }
  }))
  const post = async (session, payload) => track(session, await server.inject({
    method: 'POST',
    url,
    payload,
    headers: { cookie: sessions.get(session) }
  }))
  const saved = (response) => response.request.response.source.context.submissionFormState.formData.animalDetails

  test('redirects to the species page when no species has been chosen', async () => {
    const response = await server.inject({ method: 'GET', url })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/submission-02-species')
    expect(globalThis.fetch).not.toHaveBeenCalledWith(expect.stringContaining('GetAnimalDetails'))
  })

  test('redirects POST to the species page when no species has been chosen', async () => {
    const response = await server.inject({ method: 'POST', url, payload: {} })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/submission-02-species')
  })

  test('shows manually entered client details after continuing to animal details', async () => {
    const session = {}
    const clientResponse = await server.inject({
      method: 'POST',
      url: '/submission-01-client-details',
      payload: {
        name: 'Jane Smith',
        farmName: 'Green Farm',
        addressLine1: '1 Farm Lane',
        addressLine2: 'Village',
        county: 'Northshire',
        postcode: 'AB1 2CD',
        cph: '48/234/2348',
        animalsAtClientAddress: 'yes'
      }
    })
    track(session, clientResponse)

    const speciesResponse = await server.inject({
      method: 'POST',
      url: '/submission-02-species',
      headers: { cookie: sessions.get(session) },
      payload: { species: 'Sheep' }
    })
    track(session, speciesResponse)

    globalThis.fetch.mockClear()
    const response = await get(session)

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Jane Smith')
    expect(response.payload).toContain('1 Farm Lane, Village, Northshire, AB1 2CD')
    expect(response.payload).toContain('48/234/2348')
    expect(response.payload).not.toContain('Green Farm')
    expect(response.payload).not.toContain('Farm name')
    expect(globalThis.fetch).not.toHaveBeenCalledWith('http://localhost:3200/GetClients')
  })

  test('AC2: loads options from the backend using the saved speciesId and renders them for the species', async () => {
    const selection = await selectSpecies('Sheep')
    const response = await get(selection)

    expect(response.statusCode).toBe(200)
    expect(globalThis.fetch).toHaveBeenCalledWith('http://localhost:3200/GetAnimalDetails?speciesId=2')
    expect(response.payload).toContain('2. Animal details')
    expect(response.payload).toContain('href="/submission-02-species" class="govuk-back-link"')
    expect(response.payload).toContain('href="/submission-02-species"')
    expect(response.payload).toContain('href="/assets/css/accessible-autocomplete.min.css"')
    expect(response.payload).toContain('<script type="module" src="/assets/js/all.js"></script>')
    expect(response.payload).toContain('class="govuk-section-break govuk-section-break--m govuk-section-break--visible"')
    expect(response.payload).toContain('<h2 class="govuk-heading-m">Please note</h2>')
    expect(response.payload).toContain('class="govuk-body-l">If you don’t enter any information for more than 2 hours')
    for (const label of ['Lamb', 'Adult', 'Meat', 'Wool', 'Outdoor', 'Texel', 'Ewe', 'Ram', 'accredited organic', 'In transition', 'Number of animals']) {
      expect(response.payload).toContain(label)
    }
  })

  test('AC2: shows only the fields and options the species supports', async () => {
    const selection = await selectSpecies('Goat')
    const response = await get(selection)

    expect(response.payload).toContain('Kid')
    expect(response.payload).toContain('Milk')
    expect(response.payload).not.toContain('Lamb')
    expect(response.payload).not.toContain('Where are they kept')
    expect(response.payload).not.toContain('Breed')
    expect(response.payload).not.toContain('Sex (optional)')
    expect(response.payload).not.toContain('accredited organic')
  })

  test('AC3/AC5: optional fields can be left blank', async () => {
    const selection = await selectSpecies('Sheep')
    const response = await post(selection, { ageCategory: 'lamb', purpose: 'meat', numberOfAnimals: '1' })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/submission-03-clinical-history')
    expect(saved(await get(selection))).toEqual({
      speciesId: '2',
      species: 'Sheep',
      numberOfAnimals: 1,
      ageCategory: 'lamb',
      purpose: 'meat'
    })
    const saveRequest = globalThis.fetch.mock.calls
      .filter(([requestUrl]) => requestUrl === 'http://localhost:3200/drafts')
      .at(-1)
    expect(JSON.parse(saveRequest[1].body)).toMatchObject({
      lastSavedPage: 'animalDetails',
      formData: {
        animalDetails: {
          speciesId: '2',
          species: 'Sheep',
          numberOfAnimals: 1,
          ageCategory: 'lamb',
          purpose: 'meat'
        }
      }
    })
  })

  test('requires age category and purpose when the species offers them', async () => {
    const selection = await selectSpecies('Sheep')
    const response = await post(selection, {})

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('Select the age category')
    expect(response.payload).toContain('Select the purpose')
  })

  test('does not require age category or purpose when the species has none', async () => {
    detailsResponses[2] = { speciesId: '2' }
    const selection = await selectSpecies('Sheep')

    expect((await post(selection, {})).statusCode).toBe(302)
  })

  test('renders optional age detail fields and age indicators', async () => {
    const response = await get(await selectSpecies('Sheep'))

    expect(response.payload).toContain('Age detail (optional)')
    expect(response.payload).toContain('name="age"')
    expect(response.payload).toContain('Age Indicator')
    expect(response.payload).toContain('name="ageIndicator"')
    expect(response.payload).toContain('Days')
    expect(response.payload).toContain('Is this an estimate?')
    expect(response.payload).toContain('data-age-detail-excluded="true"')
  })

  test.each([
    ['unknown', 'Unknown'],
    ['does-not-apply', "Doesn't Apply"]
  ])('hides age detail when age category is %s', async (ageCategory) => {
    const selection = await selectSpecies('Sheep')
    const response = await post(selection, { ageCategory })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toMatch(/id="age-detail" hidden/)
  })

  test('persists and restores age detail when an age category applies', async () => {
    const selection = await selectSpecies('Sheep')
    const response = await post(selection, {
      ageCategory: 'lamb',
      purpose: 'meat',
      age: '3',
      ageIndicator: 'MONTHS',
      isEstimate: 'true'
    })

    expect(response.statusCode).toBe(302)
    const revisit = await get(selection)
    expect(saved(revisit).ageDetail).toEqual({ value: 3, unit: 'MONTHS', isEstimate: true })
    expect(revisit.payload).toContain('value="3"')
    expect(revisit.payload).toMatch(/value="MONTHS"\s+selected/)
    expect(revisit.payload).toMatch(/value="true"\s+checked/)
  })

  test('does not save age detail for Unknown or Does not Apply categories', async () => {
    const selection = await selectSpecies('Sheep')
    await post(selection, {
      ageCategory: 'unknown',
      purpose: 'meat',
      age: '3',
      ageIndicator: 'MONTHS',
      isEstimate: 'true'
    })

    expect(saved(await get(selection))).not.toHaveProperty('ageDetail')
  })

  test('persists chosen values and restores them on return', async () => {
    const selection = await selectSpecies('Sheep')
    const response = await post(selection, {
      ageCategory: 'lamb',
      purpose: 'meat',
      keepingType: 'outdoor',
      breed: 'texel',
      sex: 'ewe',
      organicAccreditation: 'in-transition',
      numberOfAnimals: '3',
      animalId1: ' UK123 ',
      animalId2: '',
      animalId3: 'UK125',
      animalId4: 'ignored'
    })
    expect(response.statusCode).toBe(302)

    const revisit = await get(selection)
    expect(saved(revisit)).toEqual({
      speciesId: '2',
      species: 'Sheep',
      numberOfAnimals: 3,
      animalIds: ['UK123', '', 'UK125'],
      ageCategory: 'lamb',
      purpose: 'meat',
      keepingType: 'outdoor',
      breed: 'texel',
      sex: 'ewe',
      organicAccreditation: 'in-transition'
    })
    expect(revisit.payload).toMatch(/value="lamb"\s+checked/)
    expect(revisit.payload).toMatch(/value="meat"\s+checked/)
    expect(revisit.payload).toMatch(/value="in-transition"\s+checked/)
    expect(revisit.payload).toMatch(/value="3"\s+selected/)
    expect(revisit.payload).toContain('value="UK125"')
  })

  test.each([
    [{ ageCategory: 'foal', purpose: 'meat' }, 'Select a valid age category'],
    [{ ageCategory: 'lamb', purpose: 'racing' }, 'Select a valid purpose'],
    [{ ageCategory: 'lamb', purpose: 'meat', keepingType: 'indoor' }, 'Select a valid option for where the animals are kept'],
    [{ ageCategory: 'lamb', purpose: 'meat', breed: 'unknown' }, 'Select a valid breed'],
    [{ ageCategory: 'lamb', purpose: 'meat', sex: 'gelding' }, 'Select a valid sex'],
    [{ ageCategory: 'lamb', purpose: 'meat', age: '-1', ageIndicator: 'DAYS' }, 'Enter an age of 0 or more'],
    [{ ageCategory: 'lamb', purpose: 'meat', age: '3', ageIndicator: 'invalid' }, 'Select a valid age indicator'],
    [{ ageCategory: 'lamb', purpose: 'meat', organicAccreditation: 'maybe' }, 'Select a valid option for organic accreditation'],
    [{ ageCategory: 'lamb', purpose: 'meat', numberOfAnimals: '11' }, 'Select a number of animals from 1 to 10'],
    [{ ageCategory: 'lamb', purpose: 'meat', numberOfAnimals: 'x' }, 'Select a number of animals from 1 to 10'],
    [{ ageCategory: 'lamb', purpose: 'meat', animalId1: 'x'.repeat(51) }, 'Animal 1 ID must be 50 characters or fewer']
  ])('rejects invalid input %j', async (payload, message) => {
    const selection = await selectSpecies('Sheep')
    const response = await post(selection, payload)

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('There is a problem')
    expect(response.payload).toContain(message)
  })

  test('does not accept organic accreditation for a species where it does not apply', async () => {
    const selection = await selectSpecies('Goat')
    const response = await post(selection, { ageCategory: 'kid', purpose: 'milk', organicAccreditation: 'yes' })

    expect(response.statusCode).toBe(400)
  })

  test('does not advance when the backend cannot save the draft', async () => {
    const selection = await selectSpecies('Sheep')
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const original = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation(async (requestUrl, options) => {
      if (requestUrl === 'http://localhost:3200/drafts') {
        return new Response('Unavailable', { status: 502 })
      }
      return original(requestUrl, options)
    })

    const response = await post(selection, { ageCategory: 'lamb', purpose: 'meat' })

    expect(response.statusCode).toBe(502)
    expect(response.headers.location).toBeUndefined()
    expect(response.payload).toContain('We could not save your draft')
    expect(console.error).toHaveBeenCalledWith(
      'Error saving submission draft:',
      'Saving draft failed with status 502'
    )
  })

  test('keeps submitted values and does not save when validation fails', async () => {
    const selection = await selectSpecies('Sheep')
    await post(selection, { purpose: 'meat', ageCategory: 'lamb' })
    const response = await post(selection, { purpose: 'wool', ageCategory: 'foal' })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toMatch(/value="wool"\s+checked/)
    expect(saved(await get(selection)).purpose).toBe('meat')
  })

  test('discards species-dependent answers when the species changes', async () => {
    const selection = await selectSpecies('Sheep')
    await post(selection, { purpose: 'meat', ageCategory: 'lamb', sex: 'ewe' })
    track(selection, await server.inject({
      method: 'POST',
      url: '/submission-02-species',
      payload: { species: 'Goat' },
      headers: { cookie: sessions.get(selection) }
    }))

    expect(saved(await get(selection))).toEqual({ speciesId: '4', species: 'Goat' })
  })

  test('shows an error and does not save when animal details cannot be loaded', async () => {
    const selection = await selectSpecies('Sheep')
    jest.spyOn(console, 'error').mockImplementation(() => {})
    detailsResponses = {}
    globalThis.fetch.mockImplementation(async () => new Response('{}', { status: 500 }))

    const page = await get(selection)
    expect(page.statusCode).toBe(502)
    expect(page.payload).toContain('could not be loaded')
    expect(page.payload).not.toMatch(/<form(?![^>]*app-sign-out)/)
    expect(console.error).toHaveBeenCalledWith(
      'Error loading animal details:',
      'GetAnimalDetails failed with status 500'
    )

    const submit = await post(selection, { purpose: 'meat' })
    expect(submit.statusCode).toBe(502)
  })

  test('shows an explicit error when client details cannot be loaded', async () => {
    const selection = await selectSpecies('Sheep')
    jest.spyOn(console, 'error').mockImplementation(() => {})
    globalThis.fetch.mockImplementation(async (requestUrl) => {
      if (requestUrl === 'http://localhost:3200/GetAnimalDetails?speciesId=2') {
        return new Response(JSON.stringify(sheepDetails), { status: 200 })
      }
      return new Response('{}', { status: 500 })
    })

    const response = await get(selection)

    expect(response.statusCode).toBe(502)
    expect(response.payload).toContain('Client details could not be loaded')
    expect(response.payload).toContain('Client details unavailable')
    expect(response.payload).not.toContain('No client name set')
    expect(response.payload).toContain('<form')
    expect(console.error).toHaveBeenCalledWith(
      'Error loading client summary:',
      expect.any(String)
    )
  })

  test('treats a response without option lists as having no optional fields', async () => {
    detailsResponses[2] = { speciesId: '2' }
    const selection = await selectSpecies('Sheep')
    const response = await get(selection)

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Continue')
    expect(response.payload).not.toContain('Age category')
  })
})
