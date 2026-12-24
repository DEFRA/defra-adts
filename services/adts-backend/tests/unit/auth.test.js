import { afterEach, describe, expect, jest, test } from '@jest/globals'
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT
} from 'jose'
import { registerAuthentication, verifyAccessToken } from '../../src/auth.js'
import Hapi from '@hapi/hapi'
import createServer from '../../src/app.js'

const liveAuthEnvironment = {
  NODE_ENV: 'test',
  AUTH_MODE: 'live',
  DEFRA_ID_WELL_KNOWN_URL: 'https://defra.example/.well-known/openid-configuration',
  DEFRA_ID_API_AUDIENCE: 'defra-api',
  ENTRA_WELL_KNOWN_URL: 'https://entra.example/.well-known/openid-configuration',
  ENTRA_API_AUDIENCE: 'entra-api',
  ENTRA_API_SCOPE: 'api://entra-api/access_as_user'
}

const setLiveAuthEnvironment = (overrides = {}) => {
  const values = { ...liveAuthEnvironment, ...overrides }
  const original = Object.fromEntries(
    Object.keys(values).map((name) => [name, process.env[name]])
  )
  Object.assign(process.env, values)

  return () => {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) {
        delete process.env[name]
      } else {
        process.env[name] = value
      }
    }
  }
}

