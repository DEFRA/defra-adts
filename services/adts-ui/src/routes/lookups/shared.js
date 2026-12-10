import { findLookupByNumber, PAGE_SIZE } from '../../lookups/definitions.js'
import { getAllSpecies } from '../../backend/lookups.js'

export const CONFIRMATION_KEY = 'lookupConfirmation'
const NOT_FOUND = 404
const SERVICE_UNAVAILABLE = 503
const BAD_GATEWAY = 502
export const CHANGED_BY_SOMEONE_ELSE =
  'has been changed or deleted by someone else. Reload the page and try again'

export const renderError = (h, status, heading, message) =>
  h.view('lookups/error.njk', { pageTitle: heading, heading, message }).code(status)

export const unknownLookup = (h) =>
  renderError(h, NOT_FOUND, 'Page not found', 'That lookup table does not exist.')

export const backendFailure = (h, result) => {
  if (result.status === NOT_FOUND) {
    return renderError(h, NOT_FOUND, 'Page not found', 'That lookup table or item does not exist.')
  }
  const status = result.status === SERVICE_UNAVAILABLE ? SERVICE_UNAVAILABLE : BAD_GATEWAY
  return renderError(h, status, 'Sorry, there is a problem with the service', 'The lookup data could not be reached. No changes were made. Try again later.')
}

export const unexpectedFailure = (h, error) => {
  console.error('Lookup administration request failed:', error.message)
  return renderError(h, BAD_GATEWAY, 'Sorry, there is a problem with the service', 'The lookup data could not be reached. No changes were made. Try again later.')
}

// Wraps a handler: resolves the lookup type from the path and converts failures into error pages.
export const lookupHandler = (handler) => async (request, h) => {
  const definition = findLookupByNumber(request.params.n)
  if (!definition) {
    return unknownLookup(h)
  }
  try {
    return await handler(request, h, definition)
  } catch (error) {
    return unexpectedFailure(h, error)
  }
}

export const parsePage = (value) => {
  const page = Number.parseInt(value, 10)
  return Number.isInteger(page) && page > 0 ? page : 1
}

export const editUrl = (definition, { page } = {}) => {
  const query = new URLSearchParams()
  if (page && page > 1) {
    query.set('page', String(page))
  }
  const suffix = query.toString()
  const base = `/crud/${definition.number}/edit`
  return suffix ? `${base}?${suffix}` : base
}

export const loadSpeciesOptions = async (definition) => {
  if (!definition.speciesScoped) {
    return { options: [] }
  }
  const result = await getAllSpecies()
  if (!result.ok) {
    return { failure: result }
  }
  return {
    options: result.data.items.map((item) => ({
      value: item.code,
      text: item.values.description || item.code
    }))
  }
}

const toIndex = (value) => (/^\d+$/.test(value) ? Number(value) : value)

const readField = (payload, field, row) => {
  const raw = payload[`${field.name}_${row}`]
  if (field.input === 'boolean') {
    return raw === 'true'
  }
  const value = typeof raw === 'string' ? raw.trim() : ''
  return field.input === 'number' ? toIndex(value) : value
}

const asString = (value) => (typeof value === 'string' ? value : '')

// Rebuilds the posted rows so they can be re-rendered with the user's values.
export const readRows = (payload, definition, { skipBlank = false } = {}) => {
  const count = Math.min(Math.max(Number.parseInt(payload.rowCount, 10) || 0, 0), PAGE_SIZE)
  const rows = []
  for (let row = 0; row < count; row++) {
    const values = Object.fromEntries(
      definition.fields.map((field) => [field.name, readField(payload, field, row)])
    )
    const item = {
      row,
      position: asString(payload[`position_${row}`]) || String(row + 1),
      code: asString(payload[`code_${row}`]).trim(),
      speciesCode: asString(payload[`originalSpeciesCode_${row}`]),
      version: Number.parseInt(payload[`version_${row}`], 10) || 0,
      originalIndex: asString(payload[`originalIndex_${row}`]),
      values
    }
    if (!skipBlank || !isBlankRow(item)) {
      rows.push(item)
    }
  }
  return rows
}

const isBlankRow = ({ code, values }) =>
  !code && Object.values(values).every((value) => value === '' || value === false)

const withoutSpecies = (values) =>
  Object.fromEntries(Object.entries(values).filter(([name]) => name !== 'speciesCode'))

const comparable = (field, value) =>
  field.input === 'boolean' ? Boolean(value) : String(value ?? '').trim()

// True when a submitted row still matches the stored item, so it needs no update or validation
export const isUnchanged = (row, item, definition) =>
  row.code === item.code &&
  row.speciesCode === (item.speciesCode || '') &&
  row.version === item.version &&
  definition.fields
    .filter((field) => field.input !== 'species')
    .every((field) => comparable(field, row.values[field.name]) === comparable(field, item.values[field.name]))

export const toUpdateItems = (rows, definition) =>
  rows.map(({ code, speciesCode, version, originalIndex, values }) => ({
    code,
    ...(originalIndex !== '' && originalIndex !== undefined && { originalIndex: Number(originalIndex) }),
    ...(definition.speciesScoped && { speciesCode }),
    version,
    values: withoutSpecies(values)
  }))

export const toCreateItems = (rows, definition) =>
  rows.map(({ code, values }) => ({
    code,
    ...(definition.speciesScoped && { speciesCode: values.speciesCode }),
    values: Object.fromEntries(
      Object.entries(withoutSpecies(values)).filter(([name, value]) => !(name === 'index' && value === ''))
    )
  }))

const unmatchedEntry = (error, rows) => {
  if (error.code) {
    const item = rows.find(({ code }) => code === error.code)
    const text = `Item ${error.code} ${CHANGED_BY_SOMEONE_ELSE}`
    return { entry: { text, href: item ? `#row-${item.row}` : '#' }, general: text }
  }
  return { entry: { text: error.message || 'There is a problem with the submitted values', href: '#' } }
}

const rowEntry = (error, source, fieldNames, labelRow) => {
  const field = fieldNames.has(error.field) ? error.field : undefined
  const id = field ? `${field}_${source.row}` : `row-${source.row}`
  const text = error.message || 'Enter a valid value'
  return {
    entry: { text: `${labelRow(source)}: ${text}`, href: `#${id}` },
    field: field && { key: `${field}_${source.row}`, text }
  }
}

// Maps backend { row, field, message } errors onto the form rows and an error summary.
export const buildErrors = (rows, backendErrors, definition, { labelRow }) => {
  const summary = []
  const byField = {}
  const general = []
  const fieldNames = new Set(['code', ...definition.fields.map(({ name }) => name)])

  for (const error of backendErrors) {
    const source = Number.isInteger(error.row) ? rows[error.row - 1] : undefined
    const result = source
      ? rowEntry(error, source, fieldNames, labelRow)
      : unmatchedEntry(error, rows)
    summary.push(result.entry)
    if (result.general) {
      general.push(result.general)
    }
    if (result.field) {
      byField[result.field.key] = result.field.text
    }
  }

  return { summary, byField, general }
}
