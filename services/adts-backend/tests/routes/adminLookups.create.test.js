import { afterEach, beforeEach, describe, expect, test } from '@jest/globals'
import { auditEvents, breedItems, speciesItems, startAdminServer } from '../helpers/adminServer.js'

describe('POST /admin/lookups/{type}/items', () => {
  let admin

  beforeEach(async () => {
    admin = await startAdminServer([...speciesItems(), ...breedItems()])
  })

  afterEach(() => admin.stop())

  const post = (type, items, headers) => admin.server.inject({
    method: 'POST', url: `/admin/lookups/${type}/items`, payload: { items }, headers
  })
  const keys = () => [...admin.table.rows.keys()]

  test('creates items with version 1, defaults the index to the end and audits each one', async () => {
    const response = await post('species', [
      { code: 'GOAT', values: { description: 'Goat', isRuminant: true } },
      { code: 'PIG', values: { description: 'Pig', index: 10 } }
    ], { 'x-admin-user': 'jo' })

    expect(response.statusCode).toBe(201)
    expect(response.result).toEqual({ created: 2 })
    expect(admin.table.rows.get('REF#SPECIES|ORDER#0003#GOAT')).toMatchObject({
      version: 1, updatedBy: 'jo', isRuminant: true, isAvian: false, GSI1SK: 'GOAT'
    })
    expect(keys()).toContain('REF#SPECIES|ORDER#0010#PIG')

    const events = auditEvents(admin.info)
    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({ event: 'admin.lookup.audit', type: 'species', code: 'GOAT', action: 'create', user: 'jo' })
    expect(Number.isNaN(Date.parse(events[0].timestamp))).toBe(false)
  })

  test('accepts the maximum of ten completed items in one request', async () => {
    const items = Array.from({ length: 10 }, (_, index) => ({
      code: `TEN${String(index).padStart(2, '0')}`,
      values: { description: `Ten row item ${index}`, index: 100 + index }
    }))

    const response = await post('species', items)

    expect(response.statusCode).toBe(201)
    expect(response.result).toEqual({ created: 10 })
    for (const item of items) {
      expect([...admin.table.rows.values()].some((stored) => stored.code === item.code)).toBe(true)
    }
  })

  test('audits as unauthenticated when no user header is sent', async () => {
    await post('counties', [{ code: 'AB', values: { name: 'Argyll' } }])
    expect(auditEvents(admin.info)[0].user).toBe('unauthenticated')
  })

  test('creates a breed under an existing species and allows the same code under another species', async () => {
    expect((await post('species_animal_breeds', [{ code: 'HOL', speciesCode: 'SHEEP', values: { description: 'Holstein Sheep' } }])).statusCode).toBe(201)
    expect(keys()).toContain('REF#SPECIES_ANIMAL_BREED|ORDER#0003#SHEEP#HOL')
    expect(auditEvents(admin.info)[0]).toMatchObject({ speciesCode: 'SHEEP' })
  })

  test('ignores fully blank rows', async () => {
    const response = await post('species', [
      { code: '', values: { description: '', index: '' } },
      { code: 'GOAT', values: { description: 'Goat' } }
    ])
    expect(response.result).toEqual({ created: 1 })
  })

  test('returns 400 with row and field errors and saves nothing', async () => {
    const before = keys().length
    const response = await post('species', [
      { code: 'GOOD', values: { description: 'Good' } },
      { code: 'bad code', values: { description: '' } }
    ])

    expect(response.statusCode).toBe(400)
    expect(response.result.category).toBe('validation_error')
    expect(response.result.errors.map(({ row, field }) => `${row}:${field}`).sort()).toEqual(['2:code', '2:description'])
    expect(keys()).toHaveLength(before)
    expect(admin.info).not.toHaveBeenCalled()
  })

  test('rejects an unknown species link for breeds', async () => {
    const response = await post('species_animal_breeds', [{ code: 'X', speciesCode: 'DRAGON', values: { description: 'X' } }])
    expect(response.statusCode).toBe(400)
    expect(response.result.errors).toEqual([{ row: 1, field: 'speciesCode', message: 'Species does not exist' }])
  })

  test.each([
    ['no items', []],
    ['eleven items', Array.from({ length: 11 }, (_, n) => ({ code: `C${n}`, values: { description: 'x' } }))],
    ['only blank rows', [{ code: '', values: { description: '' } }]]
  ])('returns 400 for %s', async (_label, items) => {
    const response = await post('species', items)
    expect(response.statusCode).toBe(400)
    expect(response.result.errors[0].field).toBe('items')
  })

  test('returns 400 when the body has no items', async () => {
    const response = await admin.server.inject({ method: 'POST', url: '/admin/lookups/species/items', payload: {} })
    expect(response.statusCode).toBe(400)
  })

  test('returns 409 duplicate_code for an existing code (case-insensitive) and saves nothing', async () => {
    const before = keys().length
    const response = await post('species', [
      { code: 'NEWONE', values: { description: 'New' } },
      { code: 'cattle', values: { description: 'Again' } }
    ])

    expect(response.statusCode).toBe(409)
    expect(response.result).toEqual({
      category: 'duplicate_code',
      errors: [{ row: 2, field: 'code', message: 'Code is already used' }]
    })
    expect(keys()).toHaveLength(before)
  })

  test('returns 409 duplicate_code for the same code twice in one submission', async () => {
    const response = await post('species', [
      { code: 'TWIN', values: { description: 'One' } },
      { code: 'twin', values: { description: 'Two' } }
    ])
    expect(response.statusCode).toBe(409)
    expect(response.result.errors[0]).toMatchObject({ row: 2, field: 'code' })
  })

  test('returns 409 duplicate_code when another writer takes the key first', async () => {
    const original = admin.table.docClient.send
    admin.table.docClient.send = async (command) => {
      if (command.constructor.name === 'TransactWriteCommand') {
        admin.table.rows.set('REF#SPECIES|ORDER#0003#RACE', { PK: 'REF#SPECIES', SK: 'ORDER#0003#RACE' })
      }
      return original(command)
    }
    const response = await post('species', [{ code: 'RACE', values: { description: 'Race' } }])

    expect(response.statusCode).toBe(409)
    expect(response.result).toMatchObject({ category: 'duplicate_code', errors: [{ row: 1, field: 'code' }] })
  })

  test('returns 404 for an unknown type', async () => {
    expect((await post('nope', [{ code: 'A', values: {} }])).statusCode).toBe(404)
  })

  test('returns 503 dependency_unavailable with nothing saved when the store fails', async () => {
    const before = keys().length
    admin.table.state.failure = new Error('ECONNREFUSED')

    const response = await post('species', [{ code: 'GOAT', values: { description: 'Goat' } }])

    expect(response.statusCode).toBe(503)
    expect(response.result).toEqual({ category: 'dependency_unavailable' })
    admin.table.state.failure = undefined
    expect(keys()).toHaveLength(before)
    expect(admin.info).not.toHaveBeenCalled()
  })
})
