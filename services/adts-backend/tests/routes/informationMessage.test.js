import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import { constants } from 'node:http2'
import createServer from '../../src/app.js'

const item = (overrides = {}) => ({
  PK: 'REF#INFORMATION_MESSAGE',
  SK: 'ID#1',
  type: 'Error',
  title: 'Planned outage',
  description: 'Back at 6pm',
  isDisabled: false,
  ...overrides
})

describe('GET /information-message', () => {
  let server
  const docClient = { send: jest.fn() }

  beforeAll(async () => {
    process.env.PORT = '3200'
    server = await createServer({ docClient })
  })

  afterAll(() => server.stop())

  afterEach(() => jest.resetAllMocks())

  const get = () => server.inject({ method: 'GET', url: '/information-message' })

  test('returns an enabled message with only the display fields', async () => {
    docClient.send.mockResolvedValue({ Item: item() })

    const response = await get()

    expect(response.statusCode).toBe(constants.HTTP_STATUS_OK)
    expect(response.result).toEqual({ title: 'Planned outage', content: 'Back at 6pm', messageType: 'Error' })
  })

  test.each([
    ['no record exists', {}],
    ['the message is switched off', { Item: item({ isDisabled: true }) }],
    ['the stored type is not recognised', { Item: item({ type: 'INFORMATION_MESSAGE' }) }]
  ])('returns no content when %s', async (_name, result) => {
    docClient.send.mockResolvedValue(result)

    expect((await get()).statusCode).toBe(constants.HTTP_STATUS_NO_CONTENT)
  })

  test('returns 502 when the data store fails', async () => {
    docClient.send.mockRejectedValue(new Error('boom'))
    jest.spyOn(console, 'error').mockImplementation(() => {})

    expect((await get()).statusCode).toBe(constants.HTTP_STATUS_BAD_GATEWAY)
  })
})
