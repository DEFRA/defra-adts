export const CODE_MAX_LENGTH = 50
export const TEXT_MAX_LENGTH = 200
export const INDEX_MAX = 9999

const text = (name) => ({ name, input: 'text' })
const boolean = (name) => ({ name, input: 'boolean' })
const index = { name: 'index', input: 'integer' }
const speciesSelect = { name: 'speciesCode', input: 'species' }

const define = ({
  number,
  label,
  code,
  key,
  nameField = 'description',
  fields,
  speciesScoped = false,
  nameIndex = false
}) => Object.freeze({
  number,
  label,
  code,
  key,
  partition: `REF#${key}`,
  nameField,
  speciesScoped,
  nameIndex,
  fields: Object.freeze([...(speciesScoped ? [speciesSelect] : []), ...fields, index])
})

// `fields` list the editable attributes (code is item-level and fixed after creation).
export const lookupTypes = Object.freeze([
  define({ number: 1, label: 'Age Categories', code: 'age_categories', key: 'AGE_CATEGORY', fields: [text('description'), boolean('isAvian')] }),
  define({ number: 2, label: 'Clinical Signs', code: 'clinical_signs', key: 'CLINICAL_SIGN', nameIndex: true, fields: [text('description'), boolean('isAvian')] }),
  define({ number: 3, label: 'Counties', code: 'counties', key: 'COUNTY', nameField: 'name', nameIndex: true, fields: [text('name')] }),
  define({ number: 4, label: 'Organic Environment', code: 'organic_environment', key: 'ORGANIC_ENVIRONMENT', fields: [text('description'), boolean('forAvianSpecies')] }),
  define({ number: 5, label: 'Sex Groups', code: 'sex_groups', key: 'SEX_GROUP', fields: [text('description'), boolean('excludeAvian')] }),
  define({
    number: 6,
    label: 'Species',
    code: 'species',
    key: 'SPECIES',
    nameIndex: true,
    fields: [text('description'), boolean('mostCommon'), boolean('isAvian'), boolean('isMammal'), boolean('isRuminant')]
  }),
  define({ number: 7, label: 'Species Animal Breeds', code: 'species_animal_breeds', key: 'SPECIES_ANIMAL_BREED', speciesScoped: true, nameIndex: true, fields: [text('description')] }),
  define({ number: 8, label: 'Species Animal Purposes', code: 'species_animal_purposes', key: 'SPECIES_ANIMAL_PURPOSE', speciesScoped: true, nameIndex: true, fields: [text('description'), boolean('isAvian')] }),
  define({ number: 9, label: 'Species Housings', code: 'species_housings', key: 'SPECIES_HOUSING', nameIndex: true, fields: [text('description'), boolean('isAvian')] })
])

export const getLookupType = (code) => lookupTypes.find((type) => type.code === code)

export const valueFields = (type) => type.fields.filter(({ name }) => name !== 'speciesCode')

export const SPECIES_TYPE = getLookupType('species')
