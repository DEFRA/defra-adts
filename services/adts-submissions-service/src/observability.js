const levels = new Set(['debug', 'info', 'warn', 'error'])
const events = new Set(['service.operation', 'lims.unavailable', 'lims.startup_check', 'request.failed'])
const errorCategories = new Set([
  'validation_error',
  'unauthenticated',
  'forbidden',
  'not_found',
  'business_error',
  'upstream_http_error',
  'upstream_timeout',
  'upstream_transport_error',
  'dependency_unavailable',
  'outcome_unknown'
])
const MIN_HTTP_STATUS = 100
const MAX_HTTP_STATUS = 599
const errorCodePattern = /^[A-Z][A-Z0-9_]{1,63}$/
const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

const isCorrelationId = (value) => typeof value === 'string' && uuidPattern.test(value)
const isStatusCode = (value) => Number.isInteger(value) && value >= MIN_HTTP_STATUS && value <= MAX_HTTP_STATUS
const isDiagnosticUrl = (value) => {
  if (typeof value !== 'string' || !URL.canParse(value)) {
    return false
  }
  const url = new URL(value)
  return ['http:', 'https:'].includes(url.protocol) && !(url.username || url.password || url.search || url.hash)
}
const isErrorCode = (value) => typeof value === 'string' && errorCodePattern.test(value)

// Only values that pass their validator are copied, so unvalidated input never reaches the log.
const optionalFields = ({ correlationId, statusCode, errorCategory, errorCode, url }) => {
  const candidates = [
    ['correlationId', correlationId, isCorrelationId],
    ['statusCode', statusCode, isStatusCode],
    ['errorCategory', errorCategory, (value) => errorCategories.has(value)],
    ['errorCode', errorCode, isErrorCode],
    ['url', url, isDiagnosticUrl]
  ]

  return Object.fromEntries(
    candidates.filter(([, value, isValid]) => isValid(value)).map(([name, value]) => [name, value])
  )
}

export const logDiagnosticEvent = (logger, { level = 'info', event, ...fields } = {}) => {
  const safeLevel = levels.has(level) ? level : 'info'
  const write = logger?.[safeLevel]
  if (typeof write !== 'function') {
    return
  }

  write.call(logger, JSON.stringify({
    timestamp: new Date().toISOString(),
    level: safeLevel,
    event: events.has(event) ? event : 'service.operation',
    ...optionalFields(fields)
  }))
}
