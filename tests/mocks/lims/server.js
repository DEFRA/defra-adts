import { createServer } from 'node:http'

const port = Number(process.env.PORT ?? 8500)
const host = process.env.HOST ?? '127.0.0.1'
const configuredPrefix = (process.env.LIMS_MOCK_PREFIX ?? '/LIMSRestAPi/').replace(/^\/+|\/+$/g, '')
const failureEndpoint = process.env.LIMS_MOCK_FAILURE_ENDPOINT
const failureMode = process.env.LIMS_MOCK_FAILURE_MODE
const failureDelayMs = Number(process.env.LIMS_MOCK_DELAY_MS ?? 0)

let nextDraftId = 100
let nextSubmissionId = 1
const drafts = new Map()
const submissions = new Map()
const requests = []

const respiratoryBloodSamples = [
  { sampleId: 'CLOTTED_BLOOD', sampleName: 'Clotted Blood', testSampleName: 'Clotted blood', isPooled: false, maxPool: 0, isPairable: false },
  { sampleId: 'SERUM', sampleName: 'Serum', testSampleName: 'Serum', isPooled: false, maxPool: 0, isPairable: false }
]

const products = [
  {
    productId: 'PC0203',
    name: 'Synthetic mastitis test',
    price: 12.5,
    species: ['CATTLE'],
    productType: 'TEST',
    type: 'TEST',
    accredited: true,
    isFOP: false,
    isSOP: false,
    sampleTypes: [{ sampleId: 'SERUM', sampleName: 'Serum', testSampleName: 'Serum', isPooled: false, maxPool: 0, isPairable: false }],
    options: []
  },
  {
    productId: 'PC0384',
    name: 'Bov.Resp.Dis. Serol. Package A',
    species: ['CATTLE'],
    productType: 'Package',
    type: 'PACKAGE',
    isFOP: false,
    isSOP: false,
    sampleTypes: [
      { sampleId: 'CLOTTED_BLOOD', sampleName: 'Clotted Blood', testSampleName: 'Clotted Blood', isPooled: false, maxPool: 0, isPairable: true }
    ],
    sampleDescription: 'Blood - paired, clotted',
    description: 'Bovine respiratory disease serology package A',
    furtherInformation: 'Paired acute and convalescent sera collected 2-3 weeks apart. Ensure blood tubes are fully filled. Individual components may be selected. An IBR gE-deleted iELISA is also available (TC0860).',
    clinicalSigns: [{
      clinicalSign: 'Respiratory',
      ageCategory: 'All',
      conditionCause: 'IBR, RSV, PI3, BVD'
    }],
    constituentTests: [
      {
        productId: 'TC0367',
        name: 'Infectious bovine rhinotracheitis - for use when a quantitative result is required eg diagnosis',
        price: 7.5,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: respiratoryBloodSamples,
        productType: 'iELISA',
        type: 'TEST',
        accredited: true
      },
      {
        productId: 'TC0379',
        name: 'ELISA for RSV Ab',
        price: 11.3,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: respiratoryBloodSamples,
        productType: 'ELISA',
        type: 'TEST',
        accredited: false
      },
      {
        productId: 'TC0376',
        name: 'ELISA for PI3 Ab',
        price: 11.6,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: respiratoryBloodSamples,
        productType: 'ELISA',
        type: 'TEST',
        accredited: false
      },
      {
        productId: 'TC0390-2',
        name: 'ELISA for bovine virus diarrhoea/mucosal disease Ab (IDEXX)',
        price: 4.6,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: [
          ...respiratoryBloodSamples,
          { sampleId: 'PLASMA_HEPARINISED', sampleName: 'Plasma Heparinised', testSampleName: 'Plasma Heparinised', isPooled: false, maxPool: 0, isPairable: false }
        ],
        productType: 'ELISA',
        type: 'TEST',
        accredited: false
      }
    ],
    searchTerms: ['respiratory', 'respiratory illness', 'IBR', 'RSV', 'PI3', 'P13', 'BVD'],
    options: []
  },
  {
    productId: 'PC0385',
    name: 'Bov.Resp.Dis. Serol. Package B',
    price: 76.2,
    species: ['CATTLE'],
    productType: 'Package',
    type: 'PACKAGE',
    accredited: false,
    maximumTurnaround: 10,
    averageTurnaround: 10,
    isFOP: false,
    isSOP: false,
    sampleTypes: [
      { sampleId: 'CLOTTED_BLOOD', sampleName: 'Clotted Blood', testSampleName: 'Clotted Blood', isPooled: false, maxPool: 0, isPairable: true },
      { sampleId: 'SERUM', sampleName: 'Serum', testSampleName: 'Serum', isPooled: false, maxPool: 0, isPairable: true }
    ],
    sampleDescription: 'Blood - paired, clotted',
    description: 'Bovine respiratory disease serology package B',
    furtherInformation: 'Paired acute and convalescent sera collected 2-3 weeks apart. Ensure blood tubes are fully filled. Individual components may be selected. An IBR gE-deleted iELISA is also available (TC0860).',
    clinicalSigns: [{
      clinicalSign: 'Respiratory',
      ageCategory: 'All',
      conditionCause: 'IBR, RSV, PI3, BVD, Mycoplasma bovis and Histophilus somni (Serology)'
    }],
    constituentTests: [
      {
        productId: 'TC0367',
        name: 'Infectious bovine rhinotracheitis - for use when a quantitative result is required eg diagnosis',
        price: 7.5,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: respiratoryBloodSamples,
        productType: 'iELISA',
        type: 'TEST',
        accredited: true
      },
      {
        productId: 'TC0379',
        name: 'ELISA for RSV Ab',
        price: 11.3,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: respiratoryBloodSamples,
        productType: 'ELISA',
        type: 'TEST',
        accredited: false
      },
      {
        productId: 'TC0376',
        name: 'ELISA for PI3 Ab',
        price: 11.6,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: respiratoryBloodSamples,
        productType: 'ELISA',
        type: 'TEST',
        accredited: false
      },
      {
        productId: 'TC0390-2',
        name: 'ELISA for bovine virus diarrhoea/mucosal disease Ab (IDEXX)',
        price: 4.6,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: [
          ...respiratoryBloodSamples,
          { sampleId: 'PLASMA_HEPARINISED', sampleName: 'Plasma Heparinised', testSampleName: 'Plasma Heparinised', isPooled: false, maxPool: 0, isPairable: false }
        ],
        productType: 'ELISA',
        type: 'TEST',
        accredited: false
      },
      {
        productId: 'TC0364',
        name: 'CFT for Histophilus somni (H. somnus) Ab',
        price: 38.3,
        maximumTurnaround: 10,
        averageTurnaround: 10,
        species: ['CATTLE'],
        sampleTypes: respiratoryBloodSamples,
        productType: 'CFT',
        type: 'TEST',
        accredited: true
      },
      {
        productId: 'TC0400',
        name: 'Mycoplasma bovis ELISA',
        price: 9.2,
        maximumTurnaround: 7,
        averageTurnaround: 7,
        species: ['CATTLE'],
        sampleTypes: respiratoryBloodSamples,
        productType: 'ELISA',
        type: 'TEST',
        accredited: true
      }
    ],
    searchTerms: [
      'respiratory',
      'respiratory illness',
      'IBR',
      'RSV',
      'PI3',
      'P13',
      'BVD',
      'Mycoplasma bovis',
      'Histophilus somni'
    ],
    options: []
  },
  {
    productId: 'TC0101',
    name: 'Primary bacterial culture and presumptive identification',
    price: 20.7,
    species: ['ALL'],
    productType: 'Culture',
    type: 'Culture',
    accredited: true,
    maximumTurnaround: 7,
    averageTurnaround: 7,
    isFOP: false,
    isSOP: false,
    sampleTypes: [
      { sampleId: 'FAECES', sampleName: 'Faeces', testSampleName: 'Faeces', isPooled: false, maxPool: 0, isPairable: false },
      { sampleId: 'SWAB', sampleName: 'Swab', testSampleName: 'Swab', isPooled: false, maxPool: 0, isPairable: false },
      { sampleId: 'TISSUE', sampleName: 'Tissue', testSampleName: 'Tissue', isPooled: false, maxPool: 0, isPairable: false },
      { sampleId: 'TISSUE_UNSPECIFIED', sampleName: 'Tissue Unspecified', testSampleName: 'Tissue Unspecified', isPooled: false, maxPool: 0, isPairable: false }
    ],
    clinicalSigns: [{
      clinicalSign: 'Respiratory',
      ageCategory: 'All',
      conditionCause: 'Most bacterial causes of calf pneumonia'
    }],
    searchTerms: [
      'respiratory',
      'respiratory illness',
      'calf pneumonia',
      'bacterial causes'
    ],
    options: []
  }
]

