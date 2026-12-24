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

describe('admin information message access guard', () => {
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
    const server = await createServer({ docClient: { send: async () => ({}) } })
    servers.push(server)
    return server
  }

  const routes = (server) => server.table().filter(({ path }) => path === '/admin/information-message')
  const request = (server, method) => server.inject({
    method,
    url: '/admin/information-message',
    ...(method === 'PUT' && { payload: { title: 'x' } })
  })

  test.each([
    ['production with mode none', { NODE_ENV: 'production', ADMIN_ACCESS_MODE: 'none', ...liveAuthEnvironment }],
    ['production with mode unset', { NODE_ENV: 'production', ...liveAuthEnvironment }],
    ['mode unset outside production', { NODE_ENV: 'test' }]
  ])('%s registers no routes and returns 404', async (_label, environment) => {
    const server = await start(environment)

    expect(routes(server)).toEqual([])
    expect((await request(server, 'GET')).statusCode).toBe(404)
    expect((await request(server, 'PUT')).statusCode).toBe(404)
  })

  test('mode none outside production registers the routes without sign-in', async () => {
    const server = await start({ NODE_ENV: 'test', ADMIN_ACCESS_MODE: 'none' })

    expect(routes(server).map(({ method }) => method).sort()).toEqual(['get', 'put'])
    expect(routes(server).every(({ settings }) => settings.auth === false)).toBe(true)
  })
})
