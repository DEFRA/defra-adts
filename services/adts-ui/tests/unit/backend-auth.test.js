import { afterEach, describe, expect, jest, test } from '@jest/globals'
import { fetchFromBackend, getBackendHeaders } from '../../src/backend/auth.js'

const createRequest = (session, authMode) => ({
  server: {
    app: {
      authMode,
      getAuthSession: () => session
    }
  }
})

describe('backend authentication headers', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('returns the session access token as a bearer header', () => {
    expect(getBackendHeaders(createRequest({ token: 'access-token' }, 'live')))
      .toEqual({ Authorization: 'Bearer access-token' })
  })

  test('returns no authorization header in mock mode without a token', () => {
    expect(getBackendHeaders(createRequest({}, 'mock'))).toEqual({})
  })

  test('requires an access token in live mode', () => {
    expect(() => getBackendHeaders(createRequest({}, 'live')))
      .toThrow('Authenticated access token is missing')
  })

  test('forwards request options and the authenticated token to backend mutations', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 204 })
    )

    await fetchFromBackend(
      'http://backend.example/drafts/draft-123',
      createRequest({ token: 'access-token' }, 'live'),
      { 'x-request-id': 'request-123' },
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      }
    )

    expect(fetchMock).toHaveBeenCalledWith(
      'http://backend.example/drafts/draft-123',
      {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer access-token',
          'x-request-id': 'request-123'
        }
      }
    )
  })
})
