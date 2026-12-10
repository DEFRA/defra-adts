import { afterAll, beforeAll, describe, expect, test } from '@jest/globals'
import { findItem, removeItem, startLocalAdminServer, uniqueCode } from '../helpers/localAdminServer.js'

describe('admin lookup create and update with local DynamoDB', () => {
  let admin
  const created = []

  beforeAll(async () => {
    admin = await startLocalAdminServer()
  })

  afterAll(async () => {
    for (const [type, code] of created) {
      const item = await findItem(admin.server, type, code)
      if (item) {
        await removeItem(admin.server, type, item)
      }
    }
    await admin.stop()
  })

  const send = (method, type, items) => admin.server.inject({
    method, url: `/admin/lookups/${type}/items`, payload: { items }, headers: { 'x-admin-user': 'integration' }
  })

  test('creates, edits, re-orders and conflicts against real DynamoDB, and readers see the change', async () => {
    const code = uniqueCode('ZZINT')
    created.push(['species_housings', code])

    const createResponse = await send('POST', 'species_housings', [{ code, values: { description: 'Integration housing', isAvian: false } }])
    expect(createResponse.statusCode).toBe(201)

    const item = await findItem(admin.server, 'species_housings', code)
    expect(item).toMatchObject({ version: 1, values: { description: 'Integration housing', isAvian: false } })

    // Existing readers pick the new record up without a redeploy
    const details = await admin.server.inject({ method: 'GET', url: '/GetAnimalDetails?speciesId=CATTLE', headers: { 'x-local-draft-owner-id': 'user-456' } })
    expect(details.result.keepingTypes).toContainEqual({ value: code, label: 'Integration housing' })

    const edit = await send('PUT', 'species_housings', [{ code, version: 1, values: { description: 'Renamed housing', isAvian: true, index: item.values.index } }])
    expect(edit.statusCode).toBe(200)
    expect(edit.result).toEqual({ updated: 1 })

    const stale = await send('PUT', 'species_housings', [{ code, version: 1, values: { description: 'Late edit', isAvian: true, index: item.values.index } }])
    expect(stale.statusCode).toBe(409)
    expect(stale.result.category).toBe('conflict')

    const move = await send('PUT', 'species_housings', [{ code, version: 2, values: { description: 'Renamed housing', isAvian: true, index: 9990 } }])
    expect(move.statusCode).toBe(200)
    const moved = await findItem(admin.server, 'species_housings', code)
    expect(moved).toMatchObject({ version: 3, values: { description: 'Renamed housing', isAvian: true, index: 9990 } })

    const duplicate = await send('POST', 'species_housings', [{ code: code.toLowerCase(), values: { description: 'Again' } }])
    expect(duplicate.statusCode).toBe(409)
    expect(duplicate.result.category).toBe('duplicate_code')
  })

  test('a blank index puts the new item at the end of the list', async () => {
    const code = uniqueCode('ZZEND')
    created.push(['counties', code])
    const before = (await admin.server.inject({ method: 'GET', url: '/admin/lookups/counties?pageSize=all' })).result.items
    const highest = Math.max(...before.map(({ values }) => values.index))

    expect((await send('POST', 'counties', [{ code, values: { name: 'End County', index: '' } }])).statusCode).toBe(201)

    expect((await findItem(admin.server, 'counties', code)).values.index).toBe(highest + 1)
  })

  test('creates a breed linked to an existing species and rejects an unknown one', async () => {
    const code = uniqueCode('ZZBREED')
    created.push(['species_animal_breeds', code])

    expect((await send('POST', 'species_animal_breeds', [{ code, speciesCode: 'NOPE-SPECIES', values: { description: 'Bad' } }])).statusCode).toBe(400)
    expect((await send('POST', 'species_animal_breeds', [{ code, speciesCode: 'CATTLE', values: { description: 'Integration breed' } }])).statusCode).toBe(201)
    expect(await findItem(admin.server, 'species_animal_breeds', code)).toMatchObject({ speciesCode: 'CATTLE', version: 1 })
  })
})
