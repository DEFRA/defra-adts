/**
 * @jest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import jestAxe from 'jest-axe'
import { jsonResponse, mockBackend, pageBody, speciesItems, startServer } from '../routes/lookups/helpers.js'

const { axe, toHaveNoViolations } = jestAxe
expect.extend(toHaveNoViolations)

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

const toDocument = (html) => {
  const doc = new window.DOMParser().parseFromString(html, 'text/html')
  return doc.documentElement.outerHTML
}

describe('Lookup pages accessibility', () => {
  let server

  beforeEach(async () => {
    server = await startServer()
  })

  afterEach(async () => {
    jest.restoreAllMocks()
    await server.stop()
  })

  const check = async (url) => {
    const response = await server.inject(url)
    expect(response.statusCode).toBe(200)
    document.documentElement.innerHTML = toDocument(response.payload)
    expect(await axe(document.querySelector('main'))).toHaveNoViolations()
  }

  it('menu has no axe violations', async () => {
    await check('/crud/')
  })

  it('edit page has no axe violations', async () => {
    mockBackend({ 'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems, { pageCount: 3, page: 2 })) })
    await check('/crud/6/edit?page=2')
  })

  it('create page has no axe violations', async () => {
    await check('/crud/6/create')
  })

  it('delete confirmation has no axe violations', async () => {
    mockBackend({ 'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems)) })
    await check('/crud/6/delete?code=CATTLE')
  })
})
