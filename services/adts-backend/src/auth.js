import Boom from '@hapi/boom'
import { createRemoteJWKSet, decodeJwt, jwtVerify } from 'jose'

const AUTH_STRATEGY = 'oidc-bearer'

const isLocalStubMode = () =>
  process.env.NODE_ENV === 'development' &&
  process.env.AUTH_ALLOW_INSECURE_LOCAL === 'true'

const isAllowedIdentityUrl = (value) => {
  const url = new URL(value)
  return url.protocol === 'https:' ||
    (isLocalStubMode() && url.protocol === 'http:' && url.hostname === 'localhost')
}

const parseBearerToken = (authorization) => {
  if (typeof authorization !== 'string') {
    return undefined
  }

  const header = authorization.trim()
  const separator = header.indexOf(' ')
  if (separator <= 0) {
    return undefined
  }

  const scheme = header.slice(0, separator)
  const token = header.slice(separator).trim()
  if (
    scheme.toLowerCase() !== 'bearer' ||
    !token ||
    token.includes(' ') ||
    token.includes('\t')
  ) {
    return undefined
  }

  return token
}

const loadProvider = async ({ name, discoveryUrl, audience, requiredScope }) => {
  if (!isAllowedIdentityUrl(discoveryUrl)) {
    throw new Error(`${name} OIDC discovery URL must use HTTPS`)
  }

  const response = await fetch(discoveryUrl)
  if (!response.ok) {
    throw new Error(`${name} OIDC discovery failed with status ${response.status}`)
  }

  const metadata = await response.json()
  if (!metadata.issuer || !metadata.jwks_uri) {
    throw new Error(`${name} OIDC discovery response is missing issuer or jwks_uri`)
  }
  if (!isAllowedIdentityUrl(metadata.issuer) || !isAllowedIdentityUrl(metadata.jwks_uri)) {
    throw new Error(`${name} OIDC issuer and JWKS URL must use HTTPS`)
  }

  return {
    name,
    issuer: metadata.issuer,
    audience,
    requiredScope,
    jwks: createRemoteJWKSet(new URL(metadata.jwks_uri))
  }
}

const loadProviders = async () => {
  const defraVariables = [
    'DEFRA_ID_WELL_KNOWN_URL',
    'DEFRA_ID_API_AUDIENCE'
  ]
  const entraVariables = [
    'ENTRA_WELL_KNOWN_URL',
    'ENTRA_API_AUDIENCE',
    'ENTRA_API_SCOPE'
  ]
  const requiredVariables = isLocalStubMode()
    ? defraVariables
    : [...defraVariables, ...entraVariables]
  const missing = requiredVariables.filter((name) => !process.env[name])
  if (missing.length) {
    // throw new Error(`Missing live token validation configuration: ${missing.join(', ')}`)
    console.warn(`Missing live token validation configuration: ${missing.join(', ')}`)
    missing.forEach((itemName) => {
      process.env[itemName] = ''
    })
  }

  const defraProvider = loadProvider({
    name: 'Defra ID',
    discoveryUrl: process.env.DEFRA_ID_WELL_KNOWN_URL,
    audience: process.env.DEFRA_ID_API_AUDIENCE
  })

  if (isLocalStubMode()) {
    return [await defraProvider]
  }

  return Promise.all([
    defraProvider,
    loadProvider({
      name: 'Entra ID',
      discoveryUrl: process.env.ENTRA_WELL_KNOWN_URL,
      audience: process.env.ENTRA_API_AUDIENCE,
      requiredScope: process.env.ENTRA_API_SCOPE.split('/').at(-1).trim()
    })
  ])
}

