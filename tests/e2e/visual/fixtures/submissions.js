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
  draftId: '7',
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
  submission('7', {
    statuses: ['Draft'],
    isDraft: true,
    samplesTo: '---',
    clientFarm: 'East Meadow',
    orderSubmitted: '---',
    hasTests: false,
    tests: []
  })
]

export const visualClients = [
  {
    clientId: 'client-001',
    name: 'Example Farm',
    farmName: 'North Field',
    addressLine1: '1 Test Lane',
    addressLine2: 'Teston',
    county: 'Dorset',
    postcode: 'ZZ1 1ZZ',
    cph: '12/345/6789'
  }
]

export const visualCounties = [
  { countyCode: '1', name: 'Devon' },
  { countyCode: '2', name: 'Dorset' },
  { countyCode: '3', name: 'Somerset' }
]

export const visualSpecies = [
  { speciesId: '1', name: 'Cattle' },
  { speciesId: '2', name: 'Sheep' },
  { speciesId: '3', name: 'Pigs' }
]

export const visualAnimalDetails = {
  speciesId: '1',
  isAvian: false,
  isMammal: true,
  isRuminant: true,
  ageCategories: [
    { value: 'neonatal', label: 'Neonatal (1 week old or less)' },
    { value: 'pre-weaned', label: 'Pre weaned' },
    { value: 'post-weaned', label: 'Post weaned' },
    { value: 'adult', label: 'Adult' },
    { value: 'unknown', label: 'Unknown' }
  ],
  ageUnits: [
    { value: 'DAYS', label: 'Days' },
    { value: 'WEEKS', label: 'Weeks' },
    { value: 'MONTHS', label: 'Months' },
    { value: 'YEARS', label: 'Years' }
  ],
  purposes: [
    { value: 'dairy', label: 'Dairy' },
    { value: 'suckler', label: 'Suckler' },
    { value: 'beef-finisher', label: 'Beef finisher' },
    { value: 'calf-rearer', label: 'Calf rearer' }
  ],
  keepingTypes: [
    { value: 'housed', label: 'Housed' },
    { value: 'grazing', label: 'Grazing' },
    { value: 'mixed', label: 'Mixed' }
  ],
  breeds: [
    { value: 'friesian', label: 'Friesian' },
    { value: 'hereford', label: 'Hereford' }
  ],
  sexes: [
    { value: 'castrate', label: 'Castrate' },
    { value: 'female', label: 'Female' },
    { value: 'male', label: 'Male' }
  ],
  organicAccreditationApplicable: true,
  clinicalSigns: [
    { value: 'skin', label: 'Skin' },
    { value: 'abortion', label: 'Abortion' },
    { value: 'respiratory', label: 'Respiratory' }
  ]
}

export const visualProducts = [
  {
    productId: 'PC0384',
    name: 'Bov.Resp.Dis. Serol. Package A',
    price: 35,
    productType: 'Package',
    type: 'PACKAGE',
    maximumTurnaround: 10,
    averageTurnaround: 7,
    searchTerms: ['Respiratory'],
    sampleTypes: [{ sampleId: 'SERUM', sampleName: 'Serum' }]
  },
  {
    productId: 'PC0385',
    name: 'Bov.Resp.Dis. Serol. Package B',
    price: 76.2,
    productType: 'Package',
    type: 'PACKAGE',
    maximumTurnaround: 10,
    averageTurnaround: 7,
    searchTerms: ['Respiratory'],
    sampleTypes: [{ sampleId: 'SERUM', sampleName: 'Serum' }]
  },
  {
    productId: 'PC0500',
    name: 'Synthetic multi-sample test',
    price: 24,
    productType: 'Test',
    type: 'TEST',
    searchTerms: ['multi-sample'],
    sampleTypes: [
      { sampleId: 'SERUM', sampleName: 'Serum' },
      { sampleId: 'CLOTTED_BLOOD', sampleName: 'Clotted blood' }
    ]
  }
]

export const visualDeliveryAddresses = {
  singleAddress: {
    address: {
      address1: 'Test Laboratory',
      address2: 'Test Road',
      address3: 'Test County, AA1 1AA',
      labPhone: '01234 567890',
      labEmail: 'lab@example.test',
      labId: 'LAB1'
    },
    tests: []
  },
  separateAddresses: []
}
