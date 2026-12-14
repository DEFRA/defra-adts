import { describe, expect, test } from '@jest/globals'
import sanitise from '../../../src/data/informationMessage/sanitise.js'

describe('sanitise', () => {
  test.each([
    ['<script>alert(1)</script>Hello', 'alert(1)Hello'],
    ['<img src=x onerror=alert(1)>Hi', 'Hi'],
    ['<<script>script>alert(1)', 'scriptalert(1)'],
    ['<b>Bold</b> text', 'Bold text'],
    ['temperature > 40', 'temperature  40'],
    ['Service is down. Try again, later!', 'Service is down. Try again, later!'],
    ['   padded   ', 'padded']
  ])('cleans %j', (input, expected) => {
    expect(sanitise(input)).toBe(expected)
  })

  test('keeps line breaks, normalising line endings', () => {
    expect(sanitise('one\r\ntwo\rthree\nfour')).toBe('one\ntwo\nthree\nfour')
  })

  test('removes control characters', () => {
    expect(sanitise('a\u0000b\u0007c\u007Fd')).toBe('abcd')
  })

  test('treats non-strings as empty', () => {
    expect(sanitise(undefined)).toBe('')
    expect(sanitise(42)).toBe('')
  })

  test('markup-only and whitespace-only values become empty', () => {
    expect(sanitise('<script></script>')).toBe('')
    expect(sanitise(' \n\t ')).toBe('')
  })
})
