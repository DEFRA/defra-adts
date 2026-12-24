import { constants } from 'node:http2'
import { ConflictError, createMessage, getMessage, updateMessage } from '../data/informationMessage/repository.js'
import { validateMessage } from '../data/informationMessage/validation.js'

const DEFAULT_USER = 'unauthenticated'
const MAX_USER_LENGTH = 200
const PATH = '/admin/information-message'

const {
  HTTP_STATUS_OK,
  HTTP_STATUS_CREATED,
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_NOT_FOUND,
  HTTP_STATUS_CONFLICT,
  HTTP_STATUS_SERVICE_UNAVAILABLE
} = constants

const respond = (h, body, status) => h.response(body).code(status)

const adminUser = (request) => {
  const header = request.headers['x-admin-user']
  const user = typeof header === 'string' ? header.trim().slice(0, MAX_USER_LENGTH) : ''
  return user || DEFAULT_USER
}

const FIELD_ATTRIBUTES = [
  ['title', 'title'],
  ['content', 'description'],
  ['messageType', 'type'],
  ['displayOnLoginPage', 'isDisabled']
]

// A missing or non-boolean stored isDisabled always counts as a change, so the first save repairs it.
const changedFields = (stored, values) => FIELD_ATTRIBUTES
  .filter(([field]) => stored[field] !== values[field] || (field === 'displayOnLoginPage' && !stored.isDisabledStored))
  .map(([, attribute]) => attribute)

// Field names only: the message text is never logged.
const audit = (action, fields, user, timestamp) => {
  console.info(JSON.stringify({ event: 'admin.informationMessage.audit', action, fields, user, timestamp }))
}

const handleGet = (getDynamoClient) => async (_request, h) => {
  try {
    const message = await getMessage(getDynamoClient())
    if (!message) {
      return respond(h, { category: 'not_found' }, HTTP_STATUS_NOT_FOUND)
    }

    const { title, content, messageType, displayOnLoginPage } = message
    return { title, content, messageType, displayOnLoginPage }
  } catch (error) {
    console.error('Information message data store failure:', error.message)
    return respond(h, { category: 'dependency_unavailable' }, HTTP_STATUS_SERVICE_UNAVAILABLE)
  }
}

const save = async (docClient, stored, values, now) => {
  if (!stored) {
    await createMessage(docClient, values, now)
    return { status: HTTP_STATUS_CREATED, result: 'created', fields: FIELD_ATTRIBUTES.map(([, attribute]) => attribute) }
  }

  const fields = changedFields(stored, values)
  if (fields.length === 0) {
    return { status: HTTP_STATUS_OK, result: 'unchanged', fields }
  }

  await updateMessage(docClient, values, now)
  return { status: HTTP_STATUS_OK, result: 'updated', fields }
}

const handlePut = (getDynamoClient) => async (request, h) => {
  const { values, errors } = validateMessage(request.payload ?? {})
  if (errors.length > 0) {
    return respond(h, { category: 'validation_error', errors }, HTTP_STATUS_BAD_REQUEST)
  }

  const now = new Date().toISOString()
  try {
    const docClient = getDynamoClient()
    const stored = await getMessage(docClient)
    const outcome = await save(docClient, stored, values, now)
    if (outcome.result === 'unchanged') {
      return respond(h, { result: 'unchanged' }, outcome.status)
    }

    audit(outcome.result === 'created' ? 'create' : 'update', outcome.fields, adminUser(request), now)
    return respond(h, { result: outcome.result, title: values.title, content: values.content }, outcome.status)
  } catch (error) {
    if (error instanceof ConflictError) {
      return respond(h, { category: 'conflict' }, HTTP_STATUS_CONFLICT)
    }
    console.error('Information message data store failure:', error.message)
    return respond(h, { category: 'dependency_unavailable' }, HTTP_STATUS_SERVICE_UNAVAILABLE)
  }
}

const registerAdminInformationMessageRoutes = (server, getDynamoClient) => {
  const options = { auth: false }

  server.route([
    { method: 'GET', path: PATH, options, handler: handleGet(getDynamoClient) },
    { method: 'PUT', path: PATH, options, handler: handlePut(getDynamoClient) }
  ])
}

export default registerAdminInformationMessageRoutes
