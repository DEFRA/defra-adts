const NEWLINE = 10
const LAST_CONTROL = 31
const DELETE = 127

const isControl = (character) => {
  const code = character.codePointAt(0)
  return code !== NEWLINE && (code <= LAST_CONTROL || code === DELETE)
}

const removeControlCharacters = (value) => [...value].filter((character) => !isControl(character)).join('')

// Single linear pass: drops everything from "<" to the next ">" (or the end), and any stray ">".
// Output can never contain an angle bracket, so stripping cannot re-assemble a tag.
const stripTags = (value) => {
  let output = ''
  let insideTag = false
  for (const character of value) {
    if (character === '<') {
      insideTag = true
    }
    if (character === '>') {
      insideTag = false
    }
    if (!insideTag && !['<', '>'].includes(character)) {
      output += character
    }
  }
  return output
}

// Plain-text sanitiser: the message is stored as text, never markup.
const sanitise = (value) => {
  if (typeof value !== 'string') {
    return ''
  }

  const normalised = removeControlCharacters(value.replace(/\r\n?/g, '\n'))
  return stripTags(normalised).trim()
}

export default sanitise
