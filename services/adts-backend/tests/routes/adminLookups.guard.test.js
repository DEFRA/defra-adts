import { afterEach, describe, expect, jest, test } from '@jest/globals'
import createServer from '../../src/app.js'

const managedKeys = [
  'NODE_ENV', 'ADMIN_ACCESS_MODE', 'AUTH_MODE', 'PORT',
  'DEFRA_ID_WELL_KNOWN_URL', 'DEFRA_ID_API_AUDIENCE',
  'ENTRA_WELL_KNOWN_URL', 'ENTRA_API_AUDIENCE', 'ENTRA_API_SCOPE'
]

const liveAuthEnvironment = {
  AUTH_MODE: 'live',
  DEFRA_ID_WELL_KNOWN_URL: 'https://defra.example/.well-known/openid-configuration',
  DEFRA_ID_API_AUDIENCE: 'defra-api',
  ENTRA_WELL_KNOWN_URL: 'https://entra.example/.well-known/openid-configuration',
  ENTRA_API_AUDIENCE: 'entra-api',
  ENTRA_API_SCOPE: 'api://entra-api/access_as_user'
}

const discovery = {
  'https://defra.example/.well-known/openid-configuration': {
    issuer: 'https://defra.example', jwks_uri: 'https://defra.example/keys'
  },
  'https://entra.example/.well-known/openid-configuration': {
    issuer: 'https://entra.example', jwks_uri: 'https://entra.example/keys'
  }
}

describe('admin lookup access guard', () => {
  const original = Object.fromEntries(managedKeys.map((key) => [key, process.env[key]]))
  const servers = []

  afterEach(async () => {
    jest.restoreAllMocks()
    await Promise.all(servers.splice(0).map((server) => server.stop()))
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  })

  const start = async (environment) => {
    for (const key of managedKeys) {
      delete process.env[key]
    }
    Object.assign(process.env, { PORT: '3200' }, environment)
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      new Response(JSON.stringify(discovery[url]), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const server = await createServer({ docClient: { send: async () => ({ Items: [] }) } })
    servers.push(server)
    return server
  }

  const adminRoutes = (server) => server.table().filter(({ path }) => path.startsWith('/admin/lookups'))

  test.each([
    ['unset', {}],
    ['none', { ADMIN_ACCESS_MODE: 'none' }]
  ])('production with mode %s registers no admin routes and returns 404', async (_label, extra) => {
    const server = await start({ NODE_ENV: 'production', ...liveAuthEnvironment, ...extra })

    expect(adminRoutes(server)).toEqual([])
    for (const [method, url] of [
      ['GET', '/admin/lookups'],
      ['GET', '/admin/lookups/species'],
      ['POST', '/admin/lookups/species/items'],
      ['PUT', '/admin/lookups/species/items'],
      ['DELETE', '/admin/lookups/species/items?code=A&version=0']
    ]) {
      expect((await server.inject({ method, url })).statusCode).toBe(404)
    }
  })

  test('mode unset outside production registers no admin routes', async () => {
    const server = await start({ NODE_ENV: 'test' })
    expect(adminRoutes(server)).toEqual([])
    expect((await server.inject({ method: 'GET', url: '/admin/lookups' })).statusCode).toBe(404)
  })

  test('mode none outside production registers the routes without sign-in', async () => {
    const server = await start({ NODE_ENV: 'test', ADMIN_ACCESS_MODE: 'none' })

    expect(adminRoutes(server).map(({ method }) => method).sort()).toEqual(['delete', 'get', 'get', 'post', 'put'])
    expect(adminRoutes(server).every(({ settings }) => settings.auth === false)).toBe(true)
  })

  test('mode none outside production needs no bearer token even with live auth', async () => {
    const server = await start({ NODE_ENV: 'test', ADMIN_ACCESS_MODE: 'none', ...liveAuthEnvironment })

    expect((await server.inject({ method: 'GET', url: '/admin/lookups' })).statusCode).toBe(200)
    expect((await server.inject({ method: 'GET', url: '/GetSpecies' })).statusCode).toBe(401)
  })

  test.each(['test', 'production'])('oidc mode fails at start-up (%s)', async (NODE_ENV) => {
    await expect(start({ NODE_ENV, ADMIN_ACCESS_MODE: 'oidc', ...liveAuthEnvironment }))
      .rejects.toThrow('super-admin OIDC not implemented')
  })
})