const getCurrentOrganisationId = (payload) => {
  const { currentRelationshipId, relationships } = payload

  const matchingRelationships = relationships.filter((relationship) => {
    if (typeof relationship === 'string') {
      return relationship.split(':')[0] === currentRelationshipId
    }

    return (
      relationship &&
      typeof relationship === 'object' &&
      relationship.relationshipId === currentRelationshipId
    )
  })

  if (matchingRelationships.length !== 1) {
    throw new Error(
      `Expected one organisation for current relationship ${currentRelationshipId}; ` +
        `found ${matchingRelationships.length}`
    )
  }

  const selectedRelationship = matchingRelationships[0]
  const organisationId = typeof selectedRelationship === 'string'
    ? selectedRelationship.split(':')[1]
    : selectedRelationship.organisationId

  if (typeof organisationId !== 'string' || !organisationId.trim()) {
    throw new TypeError(`Organisation ID is missing for current relationship ${currentRelationshipId}`)
  }

  return organisationId
}

const isNonEmptyString = (value) => typeof value === 'string' && value.length > 0

const validateUserClaims = (payload) => {
  const hasValidIdentity = isNonEmptyString(payload.id) && isNonEmptyString(payload.email)
  const hasValidRoles = payload.roles === undefined || Array.isArray(payload.roles)
  const hasValidRelationships =
    isNonEmptyString(payload.currentRelationshipId) && Array.isArray(payload.relationships)

  if (!hasValidIdentity || !hasValidRoles || !hasValidRelationships) {
    throw new TypeError('Token user claims are missing or invalid')
  }
}

const validateRequiredScope = (payload, requiredScope) => {
  if (requiredScope && !String(payload.scp || '').split(/\s+/).includes(requiredScope)) {
    throw new Error('Token does not contain the required API scope')
  }
}

export const verifyAccessToken = async (token, providers) => {
  const unverified = decodeJwt(token)
  const provider = providers.find(({ issuer }) => issuer === unverified.iss)
  if (!provider) {
    throw new Error('Token issuer is not trusted')
  }

  const { payload } = await jwtVerify(token, provider.jwks, {
    issuer: provider.issuer,
    audience: provider.audience
  })

  if (!isNonEmptyString(payload.sub)) {
    throw new TypeError('Token subject is missing')
  }

  validateUserClaims(payload)
  const organisationId = getCurrentOrganisationId(payload)
  validateRequiredScope(payload, provider.requiredScope)

  return {
    issuer: provider.issuer,
    subject: payload.sub,
    customerId: payload.id,
    ...(typeof payload.name === 'string' && payload.name.trim() && {
      name: payload.name.trim()
    }),
    roles: payload.roles ?? [],
    firstName: payload.firstName,
    lastName: payload.lastName,
    organisationId
  }
}

export const registerAuthentication = async (server) => {
  const mode = process.env.AUTH_MODE || (process.env.NODE_ENV === 'production' ? 'live' : 'mock')
  if (mode !== 'mock' && mode !== 'live') {
    throw new Error('AUTH_MODE must be set to "mock" or "live"')
  }
  if (process.env.NODE_ENV === 'production' && mode !== 'live') {
    throw new Error('AUTH_MODE must be "live" in production')
  }

  const providers = mode === 'live' ? await loadProviders() : []
  const isNonProduction = process.env.NODE_ENV !== 'production'

  server.auth.scheme(AUTH_STRATEGY, () => ({
    async authenticate (request, h) {
      if (mode === 'mock') {
        const subject = isNonProduction
          ? process.env.AUTH_MOCK_SUBJECT?.trim() || 'mock-user'
          : 'mock-user'
        return h.authenticated({
          credentials: {
            issuer: 'local-mock',
            subject,
            customerId: subject,
            organisationId: 'local-mock-organisation',
            firstName: 'Local',
            lastName: 'Mock User',
            name: 'Local ADTS user',
            roles: []
          }
        })
      }

      const token = parseBearerToken(request.headers.authorization)
      if (!token) {
        throw Boom.unauthorized('Bearer access token is required')
      }

      try {
        return h.authenticated({
          credentials: await verifyAccessToken(token, providers)
        })
      } catch {
        throw Boom.unauthorized('Access token is invalid')
      }
    }
  }))
  server.auth.strategy(AUTH_STRATEGY, AUTH_STRATEGY)
  server.auth.default(AUTH_STRATEGY)
  server.app.authMode = mode
}
