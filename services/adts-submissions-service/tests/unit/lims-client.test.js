import { afterEach, describe, expect, jest, test } from '@jest/globals'
import { createLimsClient } from '../../src/clients/lims-client.js'

const createClient = (fetchImpl, overrides = {}) => createLimsClient({
  baseUrl: 'https://lims.example.test',
  prefix: '/lims/api',
  timeoutMs: 1000,
  fetchImpl,
  ...overrides
})

describe('LIMS client', () => {
  test('resolves the full URL for a path including the prefix', () => {
    const client = createClient(jest.fn())
    expect(client.resolveUrl('general/getpingOK').href).toBe('https://lims.example.test/lims/api/general/getpingOK')
    expect(() => client.resolveUrl('//evil.test')).toThrow(TypeError)
  })

  afterEach(() => {
    jest.restoreAllMocks()
    jest.useRealTimers()
  })

  test('constructs the configured URL and sends no Authorization header without following redirects', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 }))
    const client = createClient(fetchImpl)

    const response = await client.request('general/getProducts', {
      method: 'GET',
      query: { filter: 'mastitis', species: 'CATTLE' }
    })

    expect(response.status).toBe(200)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, options] = fetchImpl.mock.calls[0]
    expect(String(url)).toBe('https://lims.example.test/lims/api/general/getProducts?filter=mastitis&species=CATTLE')
    expect(options.headers).not.toHaveProperty('authorization')
    expect(options.redirect).toBe('manual')
    expect(options.signal).toBeInstanceOf(AbortSignal)
    expect(options).not.toHaveProperty('dispatcher')
    expect(options).not.toHaveProperty('agent')
  })

  test('rejects HTTP unless the temporary exception is explicitly enabled', async () => {
    const fetchImpl = jest.fn()

    expect(() => createClient(fetchImpl, {
      baseUrl: 'http://lims.example.test'
    })).toThrow(/HTTP.*exception/i)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  test('allows HTTP only for the configured LIMS origin when the exception is enabled', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response('{"status":"UP"}', { status: 200 }))
    const client = createClient(fetchImpl, {
      baseUrl: 'http://lims.example.test',
      allowHttp: true
    })

    await client.request('general/getpingOK')

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(String(fetchImpl.mock.calls[0][0])).toBe('http://lims.example.test/lims/api/general/getpingOK')
  })

  test('rejects absolute paths and traversal outside the configured LIMS origin', async () => {
    const fetchImpl = jest.fn()
    const client = createClient(fetchImpl, {
      baseUrl: 'http://lims.example.test',
      allowHttp: true
    })

    await expect(client.request('https://other.example.test/steal')).rejects.toThrow()
    await expect(client.request('../other')).rejects.toThrow()
    await expect(client.request('%2e%2e/other')).rejects.toThrow()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  test('rejects malformed or credential-bearing base URLs', () => {
    const fetchImpl = jest.fn()

    expect(() => createClient(fetchImpl, { baseUrl: 'ftp://lims.example.test' })).toThrow(/HTTP\(S\) origin/i)
    expect(() => createClient(fetchImpl, { baseUrl: 'https://user@lims.example.test' })).toThrow(/HTTP\(S\) origin/i)
    expect(() => createClient(fetchImpl, { baseUrl: 'https://lims.example.test/?query=1' })).toThrow(/HTTP\(S\) origin/i)
  })

  test('requires a positive integer timeout and a fetch implementation', () => {
    const fetchImpl = jest.fn()

    expect(() => createClient(fetchImpl, { timeoutMs: 0 })).toThrow(/positive integer/i)
    expect(() => createClient(null)).toThrow(/fetch implementation is required/i)
  })

  test.each([
    ['negative maximum retries', { maxRetries: -1 }],
    ['fractional maximum retries', { maxRetries: 1.5 }],
    ['negative retry base delay', { retryBaseDelayMs: -1 }],
    ['fractional retry base delay', { retryBaseDelayMs: 1.5 }],
    ['negative retry maximum delay', { retryMaxDelayMs: -1 }],
    ['fractional retry maximum delay', { retryMaxDelayMs: 1.5 }]
  ])('rejects %s', (_description, overrides) => {
    expect(() => createClient(jest.fn(), overrides)).toThrow(/non-negative integer/i)
  })

  test('sends a JSON body and preserves explicitly supplied headers', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response('{"draftId":"DRAFT-1"}', { status: 201 }))
    const client = createClient(fetchImpl, { prefix: '' })

    await client.request('submissions/createUpdateDraftSubmission', {
      method: 'POST',
      headers: { 'x-request-id': 'request-1' },
      body: { pvsId: 'PVS001' }
    })

    const [url, options] = fetchImpl.mock.calls[0]
    expect(String(url)).toBe('https://lims.example.test/submissions/createUpdateDraftSubmission')
    expect(options.headers['content-type']).toBe('application/json')
    expect(options.headers['x-request-id']).toBe('request-1')
    expect(options.body).toBe('{"pvsId":"PVS001"}')
  })

  test('retries transport failures up to the configured maximum', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('connection reset'))
    const client = createClient(fetchImpl, {
      maxRetries: 2,
      retryBaseDelayMs: 0,
      retryMaxDelayMs: 0
    })

    await expect(client.request('general/getpingOK')).rejects.toThrow('connection reset')
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  test('retries transient HTTP responses using capped exponential backoff', async () => {
    jest.useFakeTimers()
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }))
    const client = createClient(fetchImpl, {
      maxRetries: 2,
      retryBaseDelayMs: 100,
      retryMaxDelayMs: 150
    })

    const request = client.request('general/getpingOK')
    await jest.advanceTimersByTimeAsync(99)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await jest.advanceTimersByTimeAsync(1)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    await jest.advanceTimersByTimeAsync(149)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    await jest.advanceTimersByTimeAsync(1)

    await expect(request).resolves.toMatchObject({ status: 200 })
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  test('does not retry non-transient HTTP responses', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response('bad request', { status: 400 }))
    const client = createClient(fetchImpl)

    const response = await client.request('general/getpingOK')

    expect(response.status).toBe(400)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  test('aborts the upstream request at the configured deadline when retries are disabled', async () => {
    const fetchImpl = jest.fn((_url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    }))
    const client = createClient(fetchImpl, { timeoutMs: 5, maxRetries: 0 })

    await expect(client.request('general/getpingOK')).rejects.toThrow()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})
