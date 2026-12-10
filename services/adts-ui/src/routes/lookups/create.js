import { createLookupItems } from '../../backend/lookups.js'
import { MAX_CREATE_ROWS } from '../../lookups/definitions.js'
import {
  backendFailure,
  buildErrors,
  CONFIRMATION_KEY,
  editUrl,
  loadSpeciesOptions,
  lookupHandler,
  readRows,
  toCreateItems
} from './shared.js'

const BAD_REQUEST = 400
const CONFLICT = 409
const ROW_ERRORS = new Set(['validation_error', 'duplicate_code'])

const blankRows = (definition) =>
  Array.from({ length: MAX_CREATE_ROWS }, (_unused, row) => ({
    row,
    position: 'n/a',
    code: '',
    speciesCode: '',
    version: 0,
    values: Object.fromEntries(definition.fields.map(({ name, input }) => [name, input === 'boolean' ? false : '']))
  }))

const noErrors = () => ({ summary: [], byField: {}, general: [] })

const renderCreate = (h, definition, speciesOptions, rows, errors = noErrors(), status = 200) =>
  h.view('lookups/create.njk', {
    pageTitle: `${errors.summary.length ? 'Error: ' : ''}Create ${definition.label} Lookup Table Values`,
    definition,
    rows,
    speciesOptions,
    errors,
    cancelUrl: editUrl(definition)
  }).code(status)

const showCreate = lookupHandler(async (_request, h, definition) => {
  const species = await loadSpeciesOptions(definition)
  if (species.failure) {
    return backendFailure(h, species.failure)
  }
  return renderCreate(h, definition, species.options, blankRows(definition))
})

const saveCreate = lookupHandler(async (request, h, definition) => {
  const rows = readRows({ ...request.payload, rowCount: MAX_CREATE_ROWS }, definition)
    .map((row) => ({ ...row, position: 'n/a' }))
  const result = await createLookupItems(definition.code, toCreateItems(rows, definition))

  if (result.ok) {
    const created = result.data.created ?? 0
    request.yar.flash(CONFIRMATION_KEY, `${created} ${created === 1 ? 'item' : 'items'} created`)
    return h.redirect(editUrl(definition))
  }

  if (!ROW_ERRORS.has(result.category)) {
    return backendFailure(h, result)
  }

  const species = await loadSpeciesOptions(definition)
  if (species.failure) {
    return backendFailure(h, species.failure)
  }
  const errors = buildErrors(rows, result.errors, definition, { labelRow: (row) => `Row ${row.row + 1}` })
  if (!errors.summary.length) {
    errors.summary.push({ text: 'Complete at least one row', href: '#row-0' })
  }
  return renderCreate(h, definition, species.options, rows, errors, result.status === CONFLICT ? CONFLICT : BAD_REQUEST)
})

export default function registerCreateRoutes (server) {
  server.route([
    { method: 'GET', path: '/crud/{n}/create', handler: showCreate },
    { method: 'POST', path: '/crud/{n}/create', handler: saveCreate }
  ])
}
