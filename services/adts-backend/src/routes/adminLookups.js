import Joi from 'joi'
import { constants } from 'node:http2'
import { getLookupType, lookupTypes, valueFields } from '../data/lookups/definitions.js'
import { countSpeciesDependants, hasDependants } from '../data/lookups/dependencies.js'
import {
  ConflictError,
  createItems,
  deleteItem,
  listAll,
  updateItems
} from '../data/lookups/repository.js'
import {
  MAX_CREATE_ROWS,
  MAX_UPDATE_ROWS,
  findDuplicateCodes,
  submissionSchema,
  validateRows
} from '../data/lookups/validation.js'

const PAGE_SIZE = 50
const DEFAULT_USER = 'unauthenticated'
const MAX_USER_LENGTH = 200
const MAX_SEARCH_LENGTH = 200

const { HTTP_STATUS_BAD_REQUEST, HTTP_STATUS_NOT_FOUND, HTTP_STATUS_CONFLICT, HTTP_STATUS_SERVICE_UNAVAILABLE } = constants

const respond = (h, body, status) => h.response(body).code(status)

const notFoundType = (h) => respond(h, { category: 'not_found' }, HTTP_STATUS_NOT_FOUND)

const unavailable = (h, error) => {
  console.error('Admin lookup data store failure:', error.message)
  return respond(h, { category: 'dependency_unavailable' }, HTTP_STATUS_SERVICE_UNAVAILABLE)
}

const adminUser = (request) => {
  const header = request.headers['x-admin-user']
  const user = typeof header === 'string' ? header.trim().slice(0, MAX_USER_LENGTH) : ''
  return user || DEFAULT_USER
}

const audit = (type, item, action, user, timestamp) => {
  console.info(JSON.stringify({
    event: 'admin.lookup.audit',
    type: type.code,
    code: item.code,
    ...(item.speciesCode && { speciesCode: item.speciesCode }),
    action,
    user,
    timestamp
  }))
}

const byIndexThenCode = (a, b) =>
  (a.index ?? 0) - (b.index ?? 0) || String(a.code).localeCompare(String(b.code))

const toResponseItem = (type, item, position) => ({
  position,
  code: item.code,
  ...(type.speciesScoped && { speciesCode: item.speciesCode }),
  version: item.version ?? 0,
  values: Object.fromEntries(valueFields(type).map(({ name }) => [name, item[name]]))
})

const matchesSearch = (type, item, search) =>
  String(item.code).toLowerCase().includes(search) ||
  String(item[type.nameField] ?? '').toLowerCase().includes(search)

const listQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  search: Joi.string().trim().allow('').max(MAX_SEARCH_LENGTH).default(''),
  pageSize: Joi.alternatives().try(Joi.number().valid(PAGE_SIZE), Joi.string().valid('all')).default(PAGE_SIZE)
})

const deleteQuerySchema = Joi.object({
  code: Joi.string().trim().min(1).required(),
  speciesCode: Joi.string().trim().min(1),
  version: Joi.number().integer().min(0).required()
})

// `originalIndex` tells apart stored items that share a code
const identityMatches = (type, item, row) =>
  String(item.code).toLowerCase() === String(row.code).toLowerCase() &&
  (!type.speciesScoped || item.speciesCode === row.speciesCode) &&
  (row.originalIndex === undefined || item.index === row.originalIndex)

const handleList = (getDynamoClient) => async (request, h) => {
  const type = getLookupType(request.params.type)
  if (!type) {
    return notFoundType(h)
  }

  const { page, search, pageSize } = request.query
  try {
    const ordered = (await listAll(getDynamoClient(), type)).sort(byIndexThenCode)
    const numbered = ordered.map((item, position) => ({ item, position: position + 1 }))
    const term = search.toLowerCase()
    const matching = term ? numbered.filter(({ item }) => matchesSearch(type, item, term)) : numbered
    const all = pageSize === 'all'
    const pageCount = all ? 1 : Math.max(1, Math.ceil(matching.length / PAGE_SIZE))
    const current = all ? 1 : Math.min(page, pageCount)
    const slice = all ? matching : matching.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

    return h.response({
      type: type.code,
      label: type.label,
      fields: type.fields,
      page: current,
      pageCount,
      pageSize,
      total: matching.length,
      items: slice.map(({ item, position }) => toResponseItem(type, item, position))
    })
  } catch (error) {
    return unavailable(h, error)
  }
}

const validationFailure = (h, errors, category = 'validation_error', status = HTTP_STATUS_BAD_REQUEST) =>
  respond(h, { category, errors }, status)

const parseSubmission = (payload, max) => {
  const { error } = submissionSchema(max).validate(payload)
  return error
    ? [{ field: 'items', message: `Submit between 1 and ${max} items` }]
    : undefined
}

const loadSpeciesCodes = async (docClient, type) => {
  if (!type.speciesScoped) {
    return new Set()
  }

  const species = await listAll(docClient, getLookupType('species'))
  return new Set(species.map((item) => item.code))
}

const rowOfCode = (rows, code) => rows.findIndex((row) => String(row?.code ?? '').trim() === code) + 1

