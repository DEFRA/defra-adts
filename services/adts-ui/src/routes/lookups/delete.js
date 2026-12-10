import { deleteLookupItem, getLookupPage } from '../../backend/lookups.js'
import { backendFailure, CHANGED_BY_SOMEONE_ELSE, CONFIRMATION_KEY, editUrl, lookupHandler, renderError } from './shared.js'

const NOT_FOUND = 404
const CONFLICT = 409
const descriptionOf = (_definition, item) => item.values.description || item.values.name || item.code

const toColumnName = (name) => name.replaceAll(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

const displayValue = (field, value) => {
  if (field.input === 'boolean') {
    return value ? '1' : '0'
  }
  return value ?? ''
}

// Mirrors the production confirmation page: one row per stored column, with lims_code after description
const toDetails = (definition, item) => {
  const columns = definition.fields
    .filter((field) => field.input !== 'species')
    .map((field) => ({ name: toColumnName(field.name), value: displayValue(field, item.values[field.name]) }))
  const codeRow = { name: 'lims_code', value: item.code }
  const afterDescription = columns.findIndex((column) => column.name === 'description') + 1
  columns.splice(afterDescription, 0, codeRow)
  return [
    { name: 'id', value: item.position ?? '' },
    ...(definition.speciesScoped ? [{ name: 'species_code', value: item.speciesCode }] : []),
    ...columns
  ]
}

const findItem = async (definition, code, speciesCode) => {
  const result = await getLookupPage(definition.code, { search: code, pageSize: 'all' })
  if (!result.ok) {
    return { failure: result }
  }
  const item = result.data.items.find((candidate) =>
    candidate.code === code && (!definition.speciesScoped || candidate.speciesCode === speciesCode))
  return { item }
}

const renderConfirm = (h, definition, item, { message, dependants, status = 200 } = {}) =>
  h.view('lookups/delete.njk', {
    pageTitle: `${message ? 'Error: ' : ''}Delete ${descriptionOf(definition, item)}`,
    definition,
    item,
    details: toDetails(definition, item),
    itemName: descriptionOf(definition, item),
    message,
    dependants,
    cancelUrl: editUrl(definition)
  }).code(status)

const showDelete = lookupHandler(async (request, h, definition) => {
  const { code, species = '' } = request.query
  const { item, failure } = await findItem(definition, code, species)
  if (failure) {
    return backendFailure(h, failure)
  }
  if (!item) {
    return renderError(h, NOT_FOUND, 'Page not found', 'That item does not exist.')
  }
  return renderConfirm(h, definition, item)
})

const saveDelete = lookupHandler(async (request, h, definition) => {
  const { code, speciesCode = '', version } = request.payload ?? {}
  const result = await deleteLookupItem(definition.code, { code, speciesCode, version: Number.parseInt(version, 10) || 0 })

  if (result.ok) {
    request.yar.flash(CONFIRMATION_KEY, `${code} deleted`)
    return h.redirect(editUrl(definition))
  }

  const { item } = await findItem(definition, code, speciesCode)
  const shown = item ?? { code, speciesCode, version: Number.parseInt(version, 10) || 0, values: {} }

  if (result.category === 'has_dependants') {
    return renderConfirm(h, definition, shown, {
      dependants: result.dependants,
      message: `${descriptionOf(definition, shown)} cannot be deleted because other items depend on it.`,
      status: CONFLICT
    })
  }
  if (result.category === 'conflict' || result.status === NOT_FOUND) {
    return renderConfirm(h, definition, shown, {
      message: `This item ${CHANGED_BY_SOMEONE_ELSE}.`,
      status: CONFLICT
    })
  }
  return backendFailure(h, result)
})

export default function registerDeleteRoutes (server) {
  server.route([
    { method: 'GET', path: '/crud/{n}/delete', handler: showDelete },
    { method: 'POST', path: '/crud/{n}/delete', handler: saveDelete }
  ])
}
