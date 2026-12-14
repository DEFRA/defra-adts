const NEWLINE = 10
const LAST_CONTROL = 31
const DELETE = 127

const isControl = (character) => {
  const code = character.charCodeAt(0)
  return code !== NEWLINE && (code <= LAST_CONTROL || code === DELETE)
}

const removeControlCharacters = (value) => [...value].filter((character) => !isControl(character)).join('')

const HTML_TAG = /<[^<>]*>/g

const stripTags = (value) => {
  const stripped = value.replace(HTML_TAG, '')
  return stripped === value ? value : stripTags(stripped)
}

// Plain-text sanitiser: the message is stored as text, never markup. Remaining angle brackets are removed.
const sanitise = (value) => {
  if (typeof value !== 'string') {
    return ''
  }

  const normalised = removeControlCharacters(value.replace(/\r\n?/g, '\n'))
  return stripTags(normalised).replace(/[<>]/g, '').trim()
}

export default sanitise
