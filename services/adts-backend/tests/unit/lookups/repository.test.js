import { describe, expect, test } from '@jest/globals'
import { getLookupType } from '../../../src/data/lookups/definitions.js'
import { countSpeciesDependants, hasDependants } from '../../../src/data/lookups/dependencies.js'
import {
  ConflictError,
  buildKeys,
  createItems,
  deleteItem,
  findByCode,
  listAll,
  nextIndexes,
  updateItems
} from '../../../src/data/lookups/repository.js'
import { createFakeTable, referenceItem } from '../../helpers/fakeReferenceTable.js'

const species = getLookupType('species')
const breeds = getLookupType('species_animal_breeds')
const ageCategories = getLookupType('age_categories')
const audit = { user: 'tester', now: '2026-01-01T00:00:00.000Z' }

const cattle = referenceItem('SPECIES', {
  code: 'CATTLE', index: 0, description: 'Cattle', GSI2PK: 'NAME#SPECIES', GSI2SK: 'cattle'
})

describe('key builders', () => {
  test('builds keys including the name index for types that use it', () => {
    expect(buildKeys(species, { code: 'CATTLE', index: 3, description: 'Cattle' })).toEqual({
      PK: 'REF#SPECIES',
      SK: 'ORDER#0003#CATTLE',
      GSI1PK: 'CODE#SPECIES',
      GSI1SK: 'CATTLE',
      GSI2PK: 'NAME#SPECIES',
      GSI2SK: 'cattle'
    })
  })

  test('omits the name index where the type has none and adds the species to breed keys', () => {
    expect(buildKeys(ageCategories, { code: '0-3', index: 12, description: 'x' })).toEqual({
      PK: 'REF#AGE_CATEGORY', SK: 'ORDER#0012#0-3', GSI1PK: 'CODE#AGE_CATEGORY', GSI1SK: '0-3'
    })
    expect(buildKeys(breeds, { code: 'HOL', speciesCode: 'CATTLE', index: 1, description: 'Holstein' }).SK)
      .toBe('ORDER#0001#CATTLE#HOL')
  })

  test('nextIndexes continues after the highest index and starts at 0 for an empty type', () => {
    expect(nextIndexes([], 2)).toEqual([0, 1])
    expect(nextIndexes([{ index: 4 }, { index: 9 }, {}], 2)).toEqual([10, 11])
  })
})

describe('reading', () => {
  test('listAll follows pagination and findByCode uses the ByCode index', async () => {
    const calls = []
    const docClient = {
      send: async ({ input }) => {
        calls.push(input)
        return calls.length === 1
          ? { Items: [{ code: 'A' }], LastEvaluatedKey: { PK: 'k' } }
          : { Items: [{ code: 'A', speciesCode: 'S2' }, { code: 'A', speciesCode: 'S1' }] }
      }
    }

    expect(await listAll(docClient, species)).toHaveLength(3)
    expect(calls[1].ExclusiveStartKey).toEqual({ PK: 'k' })
    calls.length = 0
    expect(await findByCode(docClient, breeds, 'A', 'S1')).toEqual({ code: 'A', speciesCode: 'S1' })
    expect(calls[0].IndexName).toBe('ByCode')
  })

  test('listAll tolerates a response with no Items', async () => {
    expect(await listAll({ send: async () => ({}) }, species)).toEqual([])
  })
})

describe('createItems', () => {
  test('writes version 1 with audit fields, keys, and defaults a blank index to the end of the list', async () => {
    const { docClient, rows } = createFakeTable([cattle])
    await createItems(docClient, species, [
      { code: 'GOAT', values: { description: 'Goat', isAvian: false } },
      { code: 'EMU', values: { description: 'Emu', index: 7 } },
      { code: 'PIG', values: { description: 'Pig' } }
    ], audit)

    expect(rows.get('REF#SPECIES|ORDER#0001#GOAT')).toMatchObject({
      type: 'SPECIES',
      code: 'GOAT',
      index: 1,
      version: 1,
      updatedBy: 'tester',
      updatedAt: audit.now,
      GSI1PK: 'CODE#SPECIES',
      GSI1SK: 'GOAT',
      GSI2SK: 'goat'
    })
    expect(rows.has('REF#SPECIES|ORDER#0007#EMU')).toBe(true)
    expect(rows.has('REF#SPECIES|ORDER#0002#PIG')).toBe(true)
  })

  test('gives the first item of an empty type index 0', async () => {
    const { docClient, rows } = createFakeTable()
    await createItems(docClient, species, [{ code: 'A', values: { description: 'A' } }], audit)
    expect(rows.get('REF#SPECIES|ORDER#0000#A').index).toBe(0)
  })

  test('is all or nothing: an existing key fails the whole write with a ConflictError', async () => {
    const { docClient, rows } = createFakeTable([referenceItem('SPECIES', { code: 'GOAT', index: 0, description: 'g' })])

    await expect(createItems(docClient, species, [
      { code: 'NEW', values: { description: 'n', index: 1 } },
      { code: 'GOAT', values: { description: 'g', index: 0 } }
    ], { ...audit, existing: [] })).rejects.toMatchObject({ name: 'ConflictError', codes: ['GOAT'] })
    expect(rows.size).toBe(1)
  })

  test('rethrows other failures', async () => {
    const { docClient, state } = createFakeTable()
    state.failure = new Error('boom')
    await expect(createItems(docClient, species, [{ code: 'A', values: { description: 'A' } }], audit))
      .rejects.toThrow('boom')
  })

  test('does nothing for an empty submission', async () => {
    const { docClient, sent } = createFakeTable()
    await createItems(docClient, species, [], { ...audit, existing: [] })
    expect(sent).toHaveLength(0)
  })
})

