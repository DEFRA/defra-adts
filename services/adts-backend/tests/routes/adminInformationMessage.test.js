import { afterEach, beforeEach, describe, expect, test } from '@jest/globals'
import { startAdminServer } from '../helpers/adminServer.js'

const key = 'REF#INFORMATION_MESSAGE|ID#1'
const record = (overrides = {}) => ({
  PK: 'REF#INFORMATION_MESSAGE',
  SK: 'ID#1',
  type: 'Information',
  title: 'Service unavailable',
  description: 'The service is currently unavailable',
  isDisabled: false,
  index: 1,
  created_at: 'then',
  updated_at: 'then',
  ...overrides
})
const body = (overrides = {}) => ({
  title: 'Service unavailable',
  content: 'The service is currently unavailable',
  messageType: 'Information',
  displayOnLoginPage: true,
  ...overrides
})
const auditLines = (admin) => admin.info.mock.calls
  .map(([line]) => JSON.parse(line))
  .filter(({ event }) => event === 'admin.informationMessage.audit')

describe('admin information message routes', () => {
  let admin

  afterEach(() => admin.stop())

  const start = async (items) => {
    admin = await startAdminServer(items)
  }
  const get = () => admin.server.inject({ method: 'GET', url: '/admin/information-message' })
  const put = (payload, headers) => admin.server.inject({ method: 'PUT', url: '/admin/information-message', payload, headers })

  describe('with a stored message', () => {
    beforeEach(() => start([record()]))

    test('GET returns the form values', async () => {
      const response = await get()
      expect(response.statusCode).toBe(200)
      expect(response.result).toEqual(body())
    })

    test('GET maps a legacy type to no type', async () => {
      await admin.stop()
      await start([record({ type: 'INFORMATION_MESSAGE', isDisabled: true })])
      expect((await get()).result).toEqual(body({ messageType: null, displayOnLoginPage: false }))
    })

    test('PUT updates only the edited attributes and audits field names', async () => {
      const response = await put(body({ title: 'New', messageType: 'Error', displayOnLoginPage: false }), { 'x-admin-user': 'jo' })

      expect(response.statusCode).toBe(200)
      expect(response.result).toEqual({ result: 'updated', title: 'New', content: 'The service is currently unavailable' })
      expect(admin.table.rows.get(key)).toMatchObject({
        title: 'New', type: 'Error', isDisabled: true, index: 1, created_at: 'then'
      })
      expect(admin.table.rows.get(key).updated_at).not.toBe('then')
      expect(auditLines(admin)).toEqual([
        expect.objectContaining({ action: 'update', fields: ['title', 'type', 'isDisabled'], user: 'jo' })
      ])
      expect(JSON.stringify(auditLines(admin))).not.toContain('New')
    })

    test('PUT with identical values writes nothing', async () => {
      const response = await put(body())

      expect(response.result).toEqual({ result: 'unchanged' })
      expect(admin.table.sent.map((command) => command.constructor.name)).toEqual(['GetCommand'])
      expect(auditLines(admin)).toEqual([])
    })

    test('PUT repairs a missing isDisabled and a legacy type even when the form values match', async () => {
      await admin.stop()
      await start([record({ isDisabled: undefined })])

      expect((await put(body())).result.result).toBe('updated')
      expect(admin.table.rows.get(key).isDisabled).toBe(false)
    })

    test('PUT reports every failing field and writes nothing', async () => {
      const response = await put({ title: ' ', content: '', messageType: 'Nope', displayOnLoginPage: true })

      expect(response.statusCode).toBe(400)
      expect(response.result.errors.map(({ field }) => field)).toEqual(['title', 'content', 'messageType'])
      expect(admin.table.sent).toEqual([])
    })

    test('PUT stores sanitised text with line breaks kept and returns the cleaned values', async () => {
      const response = await put(body({
        title: '<b>Hi</b><script>alert(1)</script>',
        content: 'Line one\r\n<img src=x onerror=alert(1)>Line two'
      }))

      expect(response.result).toEqual({ result: 'updated', title: 'Hi' + 'alert(1)', content: 'Line one\nLine two' })
      expect(admin.table.rows.get(key)).toMatchObject({ title: 'Hialert(1)', description: 'Line one\nLine two' })
    })

    test('PUT rejects a title that is only markup', async () => {
      const response = await put(body({ title: '<script></script>' }))
      expect(response.result.errors).toEqual([{ field: 'title', reason: 'required' }])
    })

    test('data store failures return 503', async () => {
      admin.table.state.failure = new Error('down')
      expect((await get()).statusCode).toBe(503)
      expect((await put(body())).statusCode).toBe(503)
    })
  })

  describe('with no stored message', () => {
    beforeEach(() => start([]))

    test('GET returns 404', async () => {
      const response = await get()
      expect(response.statusCode).toBe(404)
      expect(response.result).toEqual({ category: 'not_found' })
    })

    test('PUT creates the record with defaults', async () => {
      const response = await put(body({ messageType: 'Error', displayOnLoginPage: false }))

      expect(response.statusCode).toBe(201)
      expect(response.result.result).toBe('created')
      expect(admin.table.rows.get(key)).toMatchObject({
        type: 'Error', title: 'Service unavailable', isDisabled: true, index: 1
      })
      expect(admin.table.rows.get(key).created_at).toBe(admin.table.rows.get(key).updated_at)
      expect(auditLines(admin)[0]).toMatchObject({ action: 'create' })
    })

    test('PUT with missing fields is rejected and nothing is written', async () => {
      const response = await put({})
      expect(response.statusCode).toBe(400)
      expect(admin.table.rows.size).toBe(0)
    })

    test('a lost create race returns 409', async () => {
      const original = admin.table.docClient.send
      admin.table.docClient.send = async (command) => {
        const result = await original(command)
        if (command.constructor.name === 'GetCommand') {
          admin.table.rows.set(key, record())
        }
        return result
      }

      const response = await put(body())
      expect(response.statusCode).toBe(409)
      expect(response.result).toEqual({ category: 'conflict' })
    })
  })
})
