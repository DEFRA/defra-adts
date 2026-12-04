import { jest } from '@jest/globals'
import createServer from '../../src/app.js'
import { createFakeTable, referenceItem } from './fakeReferenceTable.js'

export const speciesItems = () => [
  referenceItem('SPECIES', { code: 'CATTLE', index: 0, description: 'Cattle', mostCommon: true, isAvian: false, isMammal: true, isRuminant: true, GSI2PK: 'NAME#SPECIES', GSI2SK: 'cattle' }),
  referenceItem('SPECIES', { code: 'CHICKEN', index: 1, description: 'Chicken', mostCommon: true, isAvian: true, isMammal: false, isRuminant: false, version: 2, GSI2PK: 'NAME#SPECIES', GSI2SK: 'chicken' }),
  referenceItem('SPECIES', { code: 'SHEEP', index: 2, description: 'Sheep', mostCommon: false, isAvian: false, isMammal: true, isRuminant: true, GSI2PK: 'NAME#SPECIES', GSI2SK: 'sheep' })
]

export const breedItems = () => [
  referenceItem('SPECIES_ANIMAL_BREED', { code: 'HOL', speciesCode: 'CATTLE', index: 1, description: 'Holstein' }),
  referenceItem('SPECIES_ANIMAL_BREED', { code: 'ANG', speciesCode: 'CATTLE', index: 2, description: 'Angus' })
]

const adminEnvironment = { NODE_ENV: 'test', ADMIN_ACCESS_MODE: 'none', PORT: '3200' }

// Starts a server in admin-enabled mode backed by the in-memory table and silences the audit log.
export const startAdminServer = async (seed = []) => {
  const previous = Object.fromEntries(Object.keys(adminEnvironment).map((key) => [key, process.env[key]]))
  Object.assign(process.env, adminEnvironment)
  const table = createFakeTable(seed)
  const server = await createServer({ docClient: table.docClient })
  const info = jest.spyOn(console, 'info').mockImplementation(() => {})
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})

  return {
    server,
    table,
    info,
    error,
    stop: async () => {
      await server.stop()
      info.mockRestore()
      error.mockRestore()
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

export const auditEvents = (info) => info.mock.calls.map(([line]) => JSON.parse(line))
