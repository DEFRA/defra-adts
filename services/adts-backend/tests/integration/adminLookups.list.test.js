import { afterAll, beforeAll, describe, expect, test } from '@jest/globals'
import { startLocalAdminServer } from '../helpers/localAdminServer.js'

describe('admin lookup list/search/paging with local DynamoDB', () => {
  let admin

  beforeAll(async () => {
    admin = await startLocalAdminServer()
  })

  afterAll(() => admin.stop())

  const get = async (url) => (await admin.server.inject({ method: 'GET', url })).result

  test('lists seeded species in index order with the stored fields', async () => {
    const result = await get('/admin/lookups/species?pageSize=all')
    const codes = result.items.map(({ code }) => code)

    expect(codes).toEqual(expect.arrayContaining(['CATTLE', 'CHICKEN', 'SHEEP']))
    expect(result.items[0].position).toBe(1)
    expect(result.items.find(({ code }) => code === 'CATTLE').values).toMatchObject({
      description: 'Cattle', isAvian: false, isMammal: true, isRuminant: true, mostCommon: true, index: 0
    })
    const indexes = result.items.map(({ values }) => values.index)
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b))
  })

  test('pages the large breed list 50 at a time and numbers rows across pages', async () => {
    const first = await get('/admin/lookups/species_animal_breeds')
    const second = await get('/admin/lookups/species_animal_breeds?page=2')

    expect(first.total).toBeGreaterThan(50)
    expect(first.items).toHaveLength(50)
    expect(first.pageCount).toBe(Math.ceil(first.total / 50))
    expect(second.items[0].position).toBe(51)
    expect(first.items[0]).toHaveProperty('speciesCode')
    expect((await get('/admin/lookups/species_animal_breeds?page=9999')).page).toBe(first.pageCount)
  })

  test('searches by description and code', async () => {
    const byName = await get('/admin/lookups/counties?search=argyll')
    expect(byName.items.map(({ code }) => code)).toContain('AB')
    expect(byName.items[0].values.name).toBeDefined()

    const byCode = await get('/admin/lookups/clinical_signs?search=abortion')
    expect(byCode.items.map(({ code }) => code)).toContain('ABORTION')
  })

  test('serves every one of the nine types', async () => {
    const menu = await get('/admin/lookups')
    for (const { code } of menu) {
      const result = await get(`/admin/lookups/${code}`)
      expect(result.total).toBeGreaterThan(0)
    }
  })
})