const clients = [
  {
    clientId: 'client-001',
    name: 'Example Farm',
    farm: 'North Field',
    address: '1 Test Lane, Teston',
    subCounty: '',
    county: 'DORS',
    postcode: 'ZZ1 1ZZ',
    cphh: '12/345/6789'
  },
  { clientId: 42, name: 'Second Example Farm' }
]

const pvs = {
  pvsId: 'PVS001',
  pvsName: 'E2E Veterinary Practice',
  pvsAddress1: '1 Test Street',
  pvsAddress2: 'Testville',
  pvsAddress3: 'Test County',
  pvsAddress4: '',
  pvsPostcode: 'AA1 1AA'
}

const releasedResults = {
  Sections: [],
  SampleComments: [],
  VioComment: '',
  WorkInProgress: [],
  Charges: [],
  samples: []
}

const pdfBase64 = Buffer.from('%PDF-1.4\n% Synthetic LIMS mock report\n%%EOF').toString('base64')

const sendJson = (response, statusCode, payload) => {
  response.writeHead(statusCode, { 'content-type': 'application/json' })
  response.end(JSON.stringify(payload))
}

const readJson = async (request) => {
  const chunks = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > 2 * 1024 * 1024) {
      throw new Error('Request body exceeds mock limit')
    }
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

