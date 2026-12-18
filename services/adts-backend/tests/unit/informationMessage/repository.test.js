import { describe, expect, test } from '@jest/globals'
import { ConflictError, createMessage, getMessage, updateMessage } from '../../../src/data/informationMessage/repository.js'
import { createFakeTable } from '../../helpers/fakeReferenceTable.js'

const key = 'REF#INFORMATION_MESSAGE|ID#1'
const stored = (overrides = {}) => ({
  PK: 'REF#INFORMATION_MESSAGE',
  SK: 'ID#1',
  type: 'Information',
  title: 'Old',
  description: 'Old text',
  isDisabled: false,
  index: 1,
  created_at: 'then',
  updated_at: 'then',
  ...overrides
})
const values = { title: 'New', content: 'New text', messageType: 'Error', displayOnLoginPage: false }

describe('getMessage', () => {
  test('returns undefined when nothing is stored', async () => {
    expect(await getMessage(createFakeTable().docClient)).toBeUndefined()
  })

  test('maps the stored record and inverts isDisabled', async () => {
    const table = createFakeTable([stored({ isDisabled: true })])
    expect(await getMessage(table.docClient)).toMatchObject({
      title: 'Old', content: 'Old text', messageType: 'Information', displayOnLoginPage: false, isDisabledStored: true
    })
  })

  test('legacy type gives no message type and a missing isDisabled shows as ticked', async () => {
    const table = createFakeTable([stored({ type: 'INFORMATION_MESSAGE', isDisabled: undefined })])
    expect(await getMessage(table.docClient)).toMatchObject({
      messageType: null, displayOnLoginPage: true, isDisabledStored: false
    })
  })

  test('a non-boolean isDisabled is treated as missing', async () => {
    const table = createFakeTable([stored({ isDisabled: 'false' })])
    expect(await getMessage(table.docClient)).toMatchObject({ displayOnLoginPage: true, isDisabledStored: false })
  })
})

describe('createMessage', () => {
  test('writes the full record with defaults', async () => {
    const table = createFakeTable()
    await createMessage(table.docClient, values, 'now')

    expect(table.rows.get(key)).toEqual({
      PK: 'REF#INFORMATION_MESSAGE',
      SK: 'ID#1',
      type: 'Error',
      title: 'New',
      description: 'New text',
      isDisabled: true,
      index: 1,
      created_at: 'now',
      updated_at: 'now'
    })
  })

  test('a second create is a conflict and does not overwrite', async () => {
    const table = createFakeTable([stored()])
    await expect(createMessage(table.docClient, values, 'now')).rejects.toBeInstanceOf(ConflictError)
    expect(table.rows.get(key).title).toBe('Old')
  })

  test('other failures are rethrown', async () => {
    const table = createFakeTable()
    table.state.failure = new Error('boom')
    await expect(createMessage(table.docClient, values, 'now')).rejects.toThrow('boom')
  })
})

describe('updateMessage', () => {
  test('changes only the five edited attributes', async () => {
    const table = createFakeTable([stored({ extra: 'kept' })])
    await updateMessage(table.docClient, values, 'now')

    expect(table.rows.get(key)).toEqual(stored({
      extra: 'kept', title: 'New', description: 'New text', type: 'Error', isDisabled: true, updated_at: 'now'
    }))
  })

  test('a missing record is a conflict', async () => {
    await expect(updateMessage(createFakeTable().docClient, values, 'now')).rejects.toBeInstanceOf(ConflictError)
  })
})
