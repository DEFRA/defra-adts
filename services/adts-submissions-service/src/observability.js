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

export const logDiagnosticEvent = (logger, {
  level = 'info',
  event,
  correlationId,
  statusCode,
  errorCategory,
  errorCode
} = {}) => {
  const safeLevel = levels.has(level) ? level : 'info'
  const write = logger?.[safeLevel]
  if (typeof write !== 'function') {
    return
  }

  const record = {
    timestamp: new Date().toISOString(),
    level: safeLevel,
    event: events.has(event) ? event : 'service.operation'
  }

  if (typeof correlationId === 'string' && uuidPattern.test(correlationId)) {
    record.correlationId = correlationId
  }

  if (Number.isInteger(statusCode) && statusCode >= MIN_HTTP_STATUS && statusCode <= MAX_HTTP_STATUS) {
    record.statusCode = statusCode
  }

  if (errorCategories.has(errorCategory)) {
    record.errorCategory = errorCategory
  }

  if (typeof errorCode === 'string' && errorCodePattern.test(errorCode)) {
    record.errorCode = errorCode
  }

  write.call(logger, JSON.stringify(record))
}
