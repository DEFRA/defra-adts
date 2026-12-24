import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals'
import { jsonResponse, mockBackend, startServer } from '../lookups/helpers.js'

const GET = 'GET /admin/information-message'
const PUT = 'PUT /admin/information-message'
const stored = { title: 'Service unavailable', content: 'The service is currently unavailable', messageType: 'Information', displayOnLoginPage: true }
const form = { mode: 'edit', title: 'T', content: 'C', messageType: 'Error', displayOnLoginPage: 'true' }

const post = (server, payload, cookie) => server.inject({
  method: 'POST', url: '/information-message', payload, headers: cookie ? { cookie } : {}
})
const cookieOf = (response) => response.headers['set-cookie']?.map((line) => line.split(';')[0]).join('; ')
const radio = (html, value) => new RegExp(`<input[^>]*name="messageType"[^>]*value="${value}"[^>]*>`).exec(html)[0]

describe('Information message page', () => {
  let server

  beforeEach(async () => {
    server = await startServer()
  })

  afterEach(async () => {
    jest.restoreAllMocks()
    await server.stop()
  })

  test('shows the stored values in the production-style form', async () => {
    mockBackend({ [GET]: () => jsonResponse(stored) })
    const { statusCode, payload } = await server.inject('/information-message')

    expect(statusCode).toBe(200)
    expect(payload).toContain('Edit information message')
    expect(payload).toContain('value="Service unavailable"')
    expect(payload).toMatch(/name="title"[^>]*maxlength="150"/)
    expect(payload).toContain('The service is currently unavailable</textarea>')
    expect(payload).toContain('data-module="govuk-character-count"')
    expect(payload).toContain('data-maxlength="1000"')
    expect(payload).toContain('maxlength="1000"')
    expect(payload).toContain('You can enter up to 1000 characters')
    expect(payload).toContain('What type of message is this?')
    expect(payload).toContain('govuk-radios--inline')
    expect(radio(payload, 'Information')).toContain('checked')
    expect(radio(payload, 'Error')).not.toContain('checked')
    expect(payload).toMatch(/name="displayOnLoginPage"[^>]*checked/)
    expect(payload).toContain('Save changes')
    expect(payload).toMatch(/<a class="govuk-link" href="\/information-message">Cancel<\/a>/)
  })

  test('a legacy type leaves both radios unselected and an unticked box stays unticked', async () => {
    mockBackend({ [GET]: () => jsonResponse({ ...stored, messageType: null, displayOnLoginPage: false }) })
    const { payload } = await server.inject('/information-message')

    expect(radio(payload, 'Information')).not.toContain('checked')
    expect(radio(payload, 'Error')).not.toContain('checked')
    expect(payload).not.toMatch(/name="displayOnLoginPage"[^>]*checked/)
  })

  test('shows the add form when no message exists, with the box ticked', async () => {
    mockBackend({ [GET]: () => jsonResponse({ category: 'not_found' }, 404) })
    const { payload } = await server.inject('/information-message')

    expect(payload).toContain('Add information message')
    expect(payload).toContain('name="mode" value="add"')
    expect(payload).toMatch(/name="displayOnLoginPage"[^>]*checked/)
    expect(payload).toMatch(/name="title"[^>]*value=""/)
  })

  test.each([
    ['unavailable', () => jsonResponse({ category: 'dependency_unavailable' }, 503)],
    ['unreachable', () => { throw new Error('connect ECONNREFUSED') }]
  ])('shows a load failure and no form when the backend is %s', async (_name, handler) => {
    mockBackend({ [GET]: handler })
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const { statusCode, payload } = await server.inject('/information-message')

    expect(statusCode).toBe(503)
    expect(payload).toContain('could not be loaded')
    expect(payload).not.toContain('<form')
  })

  test('posts the values with the unticked box as false', async () => {
    const calls = mockBackend({ [PUT]: () => jsonResponse({ result: 'updated' }) })
    const { displayOnLoginPage, ...unticked } = form
    const response = await post(server, unticked)

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/information-message')
    expect(calls[0].body).toEqual({ title: 'T', content: 'C', messageType: 'Error', displayOnLoginPage: false })
    expect(calls[0].headers['x-admin-user']).toBe('unauthenticated')
    expect(displayOnLoginPage).toBe('true')
  })

  test.each([
    ['created', 'Information message created'],
    ['updated', 'Information message saved'],
    ['unchanged', 'No changes to save']
  ])('shows the %s confirmation after redirect', async (result, text) => {
    mockBackend({ [PUT]: () => jsonResponse({ result }), [GET]: () => jsonResponse(stored) })
    const saved = await post(server, form)
    const page = await server.inject({ url: '/information-message', headers: { cookie: cookieOf(saved) } })

    expect(page.payload).toContain(text)
  })

  test('shows the notice when the message already exists (409)', async () => {
    mockBackend({ [PUT]: () => jsonResponse({ category: 'conflict' }, 409), [GET]: () => jsonResponse(stored) })
    const saved = await post(server, { ...form, mode: 'add' })
    const page = await server.inject({ url: '/information-message', headers: { cookie: cookieOf(saved) } })

    expect(saved.headers.location).toBe('/information-message')
    expect(page.payload).toContain('already exists')
  })

  test('re-renders a 400 with the summary, field messages and the entered values', async () => {
    mockBackend({
      [PUT]: () => jsonResponse({
        category: 'validation_error',
        errors: [{ field: 'title', reason: 'required' }, { field: 'content', reason: 'too_long', max: 1000 }, { field: 'messageType', reason: 'required' }]
      }, 400)
    })
    const response = await post(server, { mode: 'edit', title: '', content: 'Kept text', displayOnLoginPage: 'true' })

    expect(response.statusCode).toBe(400)
    expect(response.payload).toContain('<title>Error: Edit information message')
    expect(response.payload).toContain('href="#title"')
    expect(response.payload).toContain('href="#content"')
    expect(response.payload).toContain('href="#messageType"')
    expect(response.payload).toContain('Enter a title')
    expect(response.payload).toContain('Content must be 1000 characters or fewer')
    expect(response.payload).toContain('Select whether this is an Information or Error message')
    expect(response.payload).toContain('Kept text</textarea>')
    expect(response.payload).toMatch(/name="displayOnLoginPage"[^>]*checked/)
  })

  test.each([
    ['unavailable', () => jsonResponse({ category: 'dependency_unavailable' }, 503), 503],
    ['unreachable', () => { throw new Error('boom') }, 502]
  ])('keeps the values and shows a retry message when the backend is %s', async (_name, handler, status) => {
    mockBackend({ [PUT]: handler })
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const response = await post(server, { ...form, mode: 'add', title: 'Mine' })

    expect(response.statusCode).toBe(status)
    expect(response.payload).toContain('We could not save the message. Try again.')
    expect(response.payload).toContain('value="Mine"')
    expect(response.payload).toContain('Add information message')
  })

  test('ignores an unknown message type and mode', async () => {
    const calls = mockBackend({ [PUT]: () => jsonResponse({ category: 'validation_error', errors: [{ field: 'messageType', reason: 'required' }] }, 400) })
    const response = await post(server, { ...form, mode: 'weird', messageType: 'Warning' })

    expect(calls[0].body.messageType).toBeNull()
    expect(response.payload).toContain('Edit information message')
  })

  test('renders stored markup escaped', async () => {
    mockBackend({ [GET]: () => jsonResponse({ ...stored, title: '<script>alert(1)</script>', content: '</textarea><script>alert(2)</script>' }) })
    const { payload } = await server.inject('/information-message')

    expect(payload).not.toContain('<script>alert')
    expect(payload).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  test('shows the page in the admin navigation of the shared layout', async () => {
    mockBackend({ [GET]: () => jsonResponse(stored) })
    const { payload } = await server.inject('/information-message')

    expect(payload).toContain('href="/information-message"')
    expect(payload).not.toContain('govuk-back-link')
  })
})
