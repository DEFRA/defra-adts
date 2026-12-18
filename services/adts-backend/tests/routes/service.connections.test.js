/**
 * Route-level tests for container health (server-side session).
 *
 * Verifies that the /health endpoint returns HTTP statusCode 200.
 *
 */
import { afterAll, afterEach, beforeAll, describe, expect, test, jest } from '@jest/globals'
import { constants } from 'node:http2'
import createServer from '../../src/app.js'

describe('Healthcheck endpoint', () => {
  let server

  beforeAll(async () => {
    process.env.PORT = '3200'
    process.env.SUBMISSIONS_SERVICE_URL = 'http://localhost:3100'

    server = await createServer()
  })

  afterAll(async () => {
    await server.stop()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('should return the health status of host - statusCode 200', async () => {
    const mockHealthResponse = { status: 'UP' }

    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      expect(url).toContain('http://my-target-host.internal:9000/health')
      return new Response(JSON.stringify(mockHealthResponse), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    })

    const response = await server.inject({
      method: 'GET',
      url: '/connection_health?protocol=http&host=my-target-host.internal&port=9000'
    })
    expect(fetch).toHaveBeenCalled()
    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual({ status: 'UP' })
  })

  test('should return error when host status not ok', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      expect(url).toContain('http://my-target-host.internal:9000/health')
      return new Response('Not Found', {
        ok: false,
        status: 404,
      })
    })

    const response = await server.inject({
      method: 'GET',
      url: '/connection_health?protocol=http&host=my-target-host.internal&port=9000'
    })
    expect(fetch).toHaveBeenCalled()
    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual({ message: 'Unable to reach my-target-host.internal  at this time.' })
  })

  test('should return error when host request throws exception', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      expect(url).toContain('http://my-target-host.internal:9000/health')
      throw new Error('Backend unreachable.')
    })

    const response = await server.inject({
      method: 'GET',
      url: '/connection_health?protocol=http&host=my-target-host.internal&port=9000'
    })
    expect(fetch).toHaveBeenCalled()
    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual({ message: 'Unable to reach my-target-host.internal  at this time.' })
  })

  test('should reject request when a required query parameter is missing', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/connection_health?protocol=http&host=my-target-host.internal'
    })

    expect(response.statusCode).toBe(400)
  })

  test('should reject request when a required query parameter is blank', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/connection_health?protocol=%20%20%20&host=my-target-host.internal&port=9000'
    })

    expect(response.statusCode).toBe(400)
  })

  test('reports LIMS reachability through the submissions service', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ status: 'UP' }))

    const response = await server.inject({ method: 'GET', url: '/connection_health/lims' })

    expect(fetch).toHaveBeenCalledWith('http://localhost:3100/health/lims')
    expect(response.statusCode).toBe(constants.HTTP_STATUS_OK)
    expect(response.result).toEqual({ service: 'submissions-service', status: 'UP' })
  })

  test.each([
    ['LIMS is down', () => Response.json({ status: 'DOWN', dependency: 'lims' }, { status: constants.HTTP_STATUS_SERVICE_UNAVAILABLE })],
    ['the response is not JSON', () => new Response('bad', { status: constants.HTTP_STATUS_SERVICE_UNAVAILABLE })]
  ])('returns 503 when %s', async (_name, makeResponse) => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(makeResponse())

    const response = await server.inject({ method: 'GET', url: '/connection_health/lims' })

    expect(response.statusCode).toBe(constants.HTTP_STATUS_SERVICE_UNAVAILABLE)
    expect(response.result.status).toBe('DOWN')
  })

  test('returns 503 when the submissions service is unreachable', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    const response = await server.inject({ method: 'GET', url: '/connection_health/lims' })

    expect(response.statusCode).toBe(constants.HTTP_STATUS_SERVICE_UNAVAILABLE)
    expect(response.result).toEqual({ service: 'submissions-service', status: 'DOWN' })
  })
})
