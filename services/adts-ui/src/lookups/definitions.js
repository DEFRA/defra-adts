const text = (name, label) => ({ name, label, input: 'text' })
const bool = (name, label) => ({ name, label, input: 'boolean' })
const index = { name: 'index', label: 'Display order', input: 'number' }
const description = text('description', 'Description')
const speciesCode = { name: 'speciesCode', label: 'Species', input: 'species' }

const define = (number, label, code, fields, extra = {}) => ({
  number,
  label,
  code,
  speciesScoped: false,
  fields: [...fields, index],
  ...extra
})

export const MAX_CREATE_ROWS = 10
export const PAGE_SIZE = 50

export const lookupDefinitions = [
  define(1, 'Age Categories', 'age_categories', [description, bool('isAvian', 'Is avian')]),
  define(2, 'Clinical Signs', 'clinical_signs', [description, bool('isAvian', 'Is avian')]),
  define(3, 'Counties', 'counties', [text('name', 'Name')]),
  define(4, 'Organic Environment', 'organic_environment', [description, bool('forAvianSpecies', 'For avian species')]),
  define(5, 'Sex Groups', 'sex_groups', [description, bool('excludeAvian', 'Exclude avian')]),
  define(6, 'Species', 'species', [
    description,
    bool('mostCommon', 'Most common'),
    bool('isAvian', 'Is avian'),
    bool('isMammal', 'Is mammal'),
    bool('isRuminant', 'Is ruminant')
  ]),
  define(7, 'Species Animal Breeds', 'species_animal_breeds', [speciesCode, description], { speciesScoped: true }),
  define(8, 'Species Animal Purposes', 'species_animal_purposes', [speciesCode, description, bool('isAvian', 'Is avian')], { speciesScoped: true }),
  define(9, 'Species Housings', 'species_housings', [description, bool('isAvian', 'Is avian')])
]

export const findLookupByNumber = (value) => {
  const number = /^\d+$/.test(String(value)) ? Number(value) : NaN
  return lookupDefinitions.find((definition) => definition.number === number)
}

export const findLookupByCode = (code) =>
  lookupDefinitions.find((definition) => definition.code === code)