const mockDiscoveryFetch = (status = 200, metadata = {
  issuer: 'https://identity.example',
  jwks_uri: 'https://identity.example/jwks'
}) => jest.spyOn(globalThis, 'fetch').mockImplementation(async () =>
  new Response(JSON.stringify(metadata), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
)

const createSignedToken = async (payload) => {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const provider = {
    issuer: 'https://identity.example',
    audience: 'adts-api',
    jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
  }
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(provider.issuer)
    .setAudience(provider.audience)
    .setSubject('subject-123')
    .setExpirationTime('5m')
    .sign(privateKey)

  return { token, provider }
}

describe('backend OIDC authentication', () => {
  const originalNodeEnv = process.env.NODE_ENV
  const originalAuthMode = process.env.AUTH_MODE

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV
    } else {
      process.env.NODE_ENV = originalNodeEnv
    }
    if (originalAuthMode === undefined) {
      delete process.env.AUTH_MODE
    } else {
      process.env.AUTH_MODE = originalAuthMode
    }
  })

  test('validates issuer, audience, and scope before returning the authenticated identity', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const jwks = createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
    const provider = {
      issuer: 'https://identity.example',
      audience: 'adts-api',
      requiredScope: 'access_as_user',
      jwks
    }
    const token = await new SignJWT({
      scp: 'openid access_as_user',
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      firstName: 'Alex',
      lastName: 'Morgan',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-123',
        organisationId: 'organisation-456'
      }]
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(provider.issuer)
      .setAudience(provider.audience)
      .setSubject('subject-123')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [provider])).resolves.toEqual({
      issuer: provider.issuer,
      subject: 'subject-123',
      customerId: 'customer-123',
      roles: [],
      firstName: 'Alex',
      lastName: 'Morgan',
      organisationId: 'organisation-456'
    })
  })

  test('resolves the organisation from a string relationship claim', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const provider = {
      issuer: 'https://identity.example',
      audience: 'adts-api',
      jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
    }
    const token = await new SignJWT({
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: ['relationship-123:organisation-456']
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(provider.issuer)
      .setAudience(provider.audience)
      .setSubject('subject-123')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [provider]))
      .resolves.toMatchObject({ organisationId: 'organisation-456' })
  })

  test('rejects a token without a uniquely matching organisation', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const provider = {
      issuer: 'https://identity.example',
      audience: 'adts-api',
      jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
    }
    const token = await new SignJWT({
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-456',
        organisationId: 'organisation-456'
      }]
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(provider.issuer)
      .setAudience(provider.audience)
      .setSubject('subject-123')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [provider]))
      .rejects.toThrow('Expected one organisation for current relationship relationship-123; found 0')
  })

  test('rejects a token without the identity claims required for mapping creation', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const provider = {
      issuer: 'https://identity.example',
      audience: 'adts-api',
      jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
    }
    const token = await new SignJWT({
      id: 'customer-123',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-123',
        organisationId: 'organisation-456'
      }]
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(provider.issuer)
      .setAudience(provider.audience)
      .setSubject('subject-123')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [provider]))
      .rejects.toThrow('Token user claims are missing or invalid')
  })

  test.each([
    ['a missing customer ID', { id: undefined }],
    ['an empty customer ID', { id: '' }],
    ['an empty email', { email: '' }],
    ['a non-array roles claim', { roles: 'veterinarian' }],
    ['a missing current relationship ID', { currentRelationshipId: undefined }],
    ['an empty current relationship ID', { currentRelationshipId: '' }],
    ['a non-array relationships claim', { relationships: 'relationship-123:organisation-456' }]
  ])('rejects a token with %s', async (_description, overrides) => {
    const { token, provider } = await createSignedToken({
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-123',
        organisationId: 'organisation-456'
      }],
      ...overrides
    })

    await expect(verifyAccessToken(token, [provider]))
      .rejects.toThrow('Token user claims are missing or invalid')
  })

  test.each([
    [
      'multiple matching relationships',
      {
        relationships: [
          { relationshipId: 'relationship-123', organisationId: 'organisation-456' },
          { relationshipId: 'relationship-123', organisationId: 'organisation-789' }
        ]
      },
      'Expected one organisation for current relationship relationship-123; found 2'
    ],
    [
      'a matching relationship without an organisation ID',
      {
        relationships: [{ relationshipId: 'relationship-123' }]
      },
      'Organisation ID is missing for current relationship relationship-123'
    ],
    [
      'a string relationship with an empty organisation ID',
      {
        relationships: ['relationship-123:']
      },
      'Organisation ID is missing for current relationship relationship-123'
    ]
  ])('rejects a token with %s', async (_description, overrides, error) => {
    const { token, provider } = await createSignedToken({
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-123',
        organisationId: 'organisation-456'
      }],
      ...overrides
    })

    await expect(verifyAccessToken(token, [provider])).rejects.toThrow(error)
  })

  test('rejects a token with a matching relationship string that is not a well-formed id:org value', async () => {
    const { token, provider } = await createSignedToken({
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: ['relationship-123']
    })

    await expect(verifyAccessToken(token, [provider]))
      .rejects.toThrow('Organisation ID is missing for current relationship relationship-123')
  })

  test('rejects a whitespace-only organisation ID with a TypeError', async () => {
    const { token, provider } = await createSignedToken({
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-123',
        organisationId: '   '
      }]
    })

    await expect(verifyAccessToken(token, [provider])).rejects.toThrow(TypeError)
    await expect(verifyAccessToken(token, [provider]))
      .rejects.toThrow('Organisation ID is missing for current relationship relationship-123')
  })

  test('defaults roles to an empty array when the claim is omitted', async () => {
    const { token, provider } = await createSignedToken({
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-123',
        organisationId: 'organisation-456'
      }]
    })

    await expect(verifyAccessToken(token, [provider])).resolves.toMatchObject({ roles: [] })
  })

  test('exposes the configured authentication mode to route handlers', async () => {
    const restoreEnvironment = setLiveAuthEnvironment()
    const fetchMock = mockDiscoveryFetch()
    const server = Hapi.server()

    try {
      await registerAuthentication(server)
      expect(server.app.authMode).toBe('live')
    } finally {
      fetchMock.mockRestore()
      restoreEnvironment()
    }
  })

  test('rejects a token with an unexpected audience', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const provider = {
      issuer: 'https://identity.example',
      audience: 'adts-api',
      requiredScope: 'access_as_user',
      jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
    }
    const token = await new SignJWT({ scp: 'openid' })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(provider.issuer)
      .setAudience('another-api')
      .setSubject('subject-123')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [provider])).rejects.toThrow()
  })

  test('rejects a token from an untrusted issuer', async () => {
    const { privateKey } = await generateKeyPair('RS256')
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('https://untrusted.example')
      .setAudience('adts-api')
      .setSubject('subject-123')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [
      { issuer: 'https://identity.example', audience: 'adts-api' }
    ])).rejects.toThrow('Token issuer is not trusted')
  })

  test('rejects a token without a subject', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('https://identity.example')
      .setAudience('adts-api')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [{
      issuer: 'https://identity.example',
      audience: 'adts-api',
      jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
    }])).rejects.toThrow('Token subject is missing')
  })

  test('accepts tokens without a required scope and returns token roles', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const provider = {
      issuer: 'https://identity.example',
      audience: 'adts-api',
      jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
    }
    const token = await new SignJWT({
      roles: ['veterinarian'],
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-123',
        organisationId: 'organisation-456'
      }]
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(provider.issuer)
      .setAudience(provider.audience)
      .setSubject('subject-123')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [provider])).resolves.toMatchObject({
      roles: ['veterinarian']
    })
  })

  test('rejects a token with the expected audience but without the API scope', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const provider = {
      issuer: 'https://identity.example',
      audience: 'adts-api',
      requiredScope: 'access_as_user',
      jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
    }
    const token = await new SignJWT({
      scp: 'openid',
      id: 'customer-123',
      email: 'alex.morgan@example.test',
      currentRelationshipId: 'relationship-123',
      relationships: [{
        relationshipId: 'relationship-123',
        organisationId: 'organisation-456'
      }]
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(provider.issuer)
      .setAudience(provider.audience)
      .setSubject('subject-123')
      .setExpirationTime('5m')
      .sign(privateKey)

    await expect(verifyAccessToken(token, [provider]))
      .rejects.toThrow('Token does not contain the required API scope')
  })

  test('rejects mock authentication in production', async () => {
    process.env.NODE_ENV = 'production'
    process.env.AUTH_MODE = 'mock'

    await expect(registerAuthentication(Hapi.server()))
      .rejects.toThrow('AUTH_MODE must be "live" in production')
  })

  test('provides complete identity details for local mock authentication', async () => {
    process.env.NODE_ENV = 'test'
    process.env.AUTH_MODE = 'mock'
    const server = Hapi.server()

    try {
      await registerAuthentication(server)
      server.route({
        method: 'GET',
        path: '/private',
        handler: (request) => request.auth.credentials
      })
      await server.initialize()

      const response = await server.inject({ method: 'GET', url: '/private' })

      expect(response.statusCode).toBe(200)
      expect(response.result).toMatchObject({
        subject: 'mock-user',
        customerId: 'mock-user',
        organisationId: 'local-mock-organisation',
        firstName: 'Local',
        lastName: 'Mock User'
      })
    } finally {
      await server.stop()
    }
  })

  test('rejects an unsupported authentication mode', async () => {
    process.env.NODE_ENV = 'test'
    process.env.AUTH_MODE = 'disabled'

    await expect(registerAuthentication(Hapi.server()))
      .rejects.toThrow('AUTH_MODE must be set to "mock" or "live"')
  })

  test('warns about missing live token validation configuration and continues', async () => {
    const restoreEnvironment = setLiveAuthEnvironment()
    const fetchSpy = mockDiscoveryFetch()
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
    delete process.env.ENTRA_API_SCOPE

    try {
      await registerAuthentication(Hapi.server())

      expect(warnSpy).toHaveBeenCalledWith(
        'Missing live token validation configuration: ENTRA_API_SCOPE'
      )
    } finally {
      warnSpy.mockRestore()
      fetchSpy.mockRestore()
      restoreEnvironment()
    }
  })

  test('loads the localhost Defra ID stub without requiring Entra configuration', async () => {
    const restoreEnvironment = setLiveAuthEnvironment({
      NODE_ENV: 'development',
      AUTH_ALLOW_INSECURE_LOCAL: 'true',
      DEFRA_ID_WELL_KNOWN_URL: 'http://localhost:3400/cdp-defra-id-stub/.well-known/openid-configuration',
      DEFRA_ID_API_AUDIENCE: 'local-client'
    })
    const fetchSpy = mockDiscoveryFetch(200, {
      issuer: 'http://localhost:3400/cdp-defra-id-stub',
      jwks_uri: 'http://localhost:3400/cdp-defra-id-stub/.well-known/jwks.json'
    })
    delete process.env.ENTRA_WELL_KNOWN_URL
    delete process.env.ENTRA_API_AUDIENCE
    delete process.env.ENTRA_API_SCOPE

    try {
      await expect(registerAuthentication(Hapi.server())).resolves.toBeUndefined()
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    } finally {
      fetchSpy.mockRestore()
      restoreEnvironment()
    }
  })

  test('does not allow insecure non-local identity URLs in local stub mode', async () => {
    const restoreEnvironment = setLiveAuthEnvironment({
      NODE_ENV: 'development',
      AUTH_ALLOW_INSECURE_LOCAL: 'true',
      DEFRA_ID_WELL_KNOWN_URL: 'http://identity.example/.well-known/openid-configuration',
      DEFRA_ID_API_AUDIENCE: 'local-client'
    })

    try {
      await expect(registerAuthentication(Hapi.server()))
        .rejects.toThrow('Defra ID OIDC discovery URL must use HTTPS')
    } finally {
      restoreEnvironment()
    }
  })

  test.each([
    [
      'non-HTTPS discovery URLs',
      { DEFRA_ID_WELL_KNOWN_URL: 'http://defra.example/.well-known/openid-configuration' },
      200,
      {},
      'Defra ID OIDC discovery URL must use HTTPS'
    ],
    [
      'failed discovery responses',
      {},
      503,
      {},
      'Defra ID OIDC discovery failed with status 503'
    ],
    [
      'discovery metadata without an issuer',
      {},
      200,
      { jwks_uri: 'https://identity.example/jwks' },
      'Defra ID OIDC discovery response is missing issuer or jwks_uri'
    ],
    [
      'non-HTTPS issuer metadata',
      {},
      200,
      { issuer: 'http://identity.example', jwks_uri: 'https://identity.example/jwks' },
      'Defra ID OIDC issuer and JWKS URL must use HTTPS'
    ]
  ])('rejects %s', async (_description, envOverrides, status, metadata, error) => {
    const restoreEnvironment = setLiveAuthEnvironment(envOverrides)
    const fetchSpy = mockDiscoveryFetch(status, metadata)

    try {
      await expect(registerAuthentication(Hapi.server())).rejects.toThrow(error)
    } finally {
      fetchSpy.mockRestore()
      restoreEnvironment()
    }
  })

  test('rejects malformed or invalid bearer credentials', async () => {
    const restoreEnvironment = setLiveAuthEnvironment()
    const fetchSpy = mockDiscoveryFetch()
    const server = Hapi.server()

    try {
      await registerAuthentication(server)
      server.route({ method: 'GET', path: '/private', handler: () => 'ok' })
      await server.initialize()

      const cases = [
        [undefined, 'Bearer access token is required'],
        ['Basic token', 'Bearer access token is required'],
        ['Bearer    ', 'Bearer access token is required'],
        ['Bearer token extra', 'Bearer access token is required'],
        ['Bearer invalid-token', 'Access token is invalid']
      ]

      for (const [authorization, message] of cases) {
        const headers = authorization === undefined ? {} : { authorization }
        const response = await server.inject({ method: 'GET', url: '/private', headers })

        expect(response.statusCode).toBe(401)
        expect(response.result.message).toBe(message)
      }
    } finally {
      await server.stop()
      fetchSpy.mockRestore()
      restoreEnvironment()
    }
  })

  test('loads Entra discovery metadata from the configured well-known URL', async () => {
    const originalEnv = Object.fromEntries([
      'DEFRA_ID_WELL_KNOWN_URL',
      'DEFRA_ID_API_AUDIENCE',
      'ENTRA_WELL_KNOWN_URL',
      'ENTRA_TENANT_ID',
      'ENTRA_API_AUDIENCE',
      'ENTRA_API_SCOPE'
    ].map((name) => [name, process.env[name]]))
    const entraWellKnownUrl =
      'https://login.microsoftonline.com/tenant-123/v2.0/.well-known/openid-configuration'
    const discoveryResponses = {
      'https://defra.example/.well-known/openid-configuration': {
        issuer: 'https://defra.example',
        jwks_uri: 'https://defra.example/jwks'
      },
      [entraWellKnownUrl]: {
        issuer: 'https://login.microsoftonline.com/tenant-123/v2.0',
        jwks_uri: 'https://login.microsoftonline.com/tenant-123/discovery/v2.0/keys'
      }
    }

    process.env.NODE_ENV = 'test'
    process.env.AUTH_MODE = 'live'
    process.env.DEFRA_ID_WELL_KNOWN_URL =
      'https://defra.example/.well-known/openid-configuration'
    process.env.DEFRA_ID_API_AUDIENCE = 'defra-api'
    process.env.ENTRA_WELL_KNOWN_URL = entraWellKnownUrl
    delete process.env.ENTRA_TENANT_ID
    process.env.ENTRA_API_AUDIENCE = 'entra-api'
    process.env.ENTRA_API_SCOPE = 'api://entra-api/access_as_user'
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      new Response(JSON.stringify(discoveryResponses[url]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    )

    try {
      await registerAuthentication(Hapi.server())

      expect(fetchSpy).toHaveBeenCalledWith(entraWellKnownUrl)
    } finally {
      fetchSpy.mockRestore()
      for (const [name, value] of Object.entries(originalEnv)) {
        if (value === undefined) {
          delete process.env[name]
        } else {
          process.env[name] = value
        }
      }
    }
  })

  test('denies clients and submissions when the CI user has no LIMS mapping', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({}) }
    const server = await createServer({ docClient })

    try {
      const clients = await server.inject({ method: 'GET', url: '/GetClients' })
      const submissions = await server.inject({
        method: 'GET',
        url: '/submissions?status=submitted'
      })

      expect(clients.statusCode).toBe(403)
      expect(clients.result).toEqual({
        code: 'LIMS_ID_NOT_CONFIGURED',
        error: 'The organisation is not associated with a LIMS practice'
      })
      expect(submissions.statusCode).toBe(403)
      expect(submissions.result).toEqual({
        code: 'LIMS_ID_NOT_CONFIGURED',
        error: 'The organisation is not associated with a LIMS practice'
      })
    } finally {
      await server.stop()
    }
  })
})
