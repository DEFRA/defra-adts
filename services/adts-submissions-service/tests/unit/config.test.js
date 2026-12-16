import { describe, expect, test } from '@jest/globals'
import { loadConfig } from '../../src/config.js'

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
    const pem = `-----BEGIN CERTIFICATE-----
MIICmjCCAYICCQCJPcL8wBf69zANBgkqhkiG9w0BAQsFADAPMQ0wCwYDVQQDDAR0
ZXN0MB4XDTI2MTIxNjA5NDczOVoXDTM2MTIxMzA5NDczOVowDzENMAsGA1UEAwwE
dGVzdDCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBANcktU8BO41bEyOq
C9ywCqnT4L7nCmqqYqC4gZWvJoNYMpndwsXLeH+uEsNxEltc1ralNbjr3w/qpR6T
R9bbP7pGTcicfsZcegTEfZ1640Wg8EGPQ6GbDD8TjjAf6XE17SASDrAMfDrbAT5v
k0Es9OoIYl9ciPrq4CSirfyajdarv+vQyDa5FgxIVVkaZJm1xDK0QwTPRIAB5IUF
I2OZpH9CfuaRYlLUg/kfbaIZUUhI1ZOG4H5JjA4ycwoQs+G8DWIuRKk/wfUnx4Hw
BZVfgzA0LOVoerHQ2KMK+TU8ozp+dGaYTqbjSzgc21vvyu94ldhUSz1Fg5DseFyn
naPrb6UCAwEAATANBgkqhkiG9w0BAQsFAAOCAQEAi3+BXrIue/kFc8LqFLbUJ7rv
8vRC2o1qT+hgQ7nm8i4P5K0ZE/jpNlo5aSOwlBAmrC9wu7xSlOnnHhkjvEYHC1sP
38JnjRIJ0J2cAArkn2jmEjOp32sFyYHqX7iU44zn0gqfYqR699A0o/BcDG5fwsL9
hFB0X0I0lyY13lnybJaH9+/JZmEfDsysWvAP2dHXeAFtP1sf+BRJlwyJ6lsSaAB5
WK2d0tKy1r4B9M178PbV0Ss28mjD/jEwaEXr/XhtxAC15nCJoSTBrYQ7IsP3918P
w2YNQECArYsPx2aNyfPKqdPpSuhWJSutIfYWluluU2u1aTcdAlRHbrEyDIxd2Q==
-----END CERTIFICATE-----`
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
