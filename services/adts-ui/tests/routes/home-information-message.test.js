import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from '@jest/globals'
import { constants } from 'node:http2'
import createServer from '../../src/app.js'

describe('home page information message', () => {
  let server

  beforeAll(async () => {
    process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    server = await createServer()
  })

  afterAll(() => server.stop())

  afterEach(() => jest.restoreAllMocks())

  const home = async (backend) => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(backend)
    return (await server.inject({ method: 'GET', url: '/' })).payload
  }
  const message = (body, status = constants.HTTP_STATUS_OK) => async () => Response.json(body, { status })

  test.each([
    ['Error', 'app-message--error'],
    ['Information', 'app-message--information']
  ])('shows a %s message below "Signed in as" and above the page heading', async (messageType, cssClass) => {
    const html = await home(message({ title: 'Outage', content: 'Back at 6pm', messageType }))

    expect(html).toContain(cssClass)
    expect(html).toContain('Outage')
    expect(html).toContain('Back at 6pm')
    expect(html.indexOf('Outage')).toBeLessThan(html.indexOf('New submission'))
    expect(fetch).toHaveBeenCalledWith('http://localhost:3200/information-message')
  })

  test('escapes message text', async () => {
    const html = await home(message({ title: '<b>x</b>', content: 'a & b', messageType: 'Information' }))

    expect(html).not.toContain('<b>x</b>')
    expect(html).toContain('a &amp; b')
  })

  test('preserves line breaks in the displayed message', async () => {
    const html = await home(message({ title: 'Outage', content: 'Line one\nLine two', messageType: 'Information' }))

    expect(html).toContain('<p class="govuk-body app-message__content">Line one\nLine two</p>')
  })

  test.each([
    ['no message is enabled', async () => new Response(null, { status: constants.HTTP_STATUS_NO_CONTENT })],
    ['the backend returns an error', message({ error: 'x' }, constants.HTTP_STATUS_BAD_GATEWAY)],
    ['the message is malformed', message({ title: 'Only a title' })],
    ['the backend is unreachable', async () => { throw new Error('ECONNREFUSED') }]
  ])('shows no message and still renders the page when %s', async (_name, backend) => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const html = await home(backend)

    expect(html).not.toContain('app-message')
    expect(html).toContain('New submission')
  })
})
