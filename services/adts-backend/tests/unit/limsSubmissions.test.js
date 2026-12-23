import { afterEach, describe, expect, jest, test } from '@jest/globals'
import {
  getLimsSubmissionReferences,
  getLimsSubmissions
} from '../../src/data/limsSubmissions.js'

describe('LIMS submissions data access', () => {
  const originalServiceUrl = process.env.SUBMISSIONS_SERVICE_URL

  afterEach(() => {
    jest.restoreAllMocks()
    jest.useRealTimers()
    if (originalServiceUrl === undefined) {
      delete process.env.SUBMISSIONS_SERVICE_URL
    } else {
      process.env.SUBMISSIONS_SERVICE_URL = originalServiceUrl
    }
  })

  test('requires a PVS ID for submission references', async () => {
    await expect(getLimsSubmissionReferences('', { clientId: 'C-1' }))
      .rejects.toThrow('A PVS ID is required')
  })

  test('requires a client filter for submission references', async () => {
    await expect(getLimsSubmissionReferences('PVS001')).rejects.toThrow(
      'A client ID, name, or farm is required'
    )
  })

  test('rejects failed and invalid reference responses', async () => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ invalid: true }), { status: 200 }))

    await expect(getLimsSubmissionReferences('PVS001', { clientId: 'C-1' }))
      .rejects.toThrow('status: 503')
    await expect(getLimsSubmissionReferences('PVS001', { clientId: 'C-1' }))
      .rejects.toThrow('invalid response')
  })

  test('requires a PVS ID for submissions', async () => {
    await expect(getLimsSubmissions('')).rejects.toThrow('A PVS ID is required')
  })

  test('rejects invalid submission responses', async () => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ invalid: true }), { status: 200 })
    )

    await expect(getLimsSubmissions('PVS001')).rejects.toThrow('invalid response')
  })

  test('uses submission fallbacks without replacing a zero sample count', async () => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([{
      submissionId: '',
      draftSubmissionId: 'D-1',
      status: 'Submitted',
      products: [{ name: '' }],
      numberSamples: 0,
      clientName: ''
    }]), { status: 200 }))

    const [result] = await getLimsSubmissions('PVS001')

    expect(result).toMatchObject({
      id: 'D-1',
      statuses: ['Submitted'],
      client: '---',
      hasTests: true,
      tests: [{ name: '---', qty: 0 }]
    })
  })

  test('keeps results availability and sample alerts separate from submission status', async () => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([{
      submissionId: 'S-1',
      status: 'In Progress',
      resultsAvailable: true,
      samplesOverdue: true,
      samplesMissing: false
    }, {
      submissionId: 'S-2',
      status: 'In Progress',
      resultsAvailable: false,
      samplesMissing: true
    }, {
      submissionId: 'S-3',
      status: 'All Tests Complete',
      resultsAvailable: true
    }]), { status: 200 }))

    const results = await getLimsSubmissions('PVS001')
    const [availableResults, unavailableResults, allTestsComplete] = results

    expect(availableResults).toMatchObject({
      statuses: ['In progress'],
      limsResultsAvailable: true,
      samplesOverdue: true,
      samplesMissing: false
    })
    expect(unavailableResults).toMatchObject({
      statuses: ['In progress'],
      limsResultsAvailable: false,
      samplesMissing: true
    })
    expect(allTestsComplete).toMatchObject({
      statuses: ['All tests complete'],
      limsResultsAvailable: true
    })
  })

  test('lists submissions and drafts from newest to oldest', async () => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([
      { submissionId: 'VI-26-900001', status: 'Submitted', submittedDate: '2026-11-20T09:00:00.000Z' },
      {
        draftSubmissionId: '102',
        status: 'Draft',
        submittedDate: null,
        changedStatusDate: '2026-12-17T10:30:00.000Z'
      },
      {
        draftSubmissionId: '103',
        status: 'Draft',
        submittedDate: null,
        changedStatusDate: '2026-12-17T14:45:10.000Z'
      },
      {
        draftSubmissionId: '101',
        status: 'Cancelled',
        submittedDate: null,
        changedStatusDate: '2026-12-17T16:00:00.000Z'
      },
      { submissionId: 'VI-26-900002', status: 'Submitted', submittedDate: '2026-10-05T09:00:00.000Z' }
    ]), { status: 200 }))

    const results = await getLimsSubmissions('PVS001')

    expect(results.map(({ id }) => id)).toEqual([
      '101',
      '103',
      '102',
      'VI-26-900001',
      'VI-26-900002'
    ])
  })

  test('orders records saved at the same time by descending ID and keeps undated records last', async () => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([
      { draftSubmissionId: 'undated-a', status: 'Draft' },
      { draftSubmissionId: '9', status: 'Draft', changedStatusDate: '2026-12-17T00:00:00.000Z' },
      { draftSubmissionId: 'undated-b', status: 'Draft', changedStatusDate: 'not a date' },
      { draftSubmissionId: '10', status: 'Draft', changedStatusDate: '2026-12-17T00:00:00.000Z' },
      { draftSubmissionId: '11', status: 'Draft', changedStatusDate: '2026-12-18T00:00:00.000Z' }
    ]), { status: 200 }))

    const results = await getLimsSubmissions('PVS001')

    expect(results.map(({ id }) => id)).toEqual(['11', '10', '9', 'undated-a', 'undated-b'])
  })

  test('filters samples overdue independently of submission status', async () => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([
      { submissionId: 'S-1', status: 'In Progress', samplesOverdue: true },
      { submissionId: 'S-2', status: 'Submitted', samplesOverdue: false }
    ]), { status: 200 }))

    const results = await getLimsSubmissions('PVS001', { status: 'samples_overdue' })

    expect(results.map(({ id }) => id)).toEqual(['S-1'])
    expect(results[0].statuses).toEqual(['In progress'])
  })

  test('filters submissions by status, client, and clinician', async () => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([
      { submissionId: 'S-1', status: 'Submitted', clientName: 'Alice Farms', clinician: 'Dr Jones' },
      { submissionId: 'S-2', status: 'Draft', clientName: 'Alice Farms', clinician: 'Dr Jones' },
      { submissionId: 'S-3', status: 'Submitted', clientName: 'Other Farm', clinician: 'Dr Jones' }
    ]), { status: 200 }))

    const results = await getLimsSubmissions('PVS001', {
      status: 'submitted',
      client: 'alice',
      clinician: 'jones'
    })

    expect(results.map(({ id }) => id)).toEqual(['S-1'])
  })

  test.each([
    ['2026-03-31', '1_month', '2026-02-28'],
    ['2024-03-31', '1_month', '2024-02-29'],
    ['2026-08-31', '6_months', '2026-02-28'],
    ['2026-08-31', '18_months', '2025-02-28']
  ])('clamps %s - %s to %s', async (today, period, expectedCutoff) => {
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'
    jest.useFakeTimers().setSystemTime(new Date(`${today}T12:00:00.000Z`))
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]', { status: 200 }))

    await getLimsSubmissions('PVS001', { 'submitted-date': period })

    const requestUrl = new URL(globalThis.fetch.mock.calls[0][0])
    expect(requestUrl.searchParams.get('submittedDateBegin')).toBe(expectedCutoff)
  })
})
