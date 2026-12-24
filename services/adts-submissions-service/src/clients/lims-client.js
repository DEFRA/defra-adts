import { trimSlashes } from '../path-utils.js'

const REQUEST_TIMEOUT_STATUS = 408
const TOO_MANY_REQUESTS_STATUS = 429
const SERVER_ERROR_STATUS = 500

const normalizePath = trimSlashes

const validateRelativePath = (path) => {
  if (typeof path !== 'string' || path.length === 0 || path.startsWith('//') || URL.canParse(path)) {
    throw new TypeError('LIMS request path must be relative to the configured origin')
  }

  const segments = path.split('/').map((segment) => {
    try {
      return decodeURIComponent(segment)
    } catch {
      throw new TypeError('LIMS request path contains invalid encoding')
    }
  })

  if (segments.some((segment) => segment === '.' || segment === '..' || segment.includes('/') || segment.includes('\\'))) {
    throw new TypeError('LIMS request path must remain within the configured origin')
  }
}

const isPlainOrigin = (base) =>
  ['http:', 'https:'].includes(base.protocol) && !(base.username || base.password || base.search || base.hash)

const validateBaseUrl = (base, allowHttp) => {
  if (!isPlainOrigin(base)) {
    throw new TypeError('LIMS base URL must be an HTTP(S) origin without credentials, query, or fragment')
  }

  if (base.protocol === 'http:' && allowHttp !== true) {
    throw new Error('LIMS HTTP requires the explicit temporary HTTP exception')
  }
}

const validateClientOptions = ({ base, timeoutMs, allowHttp, fetchImpl }) => {
  validateBaseUrl(base, allowHttp)

  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError('LIMS timeout must be a positive integer in milliseconds')
  }

  if (typeof fetchImpl !== 'function') {
    throw new TypeError('A fetch implementation is required')
  }
}

const validateRetryOptions = ({ maxRetries, retryBaseDelayMs, retryMaxDelayMs }) => {
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0) {
    throw new TypeError('LIMS maximum retries must be a non-negative integer')
  }
  if (!Number.isSafeInteger(retryBaseDelayMs) || retryBaseDelayMs < 0) {
    throw new TypeError('LIMS retry base delay must be a non-negative integer in milliseconds')
  }
  if (!Number.isSafeInteger(retryMaxDelayMs) || retryMaxDelayMs < 0) {
    throw new TypeError('LIMS retry maximum delay must be a non-negative integer in milliseconds')
  }
}

const isRetryableStatus = (status) =>
  status === REQUEST_TIMEOUT_STATUS ||
  status === TOO_MANY_REQUESTS_STATUS ||
  status >= SERVER_ERROR_STATUS

const retryDelay = (retry, retryBaseDelayMs, retryMaxDelayMs) =>
  Math.min(retryBaseDelayMs * (2 ** retry), retryMaxDelayMs)

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

const appendQuery = (url, query) => {
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value))
    }
  }
}

export const createLimsClient = ({
  baseUrl,
  prefix = '',
  timeoutMs,
  maxRetries = 3,
  retryBaseDelayMs = 250,
  retryMaxDelayMs = 5000,
  allowHttp = false,
  fetchImpl = globalThis.fetch
}) => {
  const base = new URL(baseUrl)
  validateClientOptions({ base, timeoutMs, allowHttp, fetchImpl })
  validateRetryOptions({ maxRetries, retryBaseDelayMs, retryMaxDelayMs })

  const normalizedPrefix = normalizePath(prefix)
  if (normalizedPrefix) {
    validateRelativePath(normalizedPrefix)
  }

  const resolveUrl = (path) => {
    validateRelativePath(path)

    const normalizedPath = normalizePath(path)
    const requestPath = [normalizedPrefix, normalizedPath].filter(Boolean).join('/')
    const url = new URL(requestPath, `${base.origin}/`)

    if (url.origin !== base.origin) {
      throw new TypeError('LIMS request must remain within the configured origin')
    }

    return url
  }

  const request = async (path, { method = 'GET', query, body, headers = {} } = {}) => {
    const url = resolveUrl(path)
    appendQuery(url, query)

    const requestHeaders = {
      accept: 'application/json',
      ...headers
    }

    let requestBody
    if (body !== undefined) {
      requestHeaders['content-type'] ??= 'application/json'
      requestBody = typeof body === 'string' ? body : JSON.stringify(body)
    }

    for (let retry = 0; ; retry += 1) {
      let response
      try {
        response = await fetchImpl(url, {
          method,
          headers: requestHeaders,
          body: requestBody,
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs)
        })
      } catch (error) {
        if (retry >= maxRetries) {
          throw error
        }
        await wait(retryDelay(retry, retryBaseDelayMs, retryMaxDelayMs))
        continue
      }

      if (!isRetryableStatus(response.status) || retry >= maxRetries) {
        return response
      }

      await response.body?.cancel()
      await wait(retryDelay(retry, retryBaseDelayMs, retryMaxDelayMs))
    }
  }

  return { request, resolveUrl }
}