describe('updateItems', () => {
  const existing = { ...cattle, isAvian: false }
  const rowKey = `${existing.PK}|${existing.SK}`

  test('updates in place with version + 1 when the index is unchanged and rebuilds name keys', async () => {
    const { docClient, rows } = createFakeTable([existing])
    const updated = await updateItems(docClient, species, [
      { existing, values: { description: 'Cows', isAvian: true, index: 0 } }
    ], audit)

    expect(updated).toHaveLength(1)
    expect(rows.size).toBe(1)
    expect(rows.get(rowKey)).toMatchObject({
      description: 'Cows', isAvian: true, version: 1, updatedBy: 'tester', GSI2SK: 'cows'
    })
  })

  test('re-keys the record in one transaction when the display order changes', async () => {
    const { docClient, rows, sent } = createFakeTable([{ ...existing, version: 2 }])
    await updateItems(docClient, species, [{ existing: { ...existing, version: 2 }, values: { index: 5 } }], audit)

    expect([...rows.keys()]).toEqual(['REF#SPECIES|ORDER#0005#CATTLE'])
    expect(rows.get('REF#SPECIES|ORDER#0005#CATTLE')).toMatchObject({ version: 3, index: 5 })
    expect(sent).toHaveLength(1)
    expect(sent[0].input.TransactItems.map((op) => Object.keys(op)[0])).toEqual(['Delete', 'Put'])
  })

  test('skips rows whose values are unchanged', async () => {
    const { docClient, sent } = createFakeTable([existing])
    const updated = await updateItems(docClient, species, [
      { existing, values: { description: 'Cattle', isAvian: false, index: 0 } },
      { existing, values: {} }
    ], audit)

    expect(updated).toEqual([])
    expect(sent).toHaveLength(0)
  })

  test('rejects a stale version without changing anything', async () => {
    const { docClient, rows } = createFakeTable([{ ...existing, version: 4 }])

    await expect(updateItems(docClient, species, [
      { existing: { ...existing, version: 3 }, values: { description: 'Stale' } }
    ], audit)).rejects.toBeInstanceOf(ConflictError)
    expect(rows.get(rowKey).description).toBe('Cattle')
  })

  test('treats a record with no version as version 0', async () => {
    const { docClient, rows } = createFakeTable([existing])
    await updateItems(docClient, species, [{ existing, values: { description: 'Cows' } }], audit)
    expect(rows.get(rowKey).version).toBe(1)
  })

  test('rethrows unexpected transaction failures', async () => {
    const { docClient, state } = createFakeTable([existing])
    state.failure = new Error('down')
    await expect(updateItems(docClient, species, [{ existing, values: { description: 'Cows' } }], audit))
      .rejects.toThrow('down')
  })
})

describe('deleteItem', () => {
  test('deletes when the version matches', async () => {
    const { docClient, rows } = createFakeTable([{ ...cattle, version: 1 }])
    await deleteItem(docClient, { ...cattle, version: 1 })
    expect(rows.size).toBe(0)
  })

  test('raises a ConflictError when the version changed', async () => {
    const { docClient, rows } = createFakeTable([{ ...cattle, version: 2 }])
    await expect(deleteItem(docClient, { ...cattle, version: 1 })).rejects.toBeInstanceOf(ConflictError)
    expect(rows.size).toBe(1)
  })

  test('rethrows other failures', async () => {
    const { docClient, state } = createFakeTable([cattle])
    state.failure = new Error('down')
    await expect(deleteItem(docClient, cattle)).rejects.toThrow('down')
  })
})

describe('species dependants', () => {
  test('counts breeds and purposes, following pagination', async () => {
    const answers = {
      'REF#SPECIES_ANIMAL_BREED': [{ Count: 2, LastEvaluatedKey: { PK: 'x' } }, { Count: 1 }],
      'REF#SPECIES_ANIMAL_PURPOSE': [{}]
    }
    const docClient = { send: async ({ input }) => answers[input.ExpressionAttributeValues[':pk']].shift() }

    const counts = await countSpeciesDependants(docClient, 'CATTLE')

    expect(counts).toEqual({ species_animal_breeds: 3, species_animal_purposes: 0 })
    expect(hasDependants(counts)).toBe(true)
    expect(hasDependants({ a: 0 })).toBe(false)
  })
})
