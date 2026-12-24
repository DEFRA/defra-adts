import { afterEach, describe, expect, test } from '@jest/globals'
import { startServer } from '../lookups/helpers.js'

const liveEnvironment = {
  NODE_ENV: 'production',
  AUTH_MODE: 'live',
  AUTH_PROVIDER: 'defra-id',
  DEFRA_ID_WELL_KNOWN_URL: 'https://x.test/.well-known',
  DEFRA_ID_CLIENT_ID: 'a',
  DEFRA_ID_CLIENT_SECRET: 'b',
  DEFRA_ID_SERVICE_ID: 'c',
  DEFRA_ID_POLICY: 'd',
  DEFRA_ID_PUBLIC_BASE_URL: 'https://ui.test'
}

describe('Information message admin access', () => {
  const original = { ...process.env }

  afterEach(() => {
    process.env = { ...original }
  })

  test.each([
    ['production with mode none', { ...liveEnvironment, ADMIN_ACCESS_MODE: 'none' }],
    ['mode unset', { ADMIN_ACCESS_MODE: '' }]
  ])('does not register the page (%s)', async (_name, env) => {
    const server = await startServer(env)

    expect((await server.inject('/information-message')).statusCode).toBe(404)
    expect((await server.inject({ method: 'POST', url: '/information-message', payload: { title: 'x' } })).statusCode).toBe(404)
    await server.stop()
  })

  test('is registered when admin access is enabled', async () => {
    const server = await startServer({ NODE_ENV: 'test' })

    expect(server.table().some(({ path }) => path === '/information-message')).toBe(true)
    await server.stop()
  })
})
