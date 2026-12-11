import { describe, expect, jest, test } from '@jest/globals'
import { getAnimalDetails } from '../../src/data/animalDetails.js'

const typesWithNameIndex = new Set([
  'SPECIES',
  'SPECIES_ANIMAL_BREED',
  'SPECIES_ANIMAL_PURPOSE',
  'SPECIES_HOUSING'
])

const referenceItem = ({ type, code, description, order, index, ...attributes }) => {
  const speciesCode = attributes.speciesCode
  const itemCode = speciesCode ? `${speciesCode}#${code}` : code

  return {
    PK: `REF#${type}`,
    SK: `ORDER#${order}#${itemCode}`,
    type,
    code,
    description,
    index,
    GSI1PK: `CODE#${type}`,
    GSI1SK: code,
    ...(typesWithNameIndex.has(type)
      ? { GSI2PK: `NAME#${type}`, GSI2SK: description.toLowerCase() }
      : {}),
    ...attributes
  }
}

const createDocClient = (partitions) => {
  const pages = new Map()
  const send = jest.fn(async (command) => {
    const partition = command.input.IndexName === 'ByCode'
      ? command.input.ExpressionAttributeValues[':gsi1sk']
      : command.input.ExpressionAttributeValues[':pk']
    const pageIndex = pages.get(partition) ?? 0
    pages.set(partition, pageIndex + 1)

    const partitionPages = partitions[partition]
    return (Array.isArray(partitionPages) ? partitionPages[pageIndex] : partitionPages) ?? {}
  })

  return { send, pages }
}

