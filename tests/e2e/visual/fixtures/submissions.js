export const visualSubmissions = [
  {
    id: 'VR-2026-001',
    statuses: ['Submitted'],
    samplesTo: 'APHA Carmarthen',
    client: 'Example Farm',
    clientFarm: 'North Field',
    species: 'Goat',
    clinician: 'Dr Alex Morgan',
    orderSubmitted: '12/Feb/2026',
    hasTests: true,
    tests: [
      {
        name: 'Worm egg count',
        type: 'McMaster method',
        sampleType: 'Faeces',
        qty: '1'
      }
    ]
  },
  {
    id: 'VR-2026-002',
    statuses: ['Samples overdue'],
    samplesTo: 'APHA Weybridge',
    client: 'Example Farm',
    clientFarm: 'West Pasture',
    species: 'Sheep',
    clinician: 'Dr Alex Morgan',
    orderSubmitted: '14/Feb/2026',
    hasTests: true,
    tests: [
      {
        name: 'Salmonella culture',
        type: 'Culture',
        sampleType: 'Faeces',
        qty: '2'
      }
    ]
  },
  {
    id: 'VR-2026-003',
    statuses: ['Draft'],
    samplesTo: '---',
    client: 'Example Farm',
    clientFarm: 'South Meadow',
    species: 'Cattle',
    clinician: 'Dr Sam Patel',
    orderSubmitted: '---',
    hasTests: false,
    tests: []
  },
  {
    id: 'VR-2026-004',
    statuses: ['Cancelled'],
    samplesTo: 'APHA Starcross',
    client: 'Example Farm',
    clientFarm: 'South Field',
    species: 'Pigs',
    clinician: 'Dr Sam Patel',
    orderSubmitted: '15/Feb/2026',
    hasTests: true,
    tests: [
      {
        name: 'Salmonella culture',
        type: 'Culture',
        sampleType: 'Faeces',
        qty: '1'
      }
    ]
  },
  {
    id: 'VR-2026-005',
    statuses: ['In progress'],
    samplesTo: 'APHA Carmarthen',
    client: 'Example Farm',
    clientFarm: 'Hill Field',
    species: 'Cattle',
    clinician: 'Dr Alex Morgan',
    orderSubmitted: '16/Feb/2026',
    hasTests: true,
    tests: [
      {
        name: 'Worm egg count',
        type: 'McMaster method',
        sampleType: 'Faeces',
        qty: '1'
      }
    ]
  },
  {
    id: 'VR-2026-006',
    statuses: ['All tests complete'],
    samplesTo: 'APHA Weybridge',
    client: 'Example Farm',
    clientFarm: 'East Meadow',
    species: 'Goat',
    clinician: 'Dr Sam Patel',
    orderSubmitted: '17/Feb/2026',
    hasTests: true,
    tests: [
      {
        name: 'Worm egg count',
        type: 'McMaster method',
        sampleType: 'Faeces',
        qty: '1'
      }
    ]
  }
]
