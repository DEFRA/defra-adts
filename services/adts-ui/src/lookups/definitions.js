const text = (name, label) => ({ name, label, input: 'text' })
const bool = (name, label) => ({ name, label, input: 'boolean' })
const index = { name: 'index', label: 'Display order', input: 'number' }
const description = text('description', 'Description')
const speciesCode = { name: 'speciesCode', label: 'Species', input: 'species' }

const define = (label, code, fields, extra = {}) => ({
  label,
  code,
  speciesScoped: false,
  fields: [...fields, index],
  ...extra
})

export const MAX_CREATE_ROWS = 10
export const PAGE_SIZE = 50

// Lookup numbers follow the order of this list, starting at 1
export const lookupDefinitions = [
  define('Age Categories', 'age_categories', [description, bool('isAvian', 'Is avian')]),
  define('Clinical Signs', 'clinical_signs', [description, bool('isAvian', 'Is avian')]),
  define('Counties', 'counties', [text('name', 'Name')]),
  define('Organic Environment', 'organic_environment', [description, bool('forAvianSpecies', 'For avian species')]),
  define('Sex Groups', 'sex_groups', [description, bool('excludeAvian', 'Exclude avian')]),
  define('Species', 'species', [
    description,
    bool('mostCommon', 'Most common'),
    bool('isAvian', 'Is avian'),
    bool('isMammal', 'Is mammal'),
    bool('isRuminant', 'Is ruminant')
  ]),
  define('Species Animal Breeds', 'species_animal_breeds', [speciesCode, description], { speciesScoped: true }),
  define('Species Animal Purposes', 'species_animal_purposes', [speciesCode, description, bool('isAvian', 'Is avian')], { speciesScoped: true }),
  define('Species Housings', 'species_housings', [description, bool('isAvian', 'Is avian')])
].map((definition, position) => ({ number: position + 1, ...definition }))

export const findLookupByNumber = (value) => {
  const number = /^\d+$/.test(String(value)) ? Number(value) : Number.NaN
  return lookupDefinitions.find((definition) => definition.number === number)
}

export const findLookupByCode = (code) =>
  lookupDefinitions.find((definition) => definition.code === code)