// The LIMS status is displayed independently from results availability and sample alerts.
const sampleRecord = (overrides) => ({
  draftSubmissionId: '',
  submissionId: '',
  status: 'Submitted',
  submissionType: 'Test',
  animalSpeciesId: 'CATTLE',
  clientName: 'Example Farm',
  clientFarm: 'North Field',
  clinician: 'Example Vet',
  submittedDate: '2026-11-20T09:00:00.000Z',
  changedStatusDate: '2026-11-21T09:00:00.000Z',
  samplesOverdue: false,
  resultsAvailable: false,
  isDigital: true,
  numberSamples: 3,
  products: [{ productId: 'PC0203', name: 'Synthetic mastitis test', productType: 'TEST' }],
  ...overrides
})

// Varied client, clinician, species and date combinations for exercising search and filtering.
const variedSubmissions = () => {
  const rows = [
    ['900006', 'Hillside Dairy Ltd', 'Hillside Farm', 'Dr Alice Hartley', '2026-01-12', {}],
    ['900007', 'Hillside Dairy Ltd', 'Hillside Farm', 'Dr Alice Hartley', '2026-03-04', { resultsAvailable: true, animalSpeciesId: 'CATTLE' }],
    ['900008', 'Willow Brook Livestock', 'Willow Brook', 'Dr Ben Okafor', '2026-02-18', { isDigital: false, animalSpeciesId: 'SHEEP', numberSamples: 10 }],
    ['900009', 'Willow Brook Livestock', 'Willow Brook', 'Dr Ben Okafor', '2026-04-22', { samplesOverdue: true, animalSpeciesId: 'SHEEP', numberSamples: 6 }],
    ['900010', 'Oakfield Estates', 'Oakfield Home Farm', 'Dr Catherine Moss', '2026-05-09', { status: 'Cancelled', animalSpeciesId: 'PIGS' }],
    ['900011', 'Oakfield Estates', 'Oakfield Home Farm', 'Dr Catherine Moss', '2026-06-30', { animalSpeciesId: 'PIGS', numberSamples: 8 }],
    ['900012', 'Second Example Farm', '', 'Dr Dev Patel', '2026-07-15', { isDigital: false, numberSamples: 1 }],
    ['900013', 'Second Example Farm', '', 'Dr Dev Patel', '2026-08-01', { resultsAvailable: true, numberSamples: 12 }],
    ['900014', 'Example Farm', 'South Field', 'Dr Eleanor Whitfield', '2026-08-19', { animalSpeciesId: 'GOATS', numberSamples: 4 }],
    ['900015', 'Example Farm', 'South Field', 'Dr Eleanor Whitfield', '2026-09-03', { samplesOverdue: true }],
    ['900016', 'Brambleton Poultry', 'Brambleton Sheds', 'Dr Frank O\'Neill', '2026-09-21', { animalSpeciesId: 'POULTRY', numberSamples: 20 }],
    ['900017', 'Brambleton Poultry', 'Brambleton Sheds', 'Dr Frank O\'Neill', '2026-10-05', { isDigital: false, animalSpeciesId: 'POULTRY', numberSamples: 15 }],
    ['900018', 'Castle Rise Stud', 'Castle Rise', 'Dr Grace Lindqvist', '2026-10-17', { animalSpeciesId: 'HORSES', numberSamples: 2 }],
    ['900019', 'Castle Rise Stud', 'Castle Rise', 'Dr Grace Lindqvist', '2026-10-28', { status: 'Cancelled', animalSpeciesId: 'HORSES' }],
    ['900020', 'Hillside Dairy Ltd', 'Hillside Farm', 'Dr Ben Okafor', '2026-11-08', { resultsAvailable: true }],
    ['900021', 'Oakfield Estates', 'Oakfield Home Farm', 'Dr Alice Hartley', '2026-11-14', {}],
    ['900022', 'Willow Brook Livestock', 'Willow Brook', 'Dr Dev Patel', '2026-11-27', { isDigital: false }]
  ]
  return rows.map(([id, clientName, clientFarm, clinician, date, overrides]) =>
    sampleRecord({
      submissionId: `VI-26-${id}`,
      clientName,
      clientFarm,
      clinician,
      submittedDate: `${date}T09:00:00.000Z`,
      changedStatusDate: `${date}T15:00:00.000Z`,
      ...overrides
    })
  )
}

