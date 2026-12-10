import { afterAll, beforeAll, describe, expect, test } from '@jest/globals'
import { findItem, startLocalAdminServer, uniqueCode } from '../helpers/localAdminServer.js'

describe('admin lookup delete with local DynamoDB', () => {
  let admin

  beforeAll(async () => {
    admin = await startLocalAdminServer()
  })

  afterAll(() => admin.stop())

  const remove = (type, item) => admin.server.inject({
    method: 'DELETE',
    url: `/admin/lookups/${type}/items?${new URLSearchParams({ code: item.code, version: item.version, ...(item.speciesCode && { speciesCode: item.speciesCode }) })}`
  })

  test('deletes an item and then reports it as not found', async () => {
    const code = uniqueCode('ZZDEL')
    await admin.server.inject({
      method: 'POST', url: '/admin/lookups/species_housings/items', payload: { items: [{ code, values: { description: 'Delete me' } }] }
    })
    const item = await findItem(admin.server, 'species_housings', code)

    expect((await remove('species_housings', { ...item, version: 7 })).statusCode).toBe(409)
    expect((await remove('species_housings', item)).statusCode).toBe(204)
    expect(await findItem(admin.server, 'species_housings', code)).toBeUndefined()
    expect((await remove('species_housings', item)).statusCode).toBe(404)
  })

  test('refuses to delete a seeded species that has breeds', async () => {
    const cattle = await findItem(admin.server, 'species', 'CATTLE')
    const response = await remove('species', cattle)

    expect(response.statusCode).toBe(409)
    expect(response.result.category).toBe('has_dependants')
    expect(response.result.dependants.species_animal_breeds).toBeGreaterThan(0)
    expect(await findItem(admin.server, 'species', 'CATTLE')).toBeDefined()
  })

  test('deletes a species with no dependants', async () => {
    const code = uniqueCode('ZZSP')
    await admin.server.inject({
      method: 'POST', url: '/admin/lookups/species/items', payload: { items: [{ code, values: { description: 'Temp species', index: 9991 } }] }
    })

    const item = await findItem(admin.server, 'species', code)
    expect((await remove('species', item)).statusCode).toBe(204)
  })
})
