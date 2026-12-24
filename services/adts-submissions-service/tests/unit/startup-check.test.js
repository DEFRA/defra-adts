import { describe, expect, jest, test } from '@jest/globals'
import { logLimsStartupCheck } from '../../src/startup-check.js'

const PING_URL = 'https://lims.example.test/api/general/getpingOK'
const clientWith = (request) => ({ request, resolveUrl: () => new URL(PING_URL) })
const logged = (logger, level) => JSON.parse(logger[level].mock.calls[0][0])

describe('LIMS startup check', () => {
  test('logs info when LIMS responds', async () => {
    const logger = { info: jest.fn() }
    await logLimsStartupCheck(clientWith(async () => ({ ok: true, status: 200 })), logger)

    expect(logged(logger, 'info')).toMatchObject({ level: 'info', event: 'lims.startup_check', statusCode: 200, url: PING_URL })
  })

  test('logs a warning with the status when LIMS responds with an error', async () => {
    const logger = { warn: jest.fn() }
    await logLimsStartupCheck(clientWith(async () => ({ ok: false, status: 503 })), logger)

    expect(logged(logger, 'warn')).toMatchObject({ statusCode: 503, errorCategory: 'upstream_http_error', url: PING_URL })
  })

  test('logs the error code without throwing when LIMS is unreachable', async () => {
    const logger = { error: jest.fn() }
    const error = new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } })

    await expect(logLimsStartupCheck(clientWith(async () => { throw error }), logger)).resolves.toBeUndefined()

    const record = logged(logger, 'error')
    expect(record).toMatchObject({ errorCategory: 'upstream_transport_error', errorCode: 'ENOTFOUND', url: PING_URL })
    expect(JSON.stringify(record)).not.toMatch(/fetch failed/)
  })

  test('classifies timeouts', async () => {
    const logger = { error: jest.fn() }
    const error = Object.assign(new Error('x'), { name: 'TimeoutError' })
    await logLimsStartupCheck(clientWith(async () => { throw error }), logger)

    expect(logged(logger, 'error').errorCategory).toBe('upstream_timeout')
  })
})

describe('LIMS startup check wiring', () => {
  test('runs once when the server starts', async () => {
    const { default: createServer } = await import('../../src/app.js')
    const { loadConfig } = await import('../../src/config.js')
    const request = jest.fn(async () => ({ ok: true, status: 200 }))
    const info = jest.spyOn(console, 'info').mockImplementation(() => {})
    process.env.PORT = '0'

    const server = await createServer({ config: loadConfig({ PORT: '0', LIMS_API_URL: 'https://lims.example.test', LIMS_PREFIX: 'api', LIMS_TIMEOUT_MS: '1000' }), limsClient: clientWith(request) })
    await server.start()
    await server.stop()

    expect(request).toHaveBeenCalledWith('general/getpingOK')
    expect(info).toHaveBeenCalledTimes(1)
    info.mockRestore()
  })
})