describe('getAnimalDetails', () => {
  test('covers every exclude-avian checkbox combination for avian and non-avian species', async () => {
    const categoryCodes = ['UNKNOWN', 'MIXED', 'FEMALE', 'MALE', 'CASTRATE']
    const animals = [
      { code: 'CHICKEN', isAvian: true },
      { code: 'CATTLE', isAvian: false }
    ]

    for (let mask = 0; mask < 2 ** categoryCodes.length; mask++) {
      const sexGroups = categoryCodes.map((code, index) => ({
        code,
        description: code,
        excludeAvian: Boolean(mask & (1 << index))
      }))

      for (const animal of animals) {
        const docClient = createDocClient({
          [animal.code]: {
            Items: [referenceItem({
              type: 'SPECIES',
              code: animal.code,
              description: animal.code,
              order: '0000',
              index: 0,
              isAvian: animal.isAvian,
              isMammal: !animal.isAvian,
              isRuminant: false
            })]
          },
          'REF#SEX_GROUP': {
            Items: sexGroups.map(({ code, description, excludeAvian }, index) =>
              referenceItem({
                type: 'SEX_GROUP',
                code,
                description,
                order: String(index).padStart(4, '0'),
                index,
                excludeAvian
              }))
          }
        })

        const details = await getAnimalDetails(docClient, animal.code)
        const expected = sexGroups
          .filter(({ excludeAvian }) => !animal.isAvian || !excludeAvian)
          .map(({ code }) => code)

        expect(details.sexes.map(({ value }) => value))
          .toEqual(expected)
      }
    }
  })

  test('maps species-specific options, filters applicability, and follows pagination', async () => {
    const docClient = createDocClient({
      123: {
        Items: [referenceItem({
          type: 'SPECIES',
          code: '123',
          description: 'Bird',
          order: '0001',
          index: 0,
          isAvian: true,
          isMammal: false,
          isRuminant: false,
          mostCommon: true
        })]
      },
      'REF#SPECIES_ANIMAL_BREED': [
        {
          Items: [
            referenceItem({
              type: 'SPECIES_ANIMAL_BREED',
              speciesCode: '123',
              code: 'BREED-1',
              description: 'First breed',
              order: '0001',
              index: 1
            }),
            referenceItem({
              type: 'SPECIES_ANIMAL_BREED',
              speciesCode: '456',
              code: 'OTHER-BREED',
              description: 'Other breed',
              order: '0002',
              index: 2
            })
          ],
          LastEvaluatedKey: {
            PK: 'REF#SPECIES_ANIMAL_BREED',
            SK: 'ORDER#0002#456#OTHER-BREED'
          }
        },
        {
          Items: [referenceItem({
            type: 'SPECIES_ANIMAL_BREED',
            speciesCode: '123',
            code: 'BREED-2',
            description: 'Second breed',
            order: '0003',
            index: 3
          })]
        }
      ],
      'REF#SPECIES_ANIMAL_PURPOSE': {
        Items: [referenceItem({
          type: 'SPECIES_ANIMAL_PURPOSE',
          speciesCode: '123',
          code: 'PURPOSE',
          description: 'Purpose',
          order: '0001',
          index: 1,
          isAvian: true
        })]
      },
      'REF#SPECIES_HOUSING': {
        Items: [
          referenceItem({
            type: 'SPECIES_HOUSING',
            code: 'BARN',
            description: 'Pen/Barns',
            order: '0001',
            index: 1,
            isAvian: true
          }),
          referenceItem({
            type: 'SPECIES_HOUSING',
            code: 'HOUSED',
            description: 'Housed',
            order: '0002',
            index: 2,
            isAvian: false
          })
        ]
      },
      'REF#SEX_GROUP': {
        Items: [
          referenceItem({
            type: 'SEX_GROUP',
            code: 'FEMALE',
            description: 'Female',
            order: '0002',
            index: 1,
            excludeAvian: true
          }),
          referenceItem({
            type: 'SEX_GROUP',
            code: 'CASTRATE',
            description: 'Castrate',
            order: '0001',
            index: 0,
            excludeAvian: false
          })
        ]
      },
      'REF#AGE_CATEGORY': {
        Items: [
          referenceItem({
            type: 'AGE_CATEGORY',
            code: '0-3',
            description: '0-3 Days',
            order: '0001',
            index: 1,
            isAvian: true
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'NEONATAL',
            description: 'Neonatal (1 week old or less)',
            order: '0009',
            index: 9,
            isAvian: false
          })
        ]
      },
      'REF#ORGANIC_ENVIRONMENT': {
        Items: [referenceItem({
          type: 'ORGANIC_ENVIRONMENT',
          code: 'ORGANIC',
          description: 'Organic',
          order: '0001',
          index: 0,
          forAvianSpecies: false
        })]
      },
      'REF#CLINICAL_SIGN': {
        Items: [
          referenceItem({
            type: 'CLINICAL_SIGN',
            code: 'AB_FAEC',
            description: 'Abnormal faeces',
            order: '0001',
            index: 22,
            isAvian: true
          }),
          referenceItem({
            type: 'CLINICAL_SIGN',
            code: 'MALAISE',
            description: 'Malaise',
            order: '0002',
            index: 2,
            isAvian: false
          })
        ]
      }
    })

    const details = await getAnimalDetails(docClient, '123')

    expect(details).toEqual({
      speciesId: '123',
      isAvian: true,
      isMammal: false,
      isRuminant: false,
      ageCategories: [{ value: '0-3', label: '0-3 Days' }],
      ageUnits: [
        { value: 'DAYS', label: 'Days' },
        { value: 'WEEKS', label: 'Weeks' },
        { value: 'MONTHS', label: 'Months' },
        { value: 'YEARS', label: 'Years' }
      ],
      purposes: [{ value: 'PURPOSE', label: 'Purpose' }],
      keepingTypes: [{ value: 'BARN', label: 'Pen/Barns' }],
      breeds: [
        { value: 'BREED-1', label: 'First breed' },
        { value: 'BREED-2', label: 'Second breed' }
      ],
      sexes: [{ value: 'CASTRATE', label: 'Castrate' }],
      organicAccreditationApplicable: false,
      clinicalSigns: [{ value: 'AB_FAEC', label: 'Abnormal faeces' }]
    })
    const speciesLookupCall = docClient.send.mock.calls.find(([command]) =>
      command.input.IndexName === 'ByCode'
    )
    expect(speciesLookupCall[0].input.KeyConditionExpression).toBe(
      'GSI1PK = :gsi1pk AND GSI1SK = :gsi1sk'
    )
    expect(speciesLookupCall[0].input.ExpressionAttributeValues).toEqual({
      ':gsi1pk': 'CODE#SPECIES',
      ':gsi1sk': '123'
    })
    const breedPageCall = docClient.send.mock.calls.find(([command]) =>
      command.input.ExpressionAttributeValues[':pk'] === 'REF#SPECIES_ANIMAL_BREED' &&
      command.input.ExclusiveStartKey
    )
    expect(breedPageCall[0].input.ExclusiveStartKey).toEqual({
      PK: 'REF#SPECIES_ANIMAL_BREED',
      SK: 'ORDER#0002#456#OTHER-BREED'
    })
  })

  test('filters option partitions by species and avian applicability', async () => {
    const docClient = createDocClient({
      CHICKEN: {
        Items: [referenceItem({
          type: 'SPECIES',
          code: 'CHICKEN',
          description: 'Chicken',
          order: '0003',
          index: 2,
          isAvian: true,
          isMammal: false,
          isRuminant: false,
          mostCommon: true
        })]
      },
      'REF#SPECIES_ANIMAL_BREED': {
        Items: [
          referenceItem({
            type: 'SPECIES_ANIMAL_BREED',
            speciesCode: 'CHICKEN',
            code: 'BIRD-BREED',
            description: 'Bird breed',
            order: '0001',
            index: 1
          }),
          referenceItem({
            type: 'SPECIES_ANIMAL_BREED',
            speciesCode: 'SHEEP',
            code: 'SHEEP-BREED',
            description: 'Sheep breed',
            order: '0002',
            index: 2
          })
        ]
      },
      'REF#SPECIES_ANIMAL_PURPOSE': {
        Items: [
          referenceItem({
            type: 'SPECIES_ANIMAL_PURPOSE',
            speciesCode: 'CHICKEN',
            code: 'AVIAN-PURPOSE',
            description: 'Avian purpose',
            order: '0001',
            index: 1,
            isAvian: true
          }),
          referenceItem({
            type: 'SPECIES_ANIMAL_PURPOSE',
            speciesCode: 'CATTLE',
            code: 'MAMMAL-PURPOSE',
            description: 'Mammal purpose',
            order: '0002',
            index: 2,
            isAvian: false
          })
        ]
      },
      'REF#SPECIES_HOUSING': {
        Items: [
          referenceItem({
            type: 'SPECIES_HOUSING',
            code: 'BARN',
            description: 'Pen/Barns',
            order: '0001',
            index: 1,
            isAvian: true
          }),
          referenceItem({
            type: 'SPECIES_HOUSING',
            code: 'HOUSED',
            description: 'Housed',
            order: '0002',
            index: 14,
            isAvian: false
          })
        ]
      },
      'REF#SEX_GROUP': {
        Items: [
          referenceItem({
            type: 'SEX_GROUP',
            code: 'FEMALE',
            description: 'Female',
            order: '0002',
            index: 1,
            excludeAvian: true
          }),
          referenceItem({
            type: 'SEX_GROUP',
            code: 'CASTRATE',
            description: 'Castrate',
            order: '0001',
            index: 0,
            excludeAvian: false
          })
        ]
      },
      'REF#AGE_CATEGORY': {
        Items: [
          referenceItem({
            type: 'AGE_CATEGORY',
            code: '0-3',
            description: '0-3 Days',
            order: '0001',
            index: 1,
            isAvian: true
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'NEONATAL',
            description: 'Neonatal (1 week old or less)',
            order: '0009',
            index: 9,
            isAvian: false
          })
        ]
      },
      'REF#ORGANIC_ENVIRONMENT': {}
    })

    const details = await getAnimalDetails(docClient, 'CHICKEN')

    expect(details).toEqual({
      speciesId: 'CHICKEN',
      isAvian: true,
      isMammal: false,
      isRuminant: false,
      ageCategories: [{ value: '0-3', label: '0-3 Days' }],
      ageUnits: [
        { value: 'DAYS', label: 'Days' },
        { value: 'WEEKS', label: 'Weeks' },
        { value: 'MONTHS', label: 'Months' },
        { value: 'YEARS', label: 'Years' }
      ],
      purposes: [{ value: 'AVIAN-PURPOSE', label: 'Avian purpose' }],
      keepingTypes: [{ value: 'BARN', label: 'Pen/Barns' }],
      breeds: [{ value: 'BIRD-BREED', label: 'Bird breed' }],
      sexes: [{ value: 'CASTRATE', label: 'Castrate' }],
      organicAccreditationApplicable: false,
      clinicalSigns: []
    })
  })

  test('falls back to null species code purposes when the species has none of its own', async () => {
    const purposeItems = [
      referenceItem({
        type: 'SPECIES_ANIMAL_PURPOSE',
        speciesCode: null,
        code: 'WILD',
        description: 'Wild',
        order: '0001',
        index: 1,
        isAvian: false
      }),
      referenceItem({
        type: 'SPECIES_ANIMAL_PURPOSE',
        speciesCode: null,
        code: 'BREEDLAY',
        description: 'Breeder/Parent - Layer',
        order: '0002',
        index: 2,
        isAvian: true
      })
    ]
    const docClient = createDocClient({
      HORSE: {
        Items: [referenceItem({
          type: 'SPECIES',
          code: 'HORSE',
          description: 'Horse',
          order: '0001',
          index: 0,
          isAvian: false,
          isMammal: true,
          isRuminant: false,
          mostCommon: false
        })]
      },
      'REF#SPECIES_ANIMAL_PURPOSE': { Items: purposeItems }
    })

    const details = await getAnimalDetails(docClient, 'HORSE')

    expect(details.purposes).toEqual([{ value: 'WILD', label: 'Wild' }])
  })

  test('uses only species-specific purposes when the species has its own', async () => {
    const docClient = createDocClient({
      CATTLE: {
        Items: [referenceItem({
          type: 'SPECIES',
          code: 'CATTLE',
          description: 'Cattle',
          order: '0001',
          index: 0,
          isAvian: false,
          isMammal: true,
          isRuminant: true,
          mostCommon: true
        })]
      },
      'REF#SPECIES_ANIMAL_PURPOSE': {
        Items: [
          referenceItem({
            type: 'SPECIES_ANIMAL_PURPOSE',
            speciesCode: null,
            code: 'WILD',
            description: 'Wild',
            order: '0001',
            index: 1,
            isAvian: false
          }),
          referenceItem({
            type: 'SPECIES_ANIMAL_PURPOSE',
            speciesCode: 'CATTLE',
            code: 'MILK',
            description: 'Dairy',
            order: '0002',
            index: 2,
            isAvian: false
          })
        ]
      }
    })

    const details = await getAnimalDetails(docClient, 'CATTLE')

    expect(details.purposes).toEqual([{ value: 'MILK', label: 'Dairy' }])
  })

  test('returns undefined when the species code is not found', async () => {
    const docClient = createDocClient({
      CATTLE: {
        Items: [referenceItem({
          type: 'SPECIES',
          code: 'CATTLE',
          description: 'Cattle',
          order: '0001',
          index: 0,
          isAvian: false,
          isMammal: true,
          isRuminant: true,
          mostCommon: true
        })]
      }
    })

    await expect(getAnimalDetails(docClient, 'UNKNOWN')).resolves.toBeUndefined()
    expect(docClient.send).toHaveBeenCalledTimes(1)
  })

  test('returns empty lists when the species has no configured reference options', async () => {
    const docClient = createDocClient({
      CATTLE: {
        Items: [referenceItem({
          type: 'SPECIES',
          code: 'CATTLE',
          description: 'Cattle',
          order: '0001',
          index: 0,
          isAvian: false,
          isMammal: true,
          isRuminant: true,
          mostCommon: true
        })]
      }
    })

    await expect(getAnimalDetails(docClient, 'CATTLE')).resolves.toEqual({
      speciesId: 'CATTLE',
      isAvian: false,
      isMammal: true,
      isRuminant: true,
      ageCategories: [],
      ageUnits: [
        { value: 'DAYS', label: 'Days' },
        { value: 'WEEKS', label: 'Weeks' },
        { value: 'MONTHS', label: 'Months' },
        { value: 'YEARS', label: 'Years' }
      ],
      purposes: [],
      keepingTypes: [],
      breeds: [],
      sexes: [],
      organicAccreditationApplicable: false,
      clinicalSigns: []
    })
    expect(docClient.pages.get('REF#SPECIES_ANIMAL_BREED')).toBe(1)
    expect(docClient.pages.get('REF#SPECIES_ANIMAL_PURPOSE')).toBe(1)
    expect(docClient.pages.get('REF#SPECIES_HOUSING')).toBe(1)
    expect(docClient.pages.get('REF#SEX_GROUP')).toBe(1)
    expect(docClient.pages.get('REF#AGE_CATEGORY')).toBe(1)
  })

  test('uses fallback labels and filters options by species applicability', async () => {
    const docClient = createDocClient({
      HORSE: {
        Items: [referenceItem({
          type: 'SPECIES',
          code: 'HORSE',
          description: 'Horse',
          order: '0001',
          index: 0,
          isAvian: false,
          isMammal: true,
          isRuminant: false
        })]
      },
      'REF#AGE_CATEGORY': {
        Items: [
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'NAMED',
            description: null,
            name: 'Named option',
            order: '0001',
            index: 1
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'OTHER_SPECIES',
            description: 'Other species excluded',
            order: '0002',
            index: 2,
            excludeSpeciesLimsCodes: ['CATTLE']
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'EXCLUDED_SPECIES',
            description: 'Horse excluded',
            order: '0003',
            index: 3,
            excludeSpeciesLimsCodes: ['HORSE']
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'AVIAN',
            description: 'Avian only',
            order: '0004',
            index: 4,
            isAvian: true
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'MAMMAL',
            description: 'Mammal',
            order: '0005',
            index: 5,
            isAvian: false
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'EXCLUDE_AVIAN',
            description: 'Excluded for avian',
            order: '0006',
            index: 6,
            excludeAvian: true
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'AVIAN_ONLY_FLAG',
            description: 'Avian species only',
            order: '0007',
            index: 7,
            forAvianSpecies: true
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'MAMMAL_ONLY_FLAG',
            description: 'Non-avian species only',
            order: '0008',
            index: 8,
            forAvianSpecies: false
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'NO_LABEL',
            description: null,
            order: '0009',
            index: 9
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: 'NON_STRING_LABEL',
            description: null,
            name: 10,
            order: '0010',
            index: 10
          }),
          referenceItem({
            type: 'AGE_CATEGORY',
            code: undefined,
            description: 'Missing code',
            order: '0011',
            index: 11
          })
        ]
      },
      'REF#ORGANIC_ENVIRONMENT': {
        Items: [referenceItem({
          type: 'ORGANIC_ENVIRONMENT',
          code: 'ORGANIC',
          description: 'Organic',
          order: '0001',
          index: 1,
          forAvianSpecies: false
        })]
      }
    })

    const details = await getAnimalDetails(docClient, 'HORSE')

    expect(details.ageCategories).toEqual([
      { value: 'NAMED', label: 'Named option' },
      { value: 'OTHER_SPECIES', label: 'Other species excluded' },
      { value: 'MAMMAL', label: 'Mammal' },
      { value: 'EXCLUDE_AVIAN', label: 'Excluded for avian' },
      { value: 'MAMMAL_ONLY_FLAG', label: 'Non-avian species only' }
    ])
    expect(details.organicAccreditationApplicable).toBe(true)
  })
})
