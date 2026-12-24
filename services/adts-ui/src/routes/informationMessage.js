import { getInformationMessage, saveInformationMessage } from '../backend/informationMessage.js'

const PATH = '/information-message'
const CONFIRMATION_KEY = 'informationMessageConfirmation'
const BAD_REQUEST = 400
const BAD_GATEWAY = 502
const SERVICE_UNAVAILABLE = 503
const TITLE_MAX_LENGTH = 150
const CONTENT_MAX_LENGTH = 1000
const MESSAGE_TYPES = ['Information', 'Error']
const MODES = ['add', 'edit']
const SAVE_FAILED = 'We could not save the message. Try again.'

const FIELD_MESSAGES = {
  title: { required: 'Enter a title', too_long: 'Title must be 150 characters or fewer' },
  content: {
    required: 'Enter the message content',
    too_long: (max = CONTENT_MAX_LENGTH) => `Content must be ${max} characters or fewer`
  },
  messageType: { required: 'Select whether this is an Information or Error message', invalid: 'Select whether this is an Information or Error message' }
}

const buildErrors = (backendErrors = []) => {
  const byField = {}
  const summary = []
  for (const { field, reason, max } of backendErrors) {
    const message = FIELD_MESSAGES[field]?.[reason]
    const text = typeof message === 'function' ? message(max) : message
    if (text && !byField[field]) {
      byField[field] = text
      summary.push({ text, href: `#${field}` })
    }
  }
  return { summary, byField }
}

const noErrors = () => ({ summary: [], byField: {} })

const render = (h, { mode, values, errors = noErrors(), confirmation, notice, status = 200 }) => {
  const heading = mode === 'add' ? 'Add information message' : 'Edit information message'
  const summary = notice ? [{ text: notice }] : errors.summary
  return h.view('information-message/index.njk', {
    pageTitle: `${summary.length ? 'Error: ' : ''}${heading}`,
    heading,
    mode,
    values,
    titleMaxLength: TITLE_MAX_LENGTH,
    contentMaxLength: CONTENT_MAX_LENGTH,
    errors: { ...errors, summary },
    confirmation
  }).code(status)
}

const loadFailure = (h) => h.view('information-message/error.njk', {
  pageTitle: 'Sorry, there is a problem with the service',
  heading: 'Sorry, there is a problem with the service',
  message: 'The information message could not be loaded. Try again later.'
}).code(SERVICE_UNAVAILABLE)

const defaultValues = () => ({ title: '', content: '', messageType: null, displayOnLoginPage: true })

const showForm = async (request, h) => {
  try {
    const result = await getInformationMessage()
    const confirmation = request.yar.flash(CONFIRMATION_KEY)[0]
    if (result.ok) {
      return render(h, { mode: 'edit', values: result.data, confirmation })
    }
    if (result.notFound) {
      return render(h, { mode: 'add', values: defaultValues(), confirmation })
    }
    return loadFailure(h)
  } catch (error) {
    console.error('Information message could not be loaded:', error.message)
    return loadFailure(h)
  }
}

const readValues = (payload = {}) => ({
  title: typeof payload.title === 'string' ? payload.title : '',
  content: typeof payload.content === 'string' ? payload.content : '',
  messageType: MESSAGE_TYPES.includes(payload.messageType) ? payload.messageType : null,
  displayOnLoginPage: payload.displayOnLoginPage === 'true'
})

const CONFIRMATIONS = {
  created: 'Information message created',
  updated: 'Information message saved',
  unchanged: 'No changes to save'
}

const handleResult = (request, h, result, mode, values) => {
  if (result.ok) {
    request.yar.flash(CONFIRMATION_KEY, CONFIRMATIONS[result.data.result] ?? CONFIRMATIONS.updated)
    return h.redirect(PATH)
  }
  if (result.category === 'conflict') {
    request.yar.flash(CONFIRMATION_KEY, 'The information message already exists, so it is now shown for editing.')
    return h.redirect(PATH)
  }
  if (result.category === 'validation_error') {
    return render(h, { mode, values, errors: buildErrors(result.errors), status: BAD_REQUEST })
  }
  return render(h, { mode, values, notice: SAVE_FAILED, status: result.status === SERVICE_UNAVAILABLE ? SERVICE_UNAVAILABLE : BAD_GATEWAY })
}

const saveForm = async (request, h) => {
  const payload = request.payload ?? {}
  const mode = MODES.includes(payload.mode) ? payload.mode : 'edit'
  const values = readValues(payload)
  try {
    return handleResult(request, h, await saveInformationMessage(values), mode, values)
  } catch (error) {
    console.error('Information message could not be saved:', error.message)
    return render(h, { mode, values, notice: SAVE_FAILED, status: BAD_GATEWAY })
  }
}

export default function registerInformationMessageRoutes (server) {
  server.route([
    { method: 'GET', path: PATH, handler: showForm },
    { method: 'POST', path: PATH, handler: saveForm }
  ])
}