const seedSubmissions = () => {
  const seeded = [
    sampleRecord({ submissionId: 'VI-26-900001', status: 'In Progress', isDigital: false }), // In progress, results unavailable
    sampleRecord({ submissionId: 'VI-26-900002' }), // Submitted
    sampleRecord({ submissionId: 'VI-26-900003', status: 'Cancelled' }),
    sampleRecord({ submissionId: 'VI-26-900004', samplesOverdue: true }),
    sampleRecord({ submissionId: 'VI-26-900005', status: 'tests_complete', resultsAvailable: true }),
    sampleRecord({ submissionId: 'VI-26-900023', status: 'In Progress', isDigital: false, resultsAvailable: true }),
    ...variedSubmissions()
  ]
  for (const record of seeded) {
    submissions.set(record.submissionId, record)
  }
}

const resetState = () => {
  nextDraftId = 100
  nextSubmissionId = 1
  drafts.clear()
  submissions.clear()
  requests.length = 0
  seedSubmissions()
}

// Drafts only hold product IDs, so list rows resolve the display details from the catalogue as LIMS does.
const toListProduct = ({ productId, name, productType, animalSamples = [], sampleTypes = [] }) => {
  const catalogProduct = products.find((product) => product.productId === productId)
  const selectedSampleType = animalSamples.length > 0 || sampleTypes.length === 1
    ? sampleTypes[0]?.sampleType
    : undefined
  const sampleType = catalogProduct?.sampleTypes
    ?.find(({ sampleId }) => sampleId === selectedSampleType)?.sampleName ?? selectedSampleType

  return {
    productId,
    name: name || catalogProduct?.name || '',
    productType: productType || catalogProduct?.productType || '',
    ...(sampleType && { sampleType })
  }
}

seedSubmissions()

