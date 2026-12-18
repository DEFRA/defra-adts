import { describe, expect, test } from '@jest/globals'
import tls from 'node:tls'
import createServer from '../../src/app.js'
import { loadConfig } from '../../src/config.js'
import { trustCertificate } from '../../src/tls.js'
import { testCertificatePem } from '../test-utils/certificate.js'

describe('LIMS certificate trust', () => {
  test('adds the certificate to the default trust store', () => {
    const before = tls.getCACertificates('default').length

    trustCertificate(testCertificatePem)

    expect(tls.getCACertificates('default')).toHaveLength(before + 1)
  })

  test('createServer trusts the configured LIMS_CA_CERT', async () => {
    const config = loadConfig({
      LIMS_BASE_URL: 'https://lims.example.test',
      LIMS_CA_CERT: testCertificatePem
    })
    const server = await createServer({ config, limsClient: { request: () => {} } })

    expect(tls.getCACertificates('default').some((cert) => cert.trim() === config.lims.caCert.trim())).toBe(true)
    await server.stop()
  })
})
