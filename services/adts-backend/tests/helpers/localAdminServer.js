import { jest } from '@jest/globals'
import createServer from '../../src/app.js'

const testEnvironment = {
  NODE_ENV: 'test',
  ADMIN_ACCESS_MODE: 'none',
  PORT: '3200',
  DYNAMODB_ENDPOINT: 'http://localhost:8000',
  AWS_REGION: 'eu-west-2',
  AWS_ACCESS_KEY_ID: 'local',
  AWS_SECRET_ACCESS_KEY: 'local'
}

// Starts the real server against the local DynamoDB; callers clean up the unique items they create.
export const startLocalAdminServer = async () => {
  const previous = Object.fromEntries(Object.keys(testEnvironment).map((key) => [key, process.env[key]]))
  Object.assign(process.env, testEnvironment)
  const server = await createServer()
  const info = jest.spyOn(console, 'info').mockImplementation(() => {})

  return {
    server,
    stop: async () => {
      await server.stop()
      info.mockRestore()
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) {
          delete process.env[key]
        } else {
          process.env[key] = value
        }
      }
    }
  }
}

export const uniqueCode = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`.toUpperCase()

export const findItem = async (server, type, code) => {
  const { result } = await server.inject({ method: 'GET', url: `/admin/lookups/${type}?pageSize=all&search=${encodeURIComponent(code)}` })
  return result.items.find((item) => item.code === code)
}

export const removeItem = async (server, type, item) => {
  const query = new URLSearchParams({ code: item.code, version: item.version, ...(item.speciesCode && { speciesCode: item.speciesCode }) })
  return server.inject({ method: 'DELETE', url: `/admin/lookups/${type}/items?${query}` })
}