const findFailure = async (endpoint, response) => {
  if (!failureEndpoint || failureEndpoint !== endpoint || !failureMode) {
    return false
  }

  if (failureMode === 'delay') {
    await new Promise((resolve) => setTimeout(resolve, failureDelayMs || 3000))
    return false
  }
  if (failureMode === 'http-500') {
    sendJson(response, 500, { message: 'Synthetic LIMS failure' })
    return true
  }
  if (failureMode === 'http-503') {
    sendJson(response, 503, { message: 'Synthetic LIMS unavailable' })
    return true
  }
  if (failureMode === 'business-error') {
    sendJson(response, 200, {
      hasErrors: true,
      errorMessages: ['Synthetic LIMS business rejection']
    })
    return true
  }
  if (failureMode === 'invalid-json') {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end('{invalid-json')
    return true
  }
  return false
}

const handleGet = (endpoint, url, response) => {
  switch (endpoint) {
    case 'general/getpingOK':
      return sendJson(response, 200, true)
    case 'general/getProducts': {
      const filter = url.searchParams.get('filter')?.toLowerCase() ?? ''
      const species = url.searchParams.get('species')
      const matches = products.filter((product) =>
        (!filter ||
          product.name.toLowerCase().includes(filter) ||
          product.productId.toLowerCase() === filter ||
          product.searchTerms?.some((term) => term.toLowerCase().includes(filter))) &&
        (!species || product.species.includes(species) || product.species.includes('ALL'))
      )
      return sendJson(response, 200, matches)
    }
    case 'general/getClients': {
      requests.push({
        pvsId: url.searchParams.get('pvsId') ?? '',
        filter: url.searchParams.get('filter') ?? ''
      })
      if (url.searchParams.get('pvsId') !== pvs.pvsId) {
        return sendJson(response, 200, [])
      }
      const filter = url.searchParams.get('filter')?.toLowerCase() ?? ''
      return sendJson(response, 200, clients.filter((client) => !filter || client.name.toLowerCase().includes(filter)))
    }
    case 'general/getPVS':
      return sendJson(response, 200, { ...pvs, pvsId: url.searchParams.get('pvsId') ?? pvs.pvsId })
    case 'submissions/getSubmissionIdList': {
      const pvsid = url.searchParams.get('pvsid')
      if (!pvsid) return sendJson(response, 200, [])
      const filter = url.searchParams.get('filter') ?? ''
      const ids = [...submissions.keys(), ...drafts.keys()]
        .filter((id) => !filter || id.includes(filter))
        .map((submissionId) => ({ submissionId }))
      return sendJson(response, 200, ids)
    }
    case 'submissions/getSubmissions': {
      const pvsid = url.searchParams.get('pvsid')
      if (!pvsid) return sendJson(response, 200, [])
      const filter = url.searchParams.get('filter') ?? ''
      const records = [...submissions.values(), ...drafts.values()]
        .filter((item) => !filter || item.submissionId?.includes(filter) || item.draftSubmissionId?.includes(filter))
        .map((item) => ({
          draftSubmissionId: item.draftSubmissionId,
          submissionId: item.submissionId ?? '',
          status: item.status ?? 'Draft',
          type: item.submissionType,
          species: item.animalSpeciesId,
          clientName: item.clientName,
          clientFarm: item.clientFarm,
          clinician: item.clinician,
          submittedDate: item.submittedDate ?? null,
          changedStatusDate: item.changedStatusDate ?? item.submittedDate ?? null,
          isCancelable: item.status === 'Draft',
          samplesOverdue: item.samplesOverdue ?? false,
          resultsAvailable: item.resultsAvailable ?? false,
          isDigital: item.isDigital ?? true,
          numberSamples: item.numberSamples ?? (item.animals?.length || null),
          products: (item.products ?? []).map(toListProduct)
        }))
      return sendJson(response, 200, records)
    }
    case 'submissions/getSubmission': {
      const draft = drafts.get(url.searchParams.get('submissionId'))
      return draft ? sendJson(response, 200, draft) : sendJson(response, 404, { message: 'Draft not found' })
    }
    case 'submissions/viewSubmission': {
      const submission = submissions.get(url.searchParams.get('submissionId'))
      return submission ? sendJson(response, 200, submission) : sendJson(response, 404, { message: 'Submission not found' })
    }
    case 'submissions/getDeliveryAddresses':
      return sendJson(response, 200, {
        singleAddress: {
          address: { address1: 'Test Laboratory', address2: 'Test Road', address3: 'Test County, AA1 1AA', labPhone: '01234 567890', labEmail: 'lab@example.test', labId: 'LAB1', rmLicence: '' },
          tests: []
        },
        separateAddresses: []
      })
    case 'submissions/getLatestReleasedResults':
      return sendJson(response, 200, releasedResults)
    case 'submissions/getReleaseSummaryAndReport':
      return sendJson(response, 200, { LastReportString: pdfBase64 })
    case 'submissions':
      return sendJson(response, 200, { results: [], totalCount: 0 })
    default:
      return sendJson(response, 404, { message: 'Unknown mock LIMS endpoint' })
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${host}:${port}`)
  if (url.pathname === '/health') {
    return sendJson(response, 200, { status: 'UP' })
  }

  if (url.pathname === '/__admin/reset' && request.method === 'POST') {
    resetState()
    return sendJson(response, 200, { status: 'RESET' })
  }

  if (url.pathname === '/__requests' && request.method === 'GET') {
    return sendJson(response, 200, requests)
  }

  const prefixPath = `/${configuredPrefix}/`
  if (!url.pathname.startsWith(prefixPath)) {
    return sendJson(response, 404, { message: 'Unknown mock LIMS path' })
  }
  const endpoint = url.pathname.slice(prefixPath.length)

  if (await findFailure(endpoint, response)) {
    return
  }

  if (request.method === 'GET') {
    return handleGet(endpoint, url, response)
  }

  if (request.method === 'POST' && endpoint === 'submissions/createUpdateDraftSubmission') {
    let payload
    try {
      payload = await readJson(request)
    } catch {
      return sendJson(response, 400, { message: 'Invalid JSON draft payload' })
    }

    const draftSubmissionId = payload.draftSubmissionId || String(++nextDraftId)
    const now = new Date().toISOString()
    drafts.set(draftSubmissionId, {
      ...payload,
      draftSubmissionId,
      status: 'Draft',
      submittedDate: payload.submittedDate || null,
      changedStatusDate: now,
      samplesOverdue: false,
      resultsAvailable: false,
      isDigital: true
    })
    return sendJson(response, 200, { draftSubmissionId })
  }

  if (request.method === 'POST' && endpoint === 'submissions/confirmDraftSubmission') {
    let payload
    try {
      payload = await readJson(request)
    } catch {
      return sendJson(response, 400, { message: 'Invalid confirmation payload' })
    }

    const draft = drafts.get(payload.draftSubmissionId)
    if (!draft) {
      return sendJson(response, 200, { submissionId: '' })
    }

    const submissionId = `VI-26-${String(nextSubmissionId++).padStart(6, '0')}`
    const now = new Date().toISOString()
    const submission = {
      ...draft,
      submissionId,
      status: 'Submitted',
      submittedDate: now,
      changedStatusDate: now,
      samplesOverdue: false,
      resultsAvailable: false,
      isDigital: true
    }
    submissions.set(submissionId, submission)
    drafts.set(payload.draftSubmissionId, submission)
    return sendJson(response, 200, { submissionId })
  }

  if (request.method === 'POST' && endpoint === 'submissions/cancelSubmission') {
    let payload
    try {
      payload = await readJson(request)
    } catch {
      return sendJson(response, 400, { message: 'Invalid cancellation payload' })
    }

    const id = payload.submissionDraftId
    const now = new Date().toISOString()
    if (drafts.has(id)) {
      const draft = drafts.get(id)
      drafts.set(id, { ...draft, status: 'Cancelled', changedStatusDate: now })
    } else if (submissions.has(id)) {
      const submission = submissions.get(id)
      submissions.set(id, { ...submission, status: 'Cancelled', changedStatusDate: now })
    }
    return sendJson(response, 200, { hasErrors: false, errorMessages: [] })
  }

  return sendJson(response, 404, { message: 'Unknown mock LIMS endpoint' })
})

server.listen(port, host, () => {
  console.log(`Mock LIMS listening on http://${host}:${port} with prefix /${configuredPrefix}/`)
})
