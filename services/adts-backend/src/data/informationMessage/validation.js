import sanitise from './sanitise.js'

export const TITLE_MAX = 150
export const CONTENT_MAX = 1000
export const MESSAGE_TYPES = ['Information', 'Error']

const textError = (field, value, max) => {
  if (value === '') {
    return { field, reason: 'required' }
  }

  return value.length > max ? { field, reason: 'too_long', max } : undefined
}

const typeError = (messageType) => {
  if (messageType === undefined || messageType === null || messageType === '') {
    return { field: 'messageType', reason: 'required' }
  }

  return MESSAGE_TYPES.includes(messageType) ? undefined : { field: 'messageType', reason: 'invalid' }
}

// Sanitises the text first, then validates; returns the cleaned values and every failing field.
export const validateMessage = (input = {}) => {
  const title = sanitise(input.title)
  const content = sanitise(input.content)
  const { messageType, displayOnLoginPage } = input

  const errors = [
    textError('title', title, TITLE_MAX),
    textError('content', content, CONTENT_MAX),
    typeError(messageType),
    typeof displayOnLoginPage === 'boolean' ? undefined : { field: 'displayOnLoginPage', reason: 'invalid' }
  ].filter(Boolean)

  return { values: { title, content, messageType, displayOnLoginPage }, errors }
}
