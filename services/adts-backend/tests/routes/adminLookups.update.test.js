import { afterEach, beforeEach, describe, expect, test } from '@jest/globals'
import { auditEvents, breedItems, speciesItems, startAdminServer } from '../helpers/adminServer.js'
import { referenceItem } from '../helpers/fakeReferenceTable.js'

describe('PUT /admin/lookups/{type}/items', () => {
  let admin

  beforeEach(async () => {
    admin = await startAdminServer([...speciesItems(), ...breedItems()])
  })

  afterEach(() => admin.stop())

  const put = (type, items, headers) => admin.server.inject({
    method: 'PUT', url: `/admin/lookups/${type}/items`, payload: { items }, headers
  })
  const species = (code, version, values) => ({ code, version, values: { description: code, ...values } })
  const stored = (key) => admin.table.rows.get(key)

  test('writes only changed rows, bumps version, sets audit fields and logs an event per change', async () => {
    const response = await put('species', [
      species('CATTLE', 0, { description: 'Cows', mostCommon: true, isAvian: false, isMammal: true, isRuminant: true, index: 0 }),
      { code: 'CHICKEN', version: 2, values: { description: 'Chicken', mostCommon: true, isAvian: true, isMammal: false, isRuminant: false, index: 1 } }
    ], { 'x-admin-user': 'jo' })

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual({ updated: 1 })
    expect(stored('REF#SPECIES|ORDER#0000#CATTLE')).toMatchObject({
      description: 'Cows', version: 1, updatedBy: 'jo', GSI2SK: 'cows'
    })
    expect(stored('REF#SPECIES|ORDER#0001#CHICKEN').version).toBe(2)
    expect(auditEvents(admin.info)).toEqual([
      expect.objectContaining({ type: 'species', code: 'CATTLE', action: 'update', user: 'jo' })
    ])
  })

  test('changing the display order re-keys the record', async () => {
    const response = await put('species', [species('SHEEP', 0, { index: 9 })])

    expect(response.result).toEqual({ updated: 1 })
    expect(stored('REF#SPECIES|ORDER#0002#SHEEP')).toBeUndefined()
    expect(stored('REF#SPECIES|ORDER#0009#SHEEP')).toMatchObject({ index: 9, version: 1, GSI1SK: 'SHEEP' })
  })

  test('allows duplicate sex-group display orders and sorts ties by code', async () => {
    await admin.stop()
    admin = await startAdminServer([
      ...speciesItems(),
      ...breedItems(),
      referenceItem('SEX_GROUP', { code: 'FEMALE', index: 3, description: 'Female', excludeAvian: false }),
      referenceItem('SEX_GROUP', { code: 'MALE', index: 4, description: 'Male', excludeAvian: false })
    ])

    const updated = await put('sex_groups', [{
      code: 'MALE',
      version: 0,
      values: { description: 'Male', excludeAvian: false, index: 3 }
    }])
    const listed = await admin.server.inject({ method: 'GET', url: '/admin/lookups/sex_groups' })

    expect(updated.statusCode).toBe(200)
    expect(updated.result).toEqual({ updated: 1 })
    expect(listed.result.items.map(({ code }) => code)).toEqual(['FEMALE', 'MALE'])
    expect(listed.result.items.map(({ values }) => values.index)).toEqual([3, 3])
  })

  test('matches breeds by species and code and defaults the user', async () => {
    const response = await put('species_animal_breeds', [
      { code: 'HOL', speciesCode: 'CATTLE', version: 0, values: { description: 'Holstein Friesian', index: 1 } }
    ])

    expect(response.result).toEqual({ updated: 1 })
    expect(stored('REF#SPECIES_ANIMAL_BREED|ORDER#0001#CATTLE#HOL')).toMatchObject({ description: 'Holstein Friesian', updatedBy: 'unauthenticated' })
    expect(auditEvents(admin.info)[0]).toMatchObject({ speciesCode: 'CATTLE', user: 'unauthenticated' })
  })

  test('updates the stored item whose originalIndex matches when a code is repeated', async () => {
    await admin.stop()
    const duplicate = { ...speciesItems()[2], index: 7, SK: 'ORDER#0007#SHEEP', description: 'Sheep again' }
    admin = await startAdminServer([...speciesItems(), duplicate])

    const response = await put('species', [{ ...species('SHEEP', 0, { description: 'Edited', index: 7 }), originalIndex: 7 }])

    expect(response.result).toEqual({ updated: 1 })
    expect(stored('REF#SPECIES|ORDER#0007#SHEEP')).toMatchObject({ description: 'Edited', version: 1 })
    expect(stored('REF#SPECIES|ORDER#0002#SHEEP')).toMatchObject({ description: 'Sheep' })
  })

  test('returns 400 and saves nothing when any row is invalid', async () => {
    const response = await put('species', [
      species('CATTLE', 0, { description: 'Cows' }),
      species('SHEEP', 0, { description: '' })
    ])

    expect(response.statusCode).toBe(400)
    expect(response.result.errors).toEqual([expect.objectContaining({ row: 2, field: 'description' })])
    expect(stored('REF#SPECIES|ORDER#0000#CATTLE').description).toBe('Cattle')
  })

  test('returns 400 for a code listed twice and for a bad submission shape', async () => {
    expect((await put('species', [species('CATTLE', 0), species('cattle', 0)])).statusCode).toBe(400)
    expect((await put('species', [])).statusCode).toBe(400)
    expect((await put('species', Array.from({ length: 51 }, () => species('A', 0)))).statusCode).toBe(400)
  })

  test('returns 404 naming the missing items', async () => {
    const response = await put('species_animal_breeds', [
      { code: 'GONE', speciesCode: 'CATTLE', version: 0, values: { description: 'x' } }
    ])

    expect(response.statusCode).toBe(404)
    expect(response.result).toEqual({ category: 'not_found', errors: [{ code: 'GONE', speciesCode: 'CATTLE' }] })
    expect((await put('nope', [])).statusCode).toBe(404)
  })

  test('returns 409 conflict for a stale version and saves nothing', async () => {
    const response = await put('species', [
      species('CATTLE', 0, { description: 'Cows' }),
      species('CHICKEN', 1, { description: 'Hens' })
    ])

    expect(response.statusCode).toBe(409)
    expect(response.result).toEqual({ category: 'conflict', errors: [{ code: 'CHICKEN' }] })
    expect(stored('REF#SPECIES|ORDER#0000#CATTLE').description).toBe('Cattle')
  })

  test('returns 409 conflict when the record changes between read and write', async () => {
    const original = admin.table.docClient.send
    admin.table.docClient.send = async (command) => {
      if (command.constructor.name === 'TransactWriteCommand') {
        stored('REF#SPECIES|ORDER#0000#CATTLE').version = 5
      }
      return original(command)
    }

    const response = await put('species', [species('CATTLE', 0, { description: 'Cows' })])

    expect(response.statusCode).toBe(409)
    expect(response.result).toEqual({ category: 'conflict', errors: [{ code: 'CATTLE' }] })
    expect(admin.info).not.toHaveBeenCalled()
  })

  test('returns 503 dependency_unavailable when the store fails', async () => {
    admin.table.state.failure = new Error('ECONNREFUSED')
    const response = await put('species', [species('CATTLE', 0, { description: 'Cows' })])
    expect(response.statusCode).toBe(503)
    expect(response.result).toEqual({ category: 'dependency_unavailable' })
  })
})
