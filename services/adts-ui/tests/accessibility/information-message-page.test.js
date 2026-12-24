/**
 * @jest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import jestAxe from 'jest-axe'
import { jsonResponse, mockBackend, startServer } from '../routes/lookups/helpers.js'

const { configureAxe, toHaveNoViolations } = jestAxe
expect.extend(toHaveNoViolations)

// The whole document is scanned with the region rule on, so content outside a landmark is reported.
const axe = configureAxe({
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  rules: { region: { enabled: true } }
})

// jsdom lacks these Node globals, which hapi's inject and the fetch spy need
globalThis.setImmediate ??= (fn, ...args) => setTimeout(fn, 0, ...args)
globalThis.clearImmediate ??= (id) => clearTimeout(id)
globalThis.fetch ??= () => Promise.reject(new Error('fetch not mocked'))
globalThis.Response ??= class {
  constructor (body, init = {}) {
    this.body = body
    this.status = init.status ?? 200
    this.ok = this.status >= 200 && this.status < 300
  }

  async json () {
    return JSON.parse(this.body)
  }
}

const GET = 'GET /admin/information-message'
const PUT = 'PUT /admin/information-message'
const stored = { title: 'Service unavailable', content: 'Unavailable', messageType: 'Information', displayOnLoginPage: true }

const parse = (html) => new window.DOMParser().parseFromString(html, 'text/html')

const expectNoViolations = async (page) => {
  expect(await axe(page.documentElement)).toHaveNoViolations()
}

describe('Information message page accessibility', () => {
  let server

  beforeEach(async () => {
    server = await startServer()
  })

  afterEach(async () => {
    jest.restoreAllMocks()
    await server.stop()
  })

  it('has no violations and all content in landmarks when editing', async () => {
    mockBackend({ [GET]: () => jsonResponse(stored) })
    const response = await server.inject('/information-message')
    const page = parse(response.payload)

    await expectNoViolations(page)
    expect(page.querySelectorAll('h1')).toHaveLength(1)
    expect(page.querySelector('main h1')?.textContent).toBe('Edit information message')
    expect(page.querySelector('label[for="title"]')).not.toBeNull()
    expect(page.querySelector('label[for="content"]')).not.toBeNull()
    expect(page.querySelector('fieldset legend')?.textContent).toContain('What type of message is this?')
    expect(page.querySelector('main a[href="/information-message"]')?.textContent).toBe('Cancel')
  })

  it('has no violations on the add form', async () => {
    mockBackend({ [GET]: () => jsonResponse({ category: 'not_found' }, 404) })
    const page = parse((await server.inject('/information-message')).payload)

    await expectNoViolations(page)
    expect(page.querySelector('main h1')?.textContent).toBe('Add information message')
  })

  it('has no violations with the confirmation banner', async () => {
    mockBackend({ [PUT]: () => jsonResponse({ result: 'updated' }), [GET]: () => jsonResponse(stored) })
    const saved = await server.inject({ method: 'POST', url: '/information-message', payload: { mode: 'edit', title: 'a', content: 'b', messageType: 'Error' } })
    const cookie = saved.headers['set-cookie'].map((line) => line.split(';')[0]).join('; ')
    const page = parse((await server.inject({ url: '/information-message', headers: { cookie } })).payload)

    await expectNoViolations(page)
    expect(page.querySelector('main .govuk-notification-banner')?.textContent).toContain('Information message saved')
  })

  it('has no violations in the error state and links the summary to the fields', async () => {
    mockBackend({
      [PUT]: () => jsonResponse({ category: 'validation_error', errors: [{ field: 'title', reason: 'required' }, { field: 'messageType', reason: 'required' }] }, 400)
    })
    const response = await server.inject({ method: 'POST', url: '/information-message', payload: { mode: 'edit', title: '', content: 'x' } })
    const page = parse(response.payload)

    await expectNoViolations(page)
    expect(page.title).toMatch(/^Error:/)
    expect(page.querySelector('.govuk-error-summary a[href="#title"]')).not.toBeNull()
    expect(page.getElementById('title').getAttribute('aria-describedby')).toContain('title-error')
    expect(page.getElementById('messageType')).not.toBeNull()
  })

  it('has no violations in the load-failure state', async () => {
    mockBackend({ [GET]: () => jsonResponse({ category: 'dependency_unavailable' }, 503) })
    const response = await server.inject('/information-message')
    const page = parse(response.payload)

    expect(response.statusCode).toBe(503)
    await expectNoViolations(page)
  })
})
