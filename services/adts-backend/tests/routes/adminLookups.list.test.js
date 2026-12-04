import { afterAll, beforeAll, describe, expect, test } from '@jest/globals'
import { breedItems, speciesItems, startAdminServer } from '../helpers/adminServer.js'
import { referenceItem } from '../helpers/fakeReferenceTable.js'

describe('GET /admin/lookups', () => {
  let admin
  const many = Array.from({ length: 120 }, (_, number) => referenceItem('COUNTY', {
    code: `C${String(number).padStart(3, '0')}`, index: number, name: number === 70 ? 'Zeta Shire' : `County ${number}`
  }))

  beforeAll(async () => {
    admin = await startAdminServer([...speciesItems(), ...breedItems(), ...many])
  })

  afterAll(() => admin.stop())

  const get = (url) => admin.server.inject({ method: 'GET', url })

  test('returns the nine types in menu order', async () => {
    const response = await get('/admin/lookups')

    expect(response.statusCode).toBe(200)
    expect(response.result).toHaveLength(9)
    expect(response.result[0]).toEqual({ number: 1, label: 'Age Categories', code: 'age_categories' })
    expect(response.result[5]).toEqual({ number: 6, label: 'Species', code: 'species' })
  })

  test('returns a type with fields, ordered items and positions', async () => {
    const response = await get('/admin/lookups/species')

    expect(response.statusCode).toBe(200)
    expect(response.result).toMatchObject({
      type: 'species', label: 'Species', page: 1, pageCount: 1, pageSize: 50, total: 3
    })
    expect(response.result.fields).toContainEqual({ name: 'isAvian', input: 'boolean' })
    expect(response.result.items[0]).toEqual({
      position: 1,
      code: 'CATTLE',
      version: 0,
      values: { description: 'Cattle', mostCommon: true, isAvian: false, isMammal: true, isRuminant: true, index: 0 }
    })
    expect(response.result.items[1]).toMatchObject({ code: 'CHICKEN', version: 2, position: 2 })
  })

  test('breeds carry the species code and the species selection field', async () => {
    const { result } = await get('/admin/lookups/species_animal_breeds')

    expect(result.fields[0]).toEqual({ name: 'speciesCode', input: 'species' })
    expect(result.items[0]).toEqual({
      position: 1, code: 'HOL', speciesCode: 'CATTLE', version: 0, values: { description: 'Holstein', index: 1 }
    })
  })

  test('pages 50 at a time with positions that continue across pages', async () => {
    const second = (await get('/admin/lookups/counties?page=2')).result

    expect(second).toMatchObject({ page: 2, pageCount: 3, pageSize: 50, total: 120 })
    expect(second.items).toHaveLength(50)
    expect(second.items[0].position).toBe(51)
    expect(second.items[0].code).toBe('C050')
  })

  test('returns the last page when the page is beyond the end', async () => {
    const { result } = await get('/admin/lookups/counties?page=99')

    expect(result.page).toBe(3)
    expect(result.items).toHaveLength(20)
  })

  test('pageSize=all returns every item on one page', async () => {
    const { result } = await get('/admin/lookups/counties?pageSize=all')

    expect(result).toMatchObject({ page: 1, pageCount: 1, pageSize: 'all', total: 120 })
    expect(result.items).toHaveLength(120)
  })

  test('searches code and name case-insensitively, keeping full-list positions', async () => {
    const byName = (await get('/admin/lookups/counties?search=zeta')).result
    expect(byName.total).toBe(1)
    expect(byName.items[0]).toMatchObject({ code: 'C070', position: 71 })

    const byCode = (await get('/admin/lookups/counties?search=c119')).result
    expect(byCode.items.map(({ code }) => code)).toEqual(['C119'])

    expect((await get('/admin/lookups/counties?search=nothing-like-this')).result)
      .toMatchObject({ total: 0, page: 1, pageCount: 1, items: [] })
  })

  test('returns 404 for an unknown type', async () => {
    const response = await get('/admin/lookups/unknown')
    expect(response.statusCode).toBe(404)
    expect(response.result).toEqual({ category: 'not_found' })
  })

  test.each(['page=0', 'page=abc', 'pageSize=25', 'pageSize=huge', 'bogus=1'])('returns 400 for query %s', async (query) => {
    expect((await get(`/admin/lookups/species?${query}`)).statusCode).toBe(400)
  })

  test('returns 503 dependency_unavailable when the data store fails', async () => {
    admin.table.state.failure = new Error('ECONNREFUSED')
    try {
      const response = await get('/admin/lookups/species')
      expect(response.statusCode).toBe(503)
      expect(response.result).toEqual({ category: 'dependency_unavailable' })
    } finally {
      admin.table.state.failure = undefined
    }
  })
})
