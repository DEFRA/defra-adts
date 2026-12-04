import { getLookupPage, updateLookupItems } from '../../backend/lookups.js'
import {
  backendFailure,
  buildErrors,
  CONFIRMATION_KEY,
  editUrl,
  isUnchanged,
  loadSpeciesOptions,
  lookupHandler,
  parsePage,
  readRows,
  toUpdateItems
} from './shared.js'

const BAD_REQUEST = 400
const CONFLICT = 409
const ROW_ERRORS = new Set(['validation_error', 'conflict', 'not_found', 'duplicate_code'])

const toRow = (item, index) => ({
  row: index,
  position: String(item.position),
  code: item.code,
  speciesCode: item.speciesCode || '',
  version: item.version,
  originalIndex: item.values?.index === undefined ? '' : String(item.values.index),
  values: item.values
})

const renderEdit = (h, request, definition, { data, speciesOptions, rows, errors = { summary: [], byField: {}, general: [] }, status = 200 }) =>
  h.view('lookups/edit.njk', {
    pageTitle: `Edit ${definition.label} Lookup Table`,
    definition,
    rows,
    page: data.page,
    pageCount: data.pageCount,
    previousUrl: data.page > 1 ? editUrl(definition, { page: data.page - 1 }) : undefined,
    nextUrl: data.page < data.pageCount ? editUrl(definition, { page: data.page + 1 }) : undefined,
    speciesOptions,
    errors,
    confirmation: request.yar.flash(CONFIRMATION_KEY)[0]
  }).code(status)

const loadPage = async (definition, page) => {
  const result = await getLookupPage(definition.code, { page })
  if (!result.ok) {
    return { failure: result }
  }
  const species = await loadSpeciesOptions(definition)
  if (species.failure) {
    return { failure: species.failure }
  }
  return { data: result.data, speciesOptions: species.options }
}

const showEdit = lookupHandler(async (request, h, definition) => {
  const page = parsePage(request.query.page)
  const loaded = await loadPage(definition, page)
  if (loaded.failure) {
    return backendFailure(h, loaded.failure)
  }
  const rows = loaded.data.items.map(toRow)
  return renderEdit(h, request, definition, { ...loaded, rows })
})

const saveEdit = lookupHandler(async (request, h, definition) => {
  const payload = request.payload ?? {}
  const page = parsePage(payload.page)
  const rows = readRows(payload, definition)

  const loaded = await loadPage(definition, page)
  if (loaded.failure) {
    return backendFailure(h, loaded.failure)
  }

  // Only rows the administrator changed are saved, so untouched rows are never revalidated
  const changed = rows.filter((row) => !loaded.data.items.some((item) => isUnchanged(row, item, definition)))
  if (!changed.length) {
    request.yar.flash(CONFIRMATION_KEY, 'No changes to save')
    return h.redirect(editUrl(definition, { page }))
  }

  const result = await updateLookupItems(definition.code, toUpdateItems(changed, definition))

  if (result.ok) {
    request.yar.flash(CONFIRMATION_KEY, `Changes saved (${result.data.updated ?? 0} ${result.data.updated === 1 ? 'item' : 'items'} updated)`)
    return h.redirect(editUrl(definition, { page }))
  }

  if (!ROW_ERRORS.has(result.category) || (result.status === 404 && !result.errors.length)) {
    return backendFailure(h, result)
  }

  const errors = buildErrors(changed, result.errors, definition, { labelRow: (row) => `Item ${row.position}` })
  const status = result.status === CONFLICT || result.status === 404 ? CONFLICT : BAD_REQUEST
  return renderEdit(h, request, definition, { ...loaded, rows, errors, status })
})

export default (server) => {
  server.route([
    { method: 'GET', path: '/crud/{n}/edit', handler: showEdit },
    { method: 'POST', path: '/crud/{n}/edit', handler: saveEdit }
  ])
}
