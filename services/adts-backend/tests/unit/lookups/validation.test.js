import { describe, expect, test } from '@jest/globals'
import { getLookupType } from '../../../src/data/lookups/definitions.js'
import { findDuplicateCodes, submissionSchema, validateRows } from '../../../src/data/lookups/validation.js'

const species = getLookupType('species')
const breeds = getLookupType('species_animal_breeds')
const counties = getLookupType('counties')

describe('validateRows', () => {
  test('accepts a valid row, trims text and defaults unticked boxes to false', () => {
    const { errors, rows } = validateRows(species, [
      { code: ' GOAT ', values: { description: ' Goat ', isAvian: true, index: '' } }
    ], { mode: 'create' })

    expect(errors).toEqual([])
    expect(rows).toEqual([{
      row: 1,
      code: 'GOAT',
      values: { description: 'Goat', mostCommon: false, isAvian: true, isMammal: false, isRuminant: false }
    }])
  })

  test('reports row and field for every problem and keeps original row numbers', () => {
    const { errors, rows } = validateRows(species, [
      { code: '', values: { description: '', index: '' } },
      { code: 'OK', values: { description: 'Fine' } },
      { code: 'bad code!', values: { description: 'x'.repeat(201), index: 10000 } },
      { code: 'A', values: { description: 'a', index: 1.5, isAvian: 'maybe', extra: 1 } }
    ], { mode: 'create' })

    expect(rows.map(({ row }) => row)).toEqual([2])
    expect(errors.filter(({ row }) => row === 3).map(({ field }) => field).sort()).toEqual(['code', 'description', 'index'])
    expect(errors.filter(({ row }) => row === 4).map(({ field }) => field).sort()).toEqual(['extra', 'index', 'isAvian'])
    expect(errors.every(({ message }) => typeof message === 'string' && message.length > 0)).toBe(true)
    expect(errors.find(({ row, field }) => row === 3 && field === 'description').message)
      .toBe('Description must be 200 characters or fewer')
  })

  test('ignores fully blank rows on create but not on update', () => {
    const blank = { code: ' ', values: { description: '', isAvian: false, index: null } }

    expect(validateRows(species, [blank], { mode: 'create' })).toEqual({ errors: [], rows: [] })
    const update = validateRows(species, [{ ...blank, version: 0 }], { mode: 'update' })
    expect(update.errors.length).toBeGreaterThan(0)
  })

  test('uses name for counties and rejects description', () => {
    expect(validateRows(counties, [{ code: 'AB', values: { name: 'Argyll' } }], { mode: 'create' }).errors).toEqual([])
    const { errors } = validateRows(counties, [{ code: 'AB', values: { description: 'Argyll' } }], { mode: 'create' })
    expect(errors.map(({ field }) => field).sort()).toEqual(['description', 'name'])
  })

  test('requires an existing species for breeds and purposes', () => {
    const speciesCodes = new Set(['CATTLE'])
    const row = (speciesCode) => ({ code: 'X', speciesCode, values: { description: 'X' } })

    expect(validateRows(breeds, [row('CATTLE')], { mode: 'create', speciesCodes }).errors).toEqual([])
    expect(validateRows(breeds, [row('DRAGON')], { mode: 'create', speciesCodes }).errors)
      .toEqual([{ row: 1, field: 'speciesCode', message: 'Species does not exist' }])
    expect(validateRows(breeds, [{ code: 'X', values: { description: 'X' } }], { mode: 'create', speciesCodes }).errors[0])
      .toMatchObject({ field: 'speciesCode' })
  })

  test('update rows need a whole-number version and do not re-check the species', () => {
    const base = { code: 'X', speciesCode: 'GONE', values: { description: 'X' } }

    expect(validateRows(breeds, [{ ...base, version: 2 }], { mode: 'update' }).errors).toEqual([])
    expect(validateRows(breeds, [base], { mode: 'update' }).errors[0]).toMatchObject({ field: 'version' })
    expect(validateRows(breeds, [{ ...base, version: -1 }], { mode: 'update' }).errors[0]).toMatchObject({ field: 'version' })
  })

  test('rejects rows that are not objects', () => {
    expect(validateRows(species, [null], { mode: 'update' }).errors).toHaveLength(1)
  })
})

describe('findDuplicateCodes', () => {
  test('flags repeated codes case-insensitively within a submission', () => {
    const errors = findDuplicateCodes(species, [{ row: 1, code: 'A' }, { row: 2, code: 'B' }, { row: 3, code: 'a' }])
    expect(errors).toEqual([{ row: 3, field: 'code', message: 'Code is already used in this submission' }])
  })

  test('flags codes that already exist', () => {
    const errors = findDuplicateCodes(species, [{ row: 1, code: 'cattle' }], [{ code: 'CATTLE' }])
    expect(errors).toEqual([{ row: 1, field: 'code', message: 'Code is already used' }])
  })

  test('scopes breed and purpose codes to their species', () => {
    const existing = [{ code: 'X', speciesCode: 'CATTLE' }]
    expect(findDuplicateCodes(breeds, [{ row: 1, code: 'X', speciesCode: 'SHEEP' }], existing)).toEqual([])
    expect(findDuplicateCodes(breeds, [{ row: 1, code: 'x', speciesCode: 'cattle' }], existing)).toHaveLength(1)
  })
})

describe('submissionSchema', () => {
  test('requires 1 to max items', () => {
    const schema = submissionSchema(2)
    expect(schema.validate({ items: [{}] }).error).toBeUndefined()
    expect(schema.validate({ items: [] }).error).toBeDefined()
    expect(schema.validate({ items: [{}, {}, {}] }).error).toBeDefined()
    expect(schema.validate(null).error).toBeDefined()
  })
})