const handleCreate = (getDynamoClient) => async (request, h) => {
  const type = getLookupType(request.params.type)
  if (!type) {
    return notFoundType(h)
  }

  const submissionErrors = parseSubmission(request.payload, MAX_CREATE_ROWS)
  if (submissionErrors) {
    return validationFailure(h, submissionErrors)
  }

  const user = adminUser(request)
  const now = new Date().toISOString()
  try {
    const docClient = getDynamoClient()
    const speciesCodes = await loadSpeciesCodes(docClient, type)
    const { errors, rows } = validateRows(type, request.payload.items, { mode: 'create', speciesCodes })
    if (errors.length > 0) {
      return validationFailure(h, errors)
    }
    if (rows.length === 0) {
      return validationFailure(h, [{ field: 'items', message: 'Enter at least one item' }])
    }

    const existing = await listAll(docClient, type)
    const duplicates = findDuplicateCodes(type, rows, existing)
    if (duplicates.length > 0) {
      return validationFailure(h, duplicates, 'duplicate_code', HTTP_STATUS_CONFLICT)
    }

    await createItems(docClient, type, rows, { user, now, existing })
    rows.forEach((row) => audit(type, row, 'create', user, now))
    return respond(h, { created: rows.length }, constants.HTTP_STATUS_CREATED)
  } catch (error) {
    if (error instanceof ConflictError) {
      const errors = error.codes.map((code) => ({
        row: rowOfCode(request.payload.items, code),
        field: 'code',
        message: 'Code is already used'
      }))
      return validationFailure(h, errors, 'duplicate_code', HTTP_STATUS_CONFLICT)
    }
    return unavailable(h, error)
  }
}

const identityOf = (row) => ({
  code: row.code,
  ...(row.speciesCode && { speciesCode: row.speciesCode })
})

const handleUpdate = (getDynamoClient) => async (request, h) => {
  const type = getLookupType(request.params.type)
  if (!type) {
    return notFoundType(h)
  }

  const submissionErrors = parseSubmission(request.payload, MAX_UPDATE_ROWS)
  if (submissionErrors) {
    return validationFailure(h, submissionErrors)
  }

  const { errors, rows } = validateRows(type, request.payload.items, { mode: 'update' })
  const failures = errors.length > 0 ? errors : findDuplicateCodes(type, rows)
  if (failures.length > 0) {
    return validationFailure(h, failures)
  }

  const user = adminUser(request)
  const now = new Date().toISOString()
  try {
    const docClient = getDynamoClient()
    const stored = await listAll(docClient, type)
    const matched = rows.map((row) => ({ row, existing: stored.find((item) => identityMatches(type, item, row)) }))

    const missing = matched.filter(({ existing }) => !existing)
    if (missing.length > 0) {
      return respond(h, { category: 'not_found', errors: missing.map(({ row }) => identityOf(row)) }, HTTP_STATUS_NOT_FOUND)
    }

    const stale = matched.filter(({ row, existing }) => (existing.version ?? 0) !== row.version)
    if (stale.length > 0) {
      return respond(h, { category: 'conflict', errors: stale.map(({ row }) => identityOf(row)) }, HTTP_STATUS_CONFLICT)
    }

    const updated = await updateItems(
      docClient,
      type,
      matched.map(({ row, existing }) => ({ existing, values: row.values })),
      { user, now }
    )
    updated.forEach((item) => audit(type, item, 'update', user, now))
    return h.response({ updated: updated.length })
  } catch (error) {
    if (error instanceof ConflictError) {
      return respond(h, { category: 'conflict', errors: error.codes.map((code) => ({ code })) }, HTTP_STATUS_CONFLICT)
    }
    return unavailable(h, error)
  }
}

const handleDelete = (getDynamoClient) => async (request, h) => {
  const type = getLookupType(request.params.type)
  if (!type) {
    return notFoundType(h)
  }

  const { code, speciesCode, version } = request.query
  if (type.speciesScoped && !speciesCode) {
    return validationFailure(h, [{ field: 'speciesCode', message: 'Species is required' }])
  }

  const user = adminUser(request)
  const now = new Date().toISOString()
  try {
    const docClient = getDynamoClient()
    const existing = (await listAll(docClient, type)).find((item) => identityMatches(type, item, { code, speciesCode }))
    if (!existing) {
      return respond(h, { category: 'not_found' }, HTTP_STATUS_NOT_FOUND)
    }
    if ((existing.version ?? 0) !== version) {
      return respond(h, { category: 'conflict' }, HTTP_STATUS_CONFLICT)
    }

    if (type.code === 'species') {
      const dependants = await countSpeciesDependants(docClient, existing.code)
      if (hasDependants(dependants)) {
        return respond(h, { category: 'has_dependants', dependants }, HTTP_STATUS_CONFLICT)
      }
    }

    await deleteItem(docClient, existing)
    audit(type, existing, 'delete', user, now)
    return h.response().code(constants.HTTP_STATUS_NO_CONTENT)
  } catch (error) {
    if (error instanceof ConflictError) {
      return respond(h, { category: 'conflict' }, HTTP_STATUS_CONFLICT)
    }
    return unavailable(h, error)
  }
}

const registerAdminLookupRoutes = (server, getDynamoClient) => {
  const options = { auth: false }

  server.route([
    {
      method: 'GET',
      path: '/admin/lookups',
      options,
      handler: () => lookupTypes.map(({ number, label, code }) => ({ number, label, code }))
    },
    {
      method: 'GET',
      path: '/admin/lookups/{type}',
      options: { ...options, validate: { query: listQuerySchema } },
      handler: handleList(getDynamoClient)
    },
    {
      method: 'POST',
      path: '/admin/lookups/{type}/items',
      options,
      handler: handleCreate(getDynamoClient)
    },
    {
      method: 'PUT',
      path: '/admin/lookups/{type}/items',
      options,
      handler: handleUpdate(getDynamoClient)
    },
    {
      method: 'DELETE',
      path: '/admin/lookups/{type}/items',
      options: { ...options, validate: { query: deleteQuerySchema } },
      handler: handleDelete(getDynamoClient)
    }
  ])
}

export default registerAdminLookupRoutes
