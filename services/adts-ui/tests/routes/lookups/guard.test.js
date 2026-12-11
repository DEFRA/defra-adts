import { afterEach, describe, expect, test } from '@jest/globals'
import { startServer } from './helpers.js'

describe('Lookup admin access', () => {
  const original = { ...process.env }

  afterEach(() => {
    process.env = { ...original }
  })

  test.each([
    ['production with mode none', { NODE_ENV: 'production', ADMIN_ACCESS_MODE: 'none', AUTH_MODE: 'live', AUTH_PROVIDER: 'defra-id', DEFRA_ID_WELL_KNOWN_URL: 'https://x.test/.well-known', DEFRA_ID_CLIENT_ID: 'a', DEFRA_ID_CLIENT_SECRET: 'b', DEFRA_ID_SERVICE_ID: 'c', DEFRA_ID_POLICY: 'd', DEFRA_ID_PUBLIC_BASE_URL: 'https://ui.test' }],
    ['mode unset', { ADMIN_ACCESS_MODE: '' }]
  ])('does not register the admin routes (%s)', async (_name, env) => {
    const server = await startServer(env)
    const response = await server.inject('/crud/')
    expect(response.statusCode).toBe(404)
    expect((await server.inject('/crud/6/edit')).statusCode).toBe(404)
    await server.stop()
  })

  test('fails at start-up in oidc mode because super-admin sign-in is not implemented', async () => {
    await expect(startServer({ ADMIN_ACCESS_MODE: 'oidc' })).rejects.toThrow('super-admin OIDC not implemented')
  })
})
