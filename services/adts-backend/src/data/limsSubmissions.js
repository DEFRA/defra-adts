import { dateCutoff, formatDate, matchesText } from './submissions.js'

const statusLabels = {
  draft: 'Draft',
  submitted: 'Submitted',
  in_progress: 'In progress',
  cancelled: 'Cancelled',
  tests_complete: 'All tests complete'
}

const orFallback = (value, fallback) => value || fallback
const nullishFallback = (value, fallback) => value ?? fallback

const statusKey = (item) => {
  if (typeof item === 'string') {
    const normalized = item.toLowerCase().replaceAll(/[\s-]+/g, '_')
    const aliases = { all_tests_complete: 'tests_complete' }
    return aliases[normalized] ?? normalized
  }

  const status = String(item.status ?? '').trim()
  if (status) {
    const normalized = status.toLowerCase().replaceAll(/[\s-]+/g, '_')
    const aliases = { all_tests_complete: 'tests_complete' }
    return aliases[normalized] ?? normalized
  }
  if (item.draftSubmissionId) {
    return 'draft'
  }

  return 'submitted'
}

const toResult = (item) => {
  const key = statusKey(item)
  const id = orFallback(item.submissionId, item.draftSubmissionId)
  const tests = nullishFallback(item.products, [])
    .map(({ name, productType = '---', sampleType = '---' }) => ({
      name: orFallback(name, '---'),
      type: productType,
      sampleType,
      qty: nullishFallback(item.numberSamples, '---')
    }))

  return {
    key,
    result: {
      id,
      isDraft: Boolean(item.draftSubmissionId && !item.submissionId),
      statuses: [nullishFallback(statusLabels[key], nullishFallback(item.status, '---'))],
      limsResultsAvailable: item.resultsAvailable === true,
      samplesOverdue: item.samplesOverdue === true,
      samplesMissing: item.samplesMissing === true,
      samplesTo: orFallback(item.samplesTo, '---'),
      client: orFallback(item.clientName, '---'),
      clientFarm: orFallback(item.clientFarm, '---'),
      species: orFallback(item.species, '---'),
      clinician: orFallback(item.clinician, '---'),
      orderSubmitted: formatDate(orFallback(item.submittedDate, item.changedStatusDate)),
      hasTests: tests.length > 0,
      tests
    }
  }
}

const buildQuery = (pvsId, filters) => {
  const query = new URLSearchParams({ pvsId })
  if (filters.clientId) {
    query.set('clientId', filters.clientId)
  }
  const cutoff = dateCutoff(filters['submitted-date'])
  if (cutoff) {
    query.set('submittedDateBegin', cutoff.toISOString().slice(0, 10))
  }
  return query
}

const filterSubmissions = (records, filters) => {
  const wantedStatus = filters.status && filters.status !== 'show_all'
    ? statusKey(filters.status)
    : undefined

  return records
    .map(toResult)
    .filter(({ key, result }) =>
      (!wantedStatus ||
        (wantedStatus === 'samples_overdue' ? result.samplesOverdue : key === wantedStatus)) &&
      matchesText(result.client, filters.client) &&
      matchesText(result.clinician, filters.clinician)
    )
    .map(({ result }) => result)
}

export const getLimsSubmissionReferences = async (pvsId, { clientId, clientName, clientFarm } = {}) => {
  if (!pvsId) {
    throw new Error('A PVS ID is required to retrieve submissions')
  }
  if (!clientId && !clientName && !clientFarm) {
    throw new Error('A client ID, name, or farm is required to retrieve submission references')
  }

  const response = await fetch(
    `${process.env.SUBMISSIONS_SERVICE_URL}/v1/submissions?${buildQuery(pvsId, { clientId })}`
  )
  if (!response.ok) {
    throw new Error(`Submissions service responded with status: ${response.status}`)
  }

  const records = await response.json()
  if (!Array.isArray(records)) {
    throw new TypeError('Submissions service returned an invalid response')
  }

  return [...new Set(records
    .filter(({ submissionId, clientName: recordClientName, clientFarm: recordClientFarm }) =>
      typeof submissionId === 'string' &&
      submissionId.trim() &&
      matchesText(recordClientName, clientName) &&
      matchesText(recordClientFarm, clientFarm)
    )
    .map(({ submissionId }) => submissionId.trim()))]
}

// LIMS filters by client ID and its status vocabulary is unconfirmed, so client name and status are matched here.
export const getLimsSubmissions = async (pvsId, filters = {}) => {
  if (!pvsId) {
    throw new Error('A PVS ID is required to retrieve submissions')
  }

  const response = await fetch(
    `${process.env.SUBMISSIONS_SERVICE_URL}/v1/submissions?${buildQuery(pvsId, filters)}`
  )
  if (!response.ok) {
    throw new Error(`Submissions service responded with status: ${response.status}`)
  }

  const records = await response.json()
  if (!Array.isArray(records)) {
    throw new TypeError('Submissions service returned an invalid response')
  }

  return filterSubmissions(records, filters)
}
