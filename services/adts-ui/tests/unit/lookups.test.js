import { describe, expect, test } from '@jest/globals'
import { getAdminAccess } from '../../src/adminAccess.js'
import { findLookupByCode, findLookupByNumber, lookupDefinitions } from '../../src/lookups/definitions.js'

describe('getAdminAccess', () => {
  test.each([
    [{ ADMIN_ACCESS_MODE: 'none', NODE_ENV: 'development' }, true],
    [{ ADMIN_ACCESS_MODE: 'none', NODE_ENV: 'test' }, true],
    [{ ADMIN_ACCESS_MODE: 'none', NODE_ENV: 'production' }, false],
    [{ NODE_ENV: 'development' }, false],
    [{ NODE_ENV: 'production' }, false]
  ])('%j enabled=%s', (env, enabled) => {
    expect(getAdminAccess(env).enabled).toBe(enabled)
  })

  test('oidc mode is not implemented and fails loudly', () => {
    expect(() => getAdminAccess({ ADMIN_ACCESS_MODE: 'oidc' })).toThrow('super-admin OIDC not implemented')
  })
})

describe('lookup definitions', () => {
  test('lists the nine types in menu order', () => {
    expect(lookupDefinitions.map(({ number, code }) => [number, code])).toEqual([
      [1, 'age_categories'], [2, 'clinical_signs'], [3, 'counties'], [4, 'organic_environment'], [5, 'sex_groups'],
      [6, 'species'], [7, 'species_animal_breeds'], [8, 'species_animal_purposes'], [9, 'species_housings']
    ])
  })

  test('species has the stored fields and no test filter', () => {
    const names = findLookupByNumber('6').fields.map(({ name }) => name)
    expect(names).toEqual(['description', 'mostCommon', 'isAvian', 'isMammal', 'isRuminant', 'index'])
  })

  test('only breeds and purposes are species scoped', () => {
    expect(lookupDefinitions.filter(({ speciesScoped }) => speciesScoped).map(({ number }) => number)).toEqual([7, 8])
  })

  test('rejects unknown or malformed numbers', () => {
    expect(findLookupByNumber('0')).toBeUndefined()
    expect(findLookupByNumber('abc')).toBeUndefined()
    expect(findLookupByNumber('6x')).toBeUndefined()
    expect(findLookupByCode('counties').number).toBe(3)
  })
})
