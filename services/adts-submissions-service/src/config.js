import { X509Certificate } from 'node:crypto'
import Joi from 'joi'
import { trimSlashes } from './path-utils.js'

const DEFAULT_LIMS_TIMEOUT_MS = 10000
const DEFAULT_LIMS_MAX_RETRIES = 3
const DEFAULT_LIMS_RETRY_BASE_DELAY_MS = 250
const DEFAULT_LIMS_RETRY_MAX_DELAY_MS = 5000
const MAX_LIMS_RETRY_DELAY_MS = 30000

const schema = Joi.object({
  LIMS_BASE_URL: Joi.string().uri({ scheme: ['http', 'https'] }).required(),
  LIMS_PREFIX: Joi.string().allow('').default(''),
  LIMS_TIMEOUT_MS: Joi.number().integer().positive().default(DEFAULT_LIMS_TIMEOUT_MS),
  LIMS_MAX_RETRIES: Joi.number().integer().min(0).max(10).default(DEFAULT_LIMS_MAX_RETRIES),
  LIMS_RETRY_BASE_DELAY_MS: Joi.number().integer().min(0).max(MAX_LIMS_RETRY_DELAY_MS).default(DEFAULT_LIMS_RETRY_BASE_DELAY_MS),
  LIMS_RETRY_MAX_DELAY_MS: Joi.number().integer().min(0).max(MAX_LIMS_RETRY_DELAY_MS).default(DEFAULT_LIMS_RETRY_MAX_DELAY_MS),
  LIMS_CA_CERT: Joi.string().allow('').default(''),
  LIMS_ALLOW_HTTP: Joi.boolean().truthy('true').falsy('false').default(false)
}).unknown(true)

const PEM_HEADER = '-----BEGIN CERTIFICATE-----'
const PEM_LINE_LENGTH = 64

// Accepts a PEM certificate (real or "\n"-escaped newlines) or the bare base64 of a DER .cer file.
const toPem = (raw) => {
  const text = raw.replaceAll(String.raw`\n`, '\n').trim()
  if (text.includes(PEM_HEADER)) {
    return text
  }
  const body = text.replaceAll(/\s+/g, '')
  const lines = body.match(new RegExp(`.{1,${PEM_LINE_LENGTH}}`, 'g')) ?? []
  return `${PEM_HEADER}\n${lines.join('\n')}\n-----END CERTIFICATE-----`
}

const parseCaCert = (raw) => {
  if (!raw.trim()) {
    return undefined
  }
  const pem = toPem(raw)
  try {
    return new X509Certificate(pem).toString()
  } catch {
    throw invalidConfiguration('LIMS_CA_CERT')
  }
}

const invalidConfiguration = (setting) => new Error(`Invalid service configuration: ${setting}`)

export const loadConfig = (environment = process.env) => {
  const { value, error } = schema.validate(environment, {
    abortEarly: false,
    convert: true
  })

  if (error) {
    const settings = [...new Set(error.details.map((detail) => detail.path[0]).filter(Boolean))]
    throw invalidConfiguration(settings.join(', ') || 'LIMS settings')
  }

  const baseUrl = new URL(value.LIMS_BASE_URL)
  if (baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) {
    throw invalidConfiguration('LIMS_BASE_URL')
  }

  if (baseUrl.protocol === 'http:' && !value.LIMS_ALLOW_HTTP) {
    throw invalidConfiguration('LIMS_ALLOW_HTTP must explicitly enable the temporary HTTP exception')
  }

  const prefix = trimSlashes(value.LIMS_PREFIX)
  if (prefix.split('/').some((segment) => {
    try {
      const decoded = decodeURIComponent(segment)
      return decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\')
    } catch {
      return true
    }
  })) {
    throw invalidConfiguration('LIMS_PREFIX')
  }

  return {
    lims: {
      baseUrl: baseUrl.origin,
      prefix,
      timeoutMs: value.LIMS_TIMEOUT_MS,
      maxRetries: value.LIMS_MAX_RETRIES,
      retryBaseDelayMs: value.LIMS_RETRY_BASE_DELAY_MS,
      retryMaxDelayMs: value.LIMS_RETRY_MAX_DELAY_MS,
      allowHttp: value.LIMS_ALLOW_HTTP,
      caCert: parseCaCert(value.LIMS_CA_CERT)
    }
  }
}
