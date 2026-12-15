const testDetails = [
  {
    name: 'Worm egg count',
    type: 'McMaster method',
    sampleType: 'Faeces',
    qty: '1'
  }
]

const submission = (id, fields = {}) => ({
  id,
  statuses: ['Submitted'],
  samplesTo: 'APHA Carmarthen',
  client: 'Example Farm',
  clientFarm: 'North Field',
  species: 'Cattle',
  clinician: 'Dr Alex Morgan',
  orderSubmitted: '12/Feb/2026',
  hasTests: true,
  tests: testDetails,
  ...fields
})

export const visualDraft = {
  draftId: 'internal-draft-7',
  displayReference: 7,
  status: 'draft'
}

export const visualSubmissions = [
  submission('VR-26-900001', { samplesMissing: true }),
  submission('VR-26-900002', { samplesOverdue: true }),
  submission('VR-26-900003', {
    statuses: ['In progress'],
    limsResultsAvailable: true
  }),
  submission('VR-26-900004', {
    statuses: ['In progress'],
    clientFarm: 'West Pasture'
  }),
  submission('VR-26-900005', {
    statuses: ['All tests complete'],
    species: 'Goat'
  }),
  submission('VR-26-900006', {
    statuses: ['Cancelled'],
    clientFarm: 'South Field'
  }),
  submission('internal-draft-7', {
    displayReference: 7,
    statuses: ['Draft'],
    isDraft: true,
    samplesTo: '---',
    clientFarm: 'East Meadow',
    orderSubmitted: '---',
    hasTests: false,
    tests: []
  })
]
