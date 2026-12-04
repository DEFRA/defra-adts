import { jest } from '@jest/globals'
import createServer from '../../../src/app.js'

export const jsonResponse = (body, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })

export const speciesItems = [
  { position: 1, code: 'CATTLE', version: 0, values: { description: 'Cattle', mostCommon: true, isAvian: false, isMammal: true, isRuminant: true, index: 0 } },
  { position: 2, code: 'SHEEP', version: 2, values: { description: 'Sheep', mostCommon: false, isAvian: false, isMammal: true, isRuminant: true, index: 1 } }
]

export const breedItems = [
  { position: 1, code: 'ANGUS', speciesCode: 'CATTLE', version: 0, values: { description: 'Aberdeen Angus', index: 0 } }
]

export const pageBody = (items, overrides = {}) => ({
  page: 1, pageCount: 1, pageSize: 50, total: items.length, items, ...overrides
})

export const startServer = async (env = {}) => {
  process.env.PORT = '3000'
  process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
  process.env.BACKEND_SERVICE_URL = 'http://backend.test'
  process.env.ADMIN_ACCESS_MODE = 'none'
  Object.assign(process.env, env)
  return createServer()
}

// Routes fetch calls to handlers keyed by "METHOD path"; the handler receives the URL and parsed body.
export const mockBackend = (handlers) => {
  const calls = []
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
    const parsed = new URL(url)
    const method = options.method || 'GET'
    const key = `${method} ${parsed.pathname}`
    const body = options.body ? JSON.parse(options.body) : undefined
    calls.push({ key, url: parsed, body, headers: options.headers })
    const handler = handlers[key]
    if (!handler) {
      throw new Error(`Unexpected backend call ${key}`)
    }
    return handler({ url: parsed, body })
  })
  return calls
}
