import { describe, expect, test } from '@jest/globals'
import { CONTENT_MAX, TITLE_MAX, validateMessage } from '../../../src/data/informationMessage/validation.js'

const valid = { title: 'Title', content: 'Content', messageType: 'Error', displayOnLoginPage: false }

describe('validateMessage', () => {
  test('accepts valid input and returns cleaned values', () => {
    expect(validateMessage({ ...valid, title: ' <b>Title</b> ' })).toEqual({ values: valid, errors: [] })
  })

  test('rejects empty, whitespace-only and markup-only text as required', () => {
    const { errors } = validateMessage({ ...valid, title: '  ', content: '<script></script>' })
    expect(errors).toEqual([{ field: 'title', reason: 'required' }, { field: 'content', reason: 'required' }])
  })

  test('counts length after cleaning at the boundaries', () => {
    expect(validateMessage({ ...valid, title: 'a'.repeat(TITLE_MAX) }).errors).toEqual([])
    expect(validateMessage({ ...valid, title: 'a'.repeat(TITLE_MAX + 1) }).errors)
      .toEqual([{ field: 'title', reason: 'too_long', max: TITLE_MAX }])
    expect(validateMessage({ ...valid, content: 'a'.repeat(CONTENT_MAX) }).errors).toEqual([])
    expect(validateMessage({ ...valid, content: 'a'.repeat(CONTENT_MAX + 1) }).errors)
      .toEqual([{ field: 'content', reason: 'too_long', max: CONTENT_MAX }])
    expect(validateMessage({ ...valid, title: `${'a'.repeat(TITLE_MAX)}<b></b>` }).errors).toEqual([])
  })

  test.each([[undefined], [null], ['']])('requires a message type (%j)', (messageType) => {
    expect(validateMessage({ ...valid, messageType }).errors).toEqual([{ field: 'messageType', reason: 'required' }])
  })

  test('rejects an unknown message type and a non-boolean display flag', () => {
    expect(validateMessage({ ...valid, messageType: 'Warning', displayOnLoginPage: 'yes' }).errors).toEqual([
      { field: 'messageType', reason: 'invalid' },
      { field: 'displayOnLoginPage', reason: 'invalid' }
    ])
  })

  test('reports every failing field together and tolerates no input', () => {
    expect(validateMessage().errors.map(({ field }) => field)).toEqual(['title', 'content', 'messageType', 'displayOnLoginPage'])
  })
})
