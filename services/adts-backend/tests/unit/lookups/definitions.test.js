import { describe, expect, test } from '@jest/globals'
import { getLookupType, lookupTypes, valueFields } from '../../../src/data/lookups/definitions.js'

describe('lookup definitions', () => {
  test('lists the nine types in menu order with the agreed codes', () => {
    expect(lookupTypes.map(({ number, code }) => [number, code])).toEqual([
      [1, 'age_categories'],
      [2, 'clinical_signs'],
      [3, 'counties'],
      [4, 'organic_environment'],
      [5, 'sex_groups'],
      [6, 'species'],
      [7, 'species_animal_breeds'],
      [8, 'species_animal_purposes'],
      [9, 'species_housings']
    ])
  })

  test('uses the stored attribute names per type', () => {
    expect(getLookupType('species').partition).toBe('REF#SPECIES')
    expect(valueFields(getLookupType('counties')).map(({ name }) => name)).toEqual(['name', 'index'])
    expect(valueFields(getLookupType('organic_environment')).map(({ name }) => name)).toContain('forAvianSpecies')
    expect(valueFields(getLookupType('sex_groups')).map(({ name }) => name)).toContain('excludeAvian')
    expect(valueFields(getLookupType('species')).map(({ name }) => name))
      .toEqual(['description', 'mostCommon', 'isAvian', 'isMammal', 'isRuminant', 'index'])
  })

  test('only breeds and purposes are species scoped and carry a species selection', () => {
    const scoped = lookupTypes.filter(({ speciesScoped }) => speciesScoped).map(({ code }) => code)
    expect(scoped).toEqual(['species_animal_breeds', 'species_animal_purposes'])
    expect(getLookupType('species_animal_breeds').fields[0]).toEqual({ name: 'speciesCode', input: 'species' })
    expect(getLookupType('species_housings').fields.some(({ name }) => name === 'speciesCode')).toBe(false)
  })

  test('returns undefined for an unknown type', () => {
    expect(getLookupType('nope')).toBeUndefined()
  })
})
