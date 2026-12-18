import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals'
import createBackendServer from '../../src/app.js'
import createSubmissionServer from '../../../adts-submissions-service/src/app.js'
import { loadConfig } from '../../../adts-submissions-service/src/config.js'

describe('Backend to Submission Service integration', () => {
  let backendServer
  let submissionServer
  let limsClient
  let fetchSpy
  let originalFetch
  let originalPort
  let originalServiceUrl
  let originalMockSubject
  let validDraft

  beforeAll(async () => {
    originalPort = process.env.PORT
    originalServiceUrl = process.env.SUBMISSIONS_SERVICE_URL
    originalMockSubject = process.env.AUTH_MOCK_SUBJECT
    originalFetch = globalThis.fetch
    process.env.PORT = '0'
    process.env.AUTH_MOCK_SUBJECT = 'mock-user'

    const config = loadConfig({
      LIMS_BASE_URL: 'https://lims.example.test',
      LIMS_PREFIX: 'api',
      LIMS_TIMEOUT_MS: '1000'
    })

    validDraft = (overrides = {}) => ({
      draftSubmissionId: null,
      submissionType: 'DIAG',
      pvsId: 'UNTRUSTED',
      clientName: 'Synthetic Client',
      clientFarm: 'Sample Farm',
      clientAddress: 'Main Road, Sampleton',
      clientPostcode: 'AA1 1AA',
      clientCounty: 'Test County',
      clientSubCounty: null,
      clientCPHH: '00-000-0000',
      clinician: 'Test Vet',
      resultsReadyConfirmationEmail: '',
      resultsReadyConfirmationPhoneNumber: '',
      areAnimalsAtFarmAddress: true,
      animalCPHH: '',
      animalFarm: '',
      animalAddress: '',
      animalPostcode: '',
      animalCounty: '',
      animalSubCounty: '',
      animalSpeciesId: 'CATTLE',
      animalBreedId: 'BREED-1',
      animals: [{ id: 0, name: '001' }],
      animalSexId: 'MALE',
      animalAgeId: 'ADULT',
      ageDetail: '3',
      ageIndicator: 'YEARS',
      ageIsEstimate: false,
      animalOrganicId: '',
      animalPurposeId: 'SUCKLER',
      animalHousingId: 'OUTDOOR',
      dateSamplesTaken: '28/10/2026',
      previousSubmissionId: '',
      previousSubmissionContactByPhone: false,
      previousSubmissionContactByAphaFarmVisit: false,
      herdTotal: '100',
      herdBreedingTotal: '100',
      herdAffectedTotal: '2',
      herdAffectedIncDead: '2',
      herdDeadTotal: '0',
      clinicalSign1Id: 'MALAISE',
      clinicalSign2Id: '',
      clinicalSign3Id: '',
      clinicalSignDurationId: '0_3',
      clinicalHistory: 'Synthetic clinical history',
      products: [{
        productId: 'PC0203',
        productType: 'TEST',
        isFOP: false,
        isSOP: false,
        animalSamples: [{ animalId: 0, animalName: '001', sampleId: 'S-001', poolGroup: null }],
        sampleTypes: [{ packageProductId: '', sampleType: 'SERUM' }],
        options: []
      }],
      samplesWillSendToSeparateAddresses: false,
      canUseSurveillance: false,
      cancelSubmission: null,
      masterSubmissionId: null,
      linkedFirstOfPairSubmissionId: null,
      sendersReference: 'SYNTHETIC-REF',
      ...overrides
    })
    limsClient = {
      request: jest.fn()
    }

    submissionServer = await createSubmissionServer({ config, limsClient })
    await submissionServer.start()
    process.env.SUBMISSIONS_SERVICE_URL = `http://127.0.0.1:${submissionServer.listener.address().port}`

    const docClient = {
      send: jest.fn().mockResolvedValue({
        Item: { PK: 'mock-user', limsId: 'PVS001' }
      })
    }
    backendServer = await createBackendServer({ docClient })
  })

  beforeEach(() => {
    limsClient.request.mockReset()
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation((...args) => originalFetch(...args))
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await backendServer?.stop()
    await submissionServer?.stop()
    jest.restoreAllMocks()

    if (originalPort === undefined) {
      delete process.env.PORT
    } else {
      process.env.PORT = originalPort
    }

    if (originalServiceUrl === undefined) {
      delete process.env.SUBMISSIONS_SERVICE_URL
    } else {
      process.env.SUBMISSIONS_SERVICE_URL = originalServiceUrl
    }

    if (originalMockSubject === undefined) {
      delete process.env.AUTH_MOCK_SUBJECT
    } else {
      process.env.AUTH_MOCK_SUBJECT = originalMockSubject
    }
  })

  test('routes product search through the Submission Service to LIMS without LIMS credentials in Backend request', async () => {
    const products = [{ productId: 'PC0203', name: 'Synthetic product', price: 1 }]
    limsClient.request.mockResolvedValue(new Response(JSON.stringify(products), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    }))

    const response = await backendServer.inject({
      method: 'GET',
      url: '/v1/products?filter=mastitis&species=CATTLE'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual([{ productId: 'PC0203', name: 'Synthetic product', price: 1 }])
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(String(fetchSpy.mock.calls[0][0])).toBe(`${process.env.SUBMISSIONS_SERVICE_URL}/v1/products?filter=mastitis&species=CATTLE`)
    expect(fetchSpy.mock.calls[0][1]?.headers?.authorization).toBeUndefined()
    expect(limsClient.request).toHaveBeenCalledTimes(1)
    expect(limsClient.request).toHaveBeenCalledWith('general/getProducts', {
      method: 'GET',
      query: { filter: 'mastitis', species: 'CATTLE' }
    })
  })

  test('routes client-scoped submission reference lookup through the Submission Service to LIMS', async () => {
    const submissions = [
      { submissionId: 'SUB-1', clientName: 'Acme Farm', clientFarm: 'North Field' },
      { submissionId: 'SUB-2', clientName: 'Acme Farm', clientFarm: 'South Field' },
      { submissionId: 'SUB-3', clientName: 'Other Farm', clientFarm: 'North Field' },
      { submissionId: 'SUB-1', clientName: 'Acme Farm', clientFarm: 'North Field' },
      { draftSubmissionId: 'DRAFT-1', clientName: 'Acme Farm', clientFarm: 'North Field' }
    ]
    limsClient.request.mockResolvedValue(new Response(JSON.stringify(submissions), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    }))

    const response = await backendServer.inject({
      method: 'GET',
      url: '/submission-references?clientId=C-456&clientName=Acme%20Farm&clientFarm=North%20Field'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual(['SUB-1'])
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      `${process.env.SUBMISSIONS_SERVICE_URL}/v1/submissions?pvsId=PVS001&clientId=C-456`
    )
    expect(fetchSpy.mock.calls[0][1]?.headers?.authorization).toBeUndefined()
    expect(limsClient.request).toHaveBeenCalledTimes(1)
    expect(limsClient.request).toHaveBeenCalledWith('submissions/getSubmissions', {
      method: 'GET',
      query: { pvsid: 'PVS001', clientId: 'C-456' }
    })
  })

  test('creates then updates a draft through the Backend, Submission Service, and LIMS boundary', async () => {
    limsClient.request.mockImplementation(() => new Response(
      JSON.stringify({ draftSubmissionId: 'DRAFT-101' }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    ))

    const createResponse = await backendServer.inject({
      method: 'POST',
      url: '/drafts',
      payload: validDraft()
    })
    const updateResponse = await backendServer.inject({
      method: 'POST',
      url: '/drafts',
      payload: validDraft({ draftSubmissionId: 'DRAFT-101', clientName: 'Updated Client' })
    })

    expect(createResponse.statusCode).toBe(201)
    expect(createResponse.result).toEqual({ draftId: 'DRAFT-101' })
    expect(updateResponse.statusCode).toBe(200)
    expect(updateResponse.result).toEqual({ draftId: 'DRAFT-101' })
    expect(fetchSpy.mock.calls.map(([url, options]) => [
      String(url).replace(process.env.SUBMISSIONS_SERVICE_URL, ''),
      options.method
    ])).toEqual([
      ['/v1/drafts', 'POST'],
      ['/v1/drafts/DRAFT-101', 'PUT']
    ])
    expect(limsClient.request).toHaveBeenCalledTimes(2)
    expect(limsClient.request.mock.calls.map(([path, options]) => [
      path,
      options.method,
      options.body.draftSubmissionId,
      options.body.pvsId,
      options.body.clientName
    ])).toEqual([
      ['submissions/createUpdateDraftSubmission', 'POST', null, 'PVS001', 'Synthetic Client'],
      ['submissions/createUpdateDraftSubmission', 'POST', 'DRAFT-101', 'PVS001', 'Updated Client']
    ])
  })
})
