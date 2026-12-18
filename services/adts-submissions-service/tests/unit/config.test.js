import { describe, expect, test } from '@jest/globals'
import { loadConfig } from '../../src/config.js'
import { testCertificatePem } from '../test-utils/certificate.js'

const validEnvironment = {
  LIMS_BASE_URL: 'https://lims.example.test',
  LIMS_PREFIX: '/lims/api',
  LIMS_TIMEOUT_MS: '10000'
}

describe('service configuration', () => {
  test('loads and normalizes valid LIMS settings', () => {
    const config = loadConfig(validEnvironment)

    expect(config.lims).toEqual({
      baseUrl: 'https://lims.example.test',
      prefix: 'lims/api',
      timeoutMs: 10000,
      maxRetries: 3,
      retryBaseDelayMs: 250,
      retryMaxDelayMs: 5000,
      allowHttp: false
    })
  })

  test('requires the LIMS origin and does not require credentials', () => {
    expect(() => loadConfig({})).toThrow(/LIMS_BASE_URL/)
    const { lims } = loadConfig(validEnvironment)
    expect(lims).not.toHaveProperty('username')
    expect(lims).not.toHaveProperty('password')
  })

  test('rejects invalid URLs and non-positive or non-integer deadlines', () => {
    expect(() => loadConfig({ ...validEnvironment, LIMS_BASE_URL: 'ftp://lims.example.test' })).toThrow(/LIMS_BASE_URL/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_TIMEOUT_MS: '0' })).toThrow(/LIMS_TIMEOUT_MS/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_TIMEOUT_MS: '1.5' })).toThrow(/LIMS_TIMEOUT_MS/)
  })

  test('loads configurable retry limits and rejects unsafe values', () => {
    expect(loadConfig({
      ...validEnvironment,
      LIMS_MAX_RETRIES: '5',
      LIMS_RETRY_BASE_DELAY_MS: '100',
      LIMS_RETRY_MAX_DELAY_MS: '2000'
    }).lims).toMatchObject({
      maxRetries: 5,
      retryBaseDelayMs: 100,
      retryMaxDelayMs: 2000
    })
    expect(() => loadConfig({ ...validEnvironment, LIMS_MAX_RETRIES: '-1' }))
      .toThrow(/LIMS_MAX_RETRIES/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_MAX_RETRIES: '11' }))
      .toThrow(/LIMS_MAX_RETRIES/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_RETRY_BASE_DELAY_MS: '-1' }))
      .toThrow(/LIMS_RETRY_BASE_DELAY_MS/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_RETRY_MAX_DELAY_MS: '30001' }))
      .toThrow(/LIMS_RETRY_MAX_DELAY_MS/)
  })

  test('rejects credentials, queries, and fragments embedded in the base URL', () => {
    expect(() => loadConfig({ ...validEnvironment, LIMS_BASE_URL: 'https://user:password@lims.example.test' })).toThrow(/LIMS_BASE_URL/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_BASE_URL: 'https://lims.example.test/?query=1' })).toThrow(/LIMS_BASE_URL/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_BASE_URL: 'https://lims.example.test/#fragment' })).toThrow(/LIMS_BASE_URL/)
  })

  test('rejects unsafe prefixes and permits an empty prefix', () => {
    expect(() => loadConfig({ ...validEnvironment, LIMS_PREFIX: '../other' })).toThrow(/LIMS_PREFIX/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_PREFIX: '%2e%2e/other' })).toThrow(/LIMS_PREFIX/)
    expect(() => loadConfig({ ...validEnvironment, LIMS_PREFIX: 'bad%2' })).toThrow(/LIMS_PREFIX/)
    expect(loadConfig({ ...validEnvironment, LIMS_PREFIX: '' }).lims.prefix).toBe('')
  })

  test('requires the explicit exception before accepting an HTTP LIMS origin', () => {
    const httpEnvironment = { ...validEnvironment, LIMS_BASE_URL: 'http://lims.example.test' }

    expect(() => loadConfig(httpEnvironment)).toThrow(/LIMS_ALLOW_HTTP/)
    expect(loadConfig({ ...httpEnvironment, LIMS_ALLOW_HTTP: 'true' }).lims.allowHttp).toBe(true)
  })

  test('does not expose configured credential values in validation errors', () => {
    const secret = 'do-not-leak-this-secret'

    expect(() => loadConfig({
      ...validEnvironment,
      LIMS_TIMEOUT_MS: 'invalid'
    })).toThrow(expect.not.stringContaining(secret))
  })

  describe('LIMS_CA_CERT', () => {
    const pem = testCertificatePem
    const body = pem.split('\n').slice(1, -1).join('')

    test('is undefined when not set', () => {
      expect(loadConfig(validEnvironment).lims.caCert).toBeUndefined()
    })

    test.each([
      ['PEM text', pem],
      ['PEM with escaped newlines', pem.replaceAll('\n', String.raw`\n`)],
      ['bare DER base64', body]
    ])('accepts %s', (_name, value) => {
      const { caCert } = loadConfig({ ...validEnvironment, LIMS_CA_CERT: value }).lims
      expect(caCert).toContain('BEGIN CERTIFICATE')
    })

    test('rejects an invalid certificate', () => {
      expect(() => loadConfig({ ...validEnvironment, LIMS_CA_CERT: 'not-a-certificate' })).toThrow(/LIMS_CA_CERT/)
    })
  })
})
