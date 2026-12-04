import { afterEach, beforeEach, describe, expect, test } from '@jest/globals'
import { auditEvents, breedItems, speciesItems, startAdminServer } from '../helpers/adminServer.js'
import { referenceItem } from '../helpers/fakeReferenceTable.js'

describe('DELETE /admin/lookups/{type}/items', () => {
  let admin

  beforeEach(async () => {
    admin = await startAdminServer([
      ...speciesItems(),
      ...breedItems(),
      referenceItem('SPECIES_HOUSING', { code: 'BARN', index: 1, description: 'Barn' })
    ])
  })

  afterEach(() => admin.stop())

  const del = (type, query, headers) => admin.server.inject({
    method: 'DELETE', url: `/admin/lookups/${type}/items?${new URLSearchParams(query)}`, headers
  })

  test('deletes an item with a matching version, returns 204 and audits it', async () => {
    const response = await del('species_housings', { code: 'BARN', version: 0 }, { 'x-admin-user': 'jo' })

    expect(response.statusCode).toBe(204)
    expect(admin.table.rows.has('REF#SPECIES_HOUSING|ORDER#0001#BARN')).toBe(false)
    expect(auditEvents(admin.info)).toEqual([
      expect.objectContaining({ type: 'species_housings', code: 'BARN', action: 'delete', user: 'jo' })
    ])
  })

  test('deletes a species with no dependants and a breed by species and code', async () => {
    expect((await del('species', { code: 'SHEEP', version: 0 })).statusCode).toBe(204)
    expect((await del('species_animal_breeds', { code: 'HOL', speciesCode: 'CATTLE', version: 0 })).statusCode).toBe(204)
    expect(auditEvents(admin.info)[1]).toMatchObject({ speciesCode: 'CATTLE', user: 'unauthenticated' })
  })

  test('returns 404 when the item or type does not exist', async () => {
    expect((await del('species_housings', { code: 'GONE', version: 0 })).statusCode).toBe(404)
    expect((await del('nope', { code: 'A', version: 0 })).statusCode).toBe(404)
  })

  test('returns 409 conflict when the version changed', async () => {
    const response = await del('species', { code: 'CHICKEN', version: 1 })

    expect(response.statusCode).toBe(409)
    expect(response.result).toEqual({ category: 'conflict' })
    expect(admin.table.rows.has('REF#SPECIES|ORDER#0001#CHICKEN')).toBe(true)
  })

  test('returns 409 conflict when the record changes between read and delete', async () => {
    const original = admin.table.docClient.send
    admin.table.docClient.send = async (command) => {
      if (command.constructor.name === 'DeleteCommand') {
        admin.table.rows.get('REF#SPECIES_HOUSING|ORDER#0001#BARN').version = 3
      }
      return original(command)
    }

    const response = await del('species_housings', { code: 'BARN', version: 0 })
    expect(response.statusCode).toBe(409)
    expect(response.result).toEqual({ category: 'conflict' })
  })

  test('refuses to delete a species that has dependants and reports the counts', async () => {
    const response = await del('species', { code: 'CATTLE', version: 0 })

    expect(response.statusCode).toBe(409)
    expect(response.result).toEqual({
      category: 'has_dependants',
      dependants: { species_animal_breeds: 2, species_animal_purposes: 0 }
    })
    expect(admin.table.rows.has('REF#SPECIES|ORDER#0000#CATTLE')).toBe(true)
    expect(admin.info).not.toHaveBeenCalled()
  })

  test.each([
    ['missing version', { code: 'BARN' }],
    ['missing code', { version: 0 }],
    ['bad version', { code: 'BARN', version: 'x' }]
  ])('returns 400 for %s', async (_label, query) => {
    expect((await del('species_housings', query)).statusCode).toBe(400)
  })

  test('returns 400 when a breed is deleted without its species', async () => {
    const response = await del('species_animal_breeds', { code: 'HOL', version: 0 })
    expect(response.statusCode).toBe(400)
    expect(response.result.errors[0].field).toBe('speciesCode')
  })

  test('returns 503 dependency_unavailable when the store fails', async () => {
    admin.table.state.failure = new Error('ECONNREFUSED')
    const response = await del('species', { code: 'SHEEP', version: 0 })
    expect(response.statusCode).toBe(503)
    expect(response.result).toEqual({ category: 'dependency_unavailable' })
  })
})
