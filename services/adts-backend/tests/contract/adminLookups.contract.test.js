import { afterAll, beforeAll, describe, expect, test } from '@jest/globals'
import { breedItems, speciesItems, startAdminServer } from '../helpers/adminServer.js'

// Checks responses against specs/004-lookup-data-admin/contracts/backend-admin-api.md
describe('Backend admin lookup API contract', () => {
  let admin

  beforeAll(async () => {
    admin = await startAdminServer([...speciesItems(), ...breedItems()])
  })

  afterAll(() => admin.stop())

  const inject = (method, url, payload) => admin.server.inject({ method, url, payload })

  test('GET /admin/lookups items are { number, label, code }', async () => {
    const { result } = await inject('GET', '/admin/lookups')

    expect(result.every((entry) => Object.keys(entry).sort().join() === 'code,label,number')).toBe(true)
  })

  test('GET /admin/lookups/{type} has the documented envelope and item shape', async () => {
    const { result } = await inject('GET', '/admin/lookups/species')

    expect(Object.keys(result).sort()).toEqual(['fields', 'items', 'label', 'page', 'pageCount', 'pageSize', 'total', 'type'])
    expect(result.fields.every((field) => Object.keys(field).sort().join() === 'input,name')).toBe(true)
    expect(Object.keys(result.items[0]).sort()).toEqual(['code', 'position', 'values', 'version'])
    expect(Object.keys(result.items[0].values).sort())
      .toEqual(['description', 'index', 'isAvian', 'isMammal', 'isRuminant', 'mostCommon'])
  })

  test('breed items also carry speciesCode', async () => {
    const { result } = await inject('GET', '/admin/lookups/species_animal_breeds')
    expect(Object.keys(result.items[0]).sort()).toEqual(['code', 'position', 'speciesCode', 'values', 'version'])
  })

  test('POST statuses and bodies', async () => {
    expect((await inject('POST', '/admin/lookups/species/items', { items: [{ code: 'GOAT', values: { description: 'Goat' } }] })).result)
      .toEqual({ created: 1 })

    const invalid = await inject('POST', '/admin/lookups/species/items', { items: [{ code: '', values: { description: 'x' }, extra: 1 }] })
    expect(invalid.statusCode).toBe(400)
    expect(invalid.result.category).toBe('validation_error')
    expect(Object.keys(invalid.result.errors[0]).sort()).toEqual(['field', 'message', 'row'])

    const duplicate = await inject('POST', '/admin/lookups/species/items', { items: [{ code: 'GOAT', values: { description: 'Goat' } }] })
    expect(duplicate.statusCode).toBe(409)
    expect(duplicate.result.category).toBe('duplicate_code')
  })

  test('PUT statuses and bodies', async () => {
    const ok = await inject('PUT', '/admin/lookups/species/items', { items: [{ code: 'GOAT', version: 1, values: { description: 'Goats' } }] })
    expect(ok.statusCode).toBe(200)
    expect(ok.result).toEqual({ updated: 1 })

    const missing = await inject('PUT', '/admin/lookups/species/items', { items: [{ code: 'NOPE', version: 0, values: { description: 'x' } }] })
    expect(missing.result).toEqual({ category: 'not_found', errors: [{ code: 'NOPE' }] })

    const stale = await inject('PUT', '/admin/lookups/species/items', { items: [{ code: 'GOAT', version: 1, values: { description: 'y' } }] })
    expect(stale.result).toEqual({ category: 'conflict', errors: [{ code: 'GOAT' }] })
  })

  test('DELETE statuses and bodies', async () => {
    const blocked = await inject('DELETE', '/admin/lookups/species/items?code=CATTLE&version=0')
    expect(blocked.statusCode).toBe(409)
    expect(blocked.result).toEqual({
      category: 'has_dependants',
      dependants: { species_animal_breeds: 2, species_animal_purposes: 0 }
    })

    expect((await inject('DELETE', '/admin/lookups/species/items?code=GOAT&version=0')).result).toEqual({ category: 'conflict' })
    const deleted = await inject('DELETE', '/admin/lookups/species/items?code=GOAT&version=2')
    expect(deleted.statusCode).toBe(204)
    expect(deleted.payload).toBe('')
    expect((await inject('DELETE', '/admin/lookups/species/items?code=GOAT&version=2')).statusCode).toBe(404)
  })

  test('data store failures return 503 dependency_unavailable', async () => {
    admin.table.state.failure = new Error('down')
    const response = await inject('GET', '/admin/lookups/species')
    admin.table.state.failure = undefined

    expect(response.statusCode).toBe(503)
    expect(response.result).toEqual({ category: 'dependency_unavailable' })
  })
})
