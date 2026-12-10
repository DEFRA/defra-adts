/**
 * @jest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import jestAxe from 'jest-axe'
import { jsonResponse, mockBackend, pageBody, speciesItems, startServer } from '../routes/lookups/helpers.js'

const { configureAxe, toHaveNoViolations } = jestAxe
expect.extend(toHaveNoViolations)

const axe = configureAxe({
  runOnly: {
    type: 'tag',
    values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
  }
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

const parsePage = (html) => new window.DOMParser().parseFromString(html, 'text/html')

const getPage = async (server, request, status = 200) => {
  const response = await server.inject(request)
  expect(response.statusCode).toBe(status)
  return parsePage(response.payload)
}

const visibleFocusableElements = (container) =>
  [...container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]'
  )].filter((element) =>
    element.tabIndex >= 0 &&
    !element.closest('[hidden]') &&
    !element.closest('[aria-hidden="true"]') &&
    !element.closest('footer')
  )

const expectKeyboardOrder = (page, expectedElements) => {
  const focusableElements = visibleFocusableElements(page.body)
  const positions = expectedElements.map((element) => focusableElements.indexOf(element))

  expect(focusableElements[0]).toBe(page.querySelector('a.govuk-skip-link'))
  expect(positions.every((position) => position >= 0)).toBe(true)
  expect(positions).toEqual([...positions].sort((a, b) => a - b))
  expect([...page.querySelectorAll('[tabindex]')].filter((element) => element.tabIndex > 0))
    .toHaveLength(0)

  return focusableElements
}

const expectPageScaffold = (page, heading) => {
  expect(page.documentElement.getAttribute('lang')).toBe('en')
  expect(page.querySelector('a.govuk-skip-link')?.getAttribute('href')).toBe('#main-content')
  expect(page.querySelector('#main-content')?.tagName).toBe('MAIN')
  expect(page.querySelectorAll('h1')).toHaveLength(1)
  expect(page.querySelector('main h1')?.textContent).toContain(heading)
}

const expectLabelForControl = (page, name, labelText) => {
  const control = page.querySelector(`[name="${name}"]`)
  expect(control).not.toBeNull()
  expect(page.querySelector(`label[for="${control.id}"]`)?.textContent).toContain(labelText)
}

const expectControlsHaveLabels = (page) => {
  const controls = [...page.querySelectorAll(
    'main form input:not([type="hidden"]), main form select'
  )]

  expect(controls.length).toBeGreaterThan(0)
  for (const control of controls) {
    const label = page.querySelector(`label[for="${control.id}"]`)
    expect(label?.textContent.trim()).not.toBe('')
  }
}

const expectErrorAssociation = (page, fieldId, message) => {
  const field = page.getElementById(fieldId)
  const fieldError = page.getElementById(`${fieldId}-error`)
  const summary = page.querySelector('.govuk-error-summary')
  const summaryLink = summary?.querySelector(`a[href="#${fieldId}"]`)

  expect(page.title).toMatch(/^Error:/)
  expect(summary?.querySelector('[role="alert"] h2')?.textContent).toContain('There is a problem')
  expect(summaryLink?.textContent).toContain(message)
  expect(field).not.toBeNull()
  expect(fieldError?.textContent).toContain(message)
  expect(field?.getAttribute('aria-describedby')).toContain(`${fieldId}-error`)
}

const expectAxeClean = async (page) => {
  expect(await axe(page.querySelector('main'))).toHaveNoViolations()
}

const editPayload = {
  page: '1',
  rowCount: '2',
  code_0: 'CATTLE',
  version_0: '0',
  position_0: '1',
  originalIndex_0: '0',
  description_0: 'Cattle',
  mostCommon_0: 'true',
  isMammal_0: 'true',
  isRuminant_0: 'true',
  index_0: '0',
  code_1: 'SHEEP',
  version_1: '2',
  position_1: '2',
  originalIndex_1: '1',
  description_1: 'Sheep',
  isMammal_1: 'true',
  isRuminant_1: 'true',
  index_1: '1'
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

  it('provides a structured lookup menu with descriptive edit links and keyboard order', async () => {
    const page = await getPage(server, '/crud/')
    const labels = [
      'Age Categories',
      'Clinical Signs',
      'Counties',
      'Organic Environment',
      'Sex Groups',
      'Species',
      'Species Animal Breeds',
      'Species Animal Purposes',
      'Species Housings'
    ]
    const links = [...page.querySelectorAll('main tbody a[href$="/edit"]')]

    expectPageScaffold(page, 'Lookups Management')
    expect(page.title).toBe('Lookups Management – Animal Disease Testing Service')
    expect(page.querySelector('main table caption')?.textContent.trim()).toBe('Lookup tables')
    expect([...page.querySelectorAll('main thead th')].every((header) => header.scope === 'col')).toBe(true)
    expect([...page.querySelectorAll('main tbody th[scope="row"]')].map((header) => header.textContent.trim()))
      .toEqual(labels)
    expect(links).toHaveLength(labels.length)
    expect(links.map((link) => link.textContent.replace(/\s+/g, ' ').trim()))
      .toEqual(labels.map((label) => `Edit ${label}`))

    expectKeyboardOrder(page, links)
    await expectAxeClean(page)
  })

  it('provides labelled, paginated edit controls without editable ID fields', async () => {
    mockBackend({
      'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems, { page: 2, pageCount: 3 }))
    })
    const page = await getPage(server, '/crud/6/edit?page=2')
    const table = page.querySelector('main table')

    expectPageScaffold(page, 'Edit Species Lookup Table')
    expect(table?.querySelector('caption')?.textContent.trim()).toBe('Species items')
    expect([...table.querySelectorAll('thead th')].map((header) => header.textContent.trim()))
      .toEqual(['Code', 'Description', 'Most common', 'Is avian', 'Is mammal', 'Is ruminant', 'Display order', 'Actions'])
    expect([...table.querySelectorAll('thead th')].every((header) => header.scope === 'col')).toBe(true)
    expect(table.querySelectorAll('tbody tr')).toHaveLength(2)
    expect([...table.querySelectorAll('thead th')].map((header) => header.textContent.trim()))
      .not.toContain('ID')
    expect(table.querySelector('input:not([type="hidden"])[name="code_0"]')).toBeNull()
    expect(table.querySelector('input[name^="id_"]')).toBeNull()
    expectControlsHaveLabels(page)
    expectLabelForControl(page, 'description_0', 'Description – Cattle')
    expectLabelForControl(page, 'mostCommon_0', 'Most common – Cattle')
    expectLabelForControl(page, 'index_0', 'Display order – Cattle')

    const pagination = page.querySelector('main nav[aria-label="Pagination"]')
    const previous = pagination?.querySelector('.govuk-pagination__prev a')
    const next = pagination?.querySelector('.govuk-pagination__next a')
    const back = page.querySelector('nav[aria-label="Back navigation"] a')
    const add = page.querySelector('main a[href="/crud/6/create"]')
    const description = page.getElementById('description_0')
    const deleteLink = page.querySelector('main a[href="/crud/6/delete?code=CATTLE"]')
    const save = page.querySelector('main button[type="submit"]')
    const cancel = page.querySelector('main form a[href="/crud/"]')
    const focusable = expectKeyboardOrder(page, [back, add, description, deleteLink, previous, next, save, cancel])

    expect(pagination).not.toBeNull()
    expect(deleteLink?.textContent.replace(/\s+/g, ' ').trim()).toBe('Delete Cattle')
    expect(previous?.getAttribute('href')).toBe('/crud/6/edit')
    expect(next?.getAttribute('href')).toBe('/crud/6/edit?page=3')
    expect(focusable).not.toContain(page.querySelector('[data-unsaved-stay]'))
    await expectAxeClean(page)
  })

  it('links edit validation errors to the matching field and announces them', async () => {
    mockBackend({
      'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems)),
      'PUT /admin/lookups/species/items': () => jsonResponse({
        category: 'validation_error',
        errors: [{ row: 1, field: 'description', message: 'Description is required' }]
      }, 400)
    })
    const page = await getPage(server, {
      method: 'POST',
      url: '/crud/6/edit',
      payload: { ...editPayload, description_0: '' }
    }, 400)

    expectErrorAssociation(page, 'description_0', 'Description is required')
    expect(page.querySelector('.govuk-error-summary a')?.getAttribute('href')).toBe('#description_0')
    await expectAxeClean(page)
  })

  it('provides labelled create controls for each row and a logical keyboard order', async () => {
    mockBackend({
      'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems, { pageSize: 'all' }))
    })
    const page = await getPage(server, '/crud/7/create')
    const table = page.querySelector('main table')

    expectPageScaffold(page, 'Create Species Animal Breeds Lookup Table Values')
    expect(table?.querySelector('caption')?.textContent.trim()).toBe('New Species Animal Breeds items')
    expect([...table.querySelectorAll('thead th')].map((header) => header.textContent.trim()))
      .toEqual(['Species', 'Code', 'Description', 'Display order'])
    expect(table.querySelectorAll('tbody tr')).toHaveLength(10)
    expectControlsHaveLabels(page)
    expectLabelForControl(page, 'code_0', 'Code – row 1')
    expectLabelForControl(page, 'speciesCode_0', 'Species – row 1')
    expectLabelForControl(page, 'description_0', 'Description – row 1')
    expectLabelForControl(page, 'index_0', 'Display order – row 1')

    const back = page.querySelector('nav[aria-label="Back navigation"] a')
    const code = page.getElementById('code_0')
    const species = page.getElementById('speciesCode_0')
    const description = page.getElementById('description_0')
    const index = page.getElementById('index_0')
    const nextRow = page.getElementById('code_1')
    const save = page.querySelector('main button[type="submit"]')
    const cancel = page.querySelector('main a[href="/crud/7/edit"]')

    expectKeyboardOrder(page, [back, species, code, description, index, nextRow, save, cancel])
    await expectAxeClean(page)
  })

  it('associates create validation errors with the relevant field and preserves its value', async () => {
    mockBackend({
      'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems, { pageSize: 'all' })),
      'POST /admin/lookups/species_animal_breeds/items': () => jsonResponse({
        category: 'validation_error',
        errors: [{ row: 1, field: 'description', message: 'Description is required' }]
      }, 400)
    })
    const page = await getPage(server, {
      method: 'POST',
      url: '/crud/7/create',
      payload: { code_0: 'ANGUS', speciesCode_0: 'CATTLE', description_0: '', index_0: '' }
    }, 400)

    expectErrorAssociation(page, 'description_0', 'Description is required')
    expect(page.getElementById('code_0')?.getAttribute('value')).toBe('ANGUS')
    await expectAxeClean(page)
  })

  it('provides an accessible delete confirmation with record details and keyboard order', async () => {
    mockBackend({
      'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
    })
    const page = await getPage(server, '/crud/6/delete?code=CATTLE')
    const details = page.querySelector('main table')
    const back = page.querySelector('nav[aria-label="Back navigation"] a')
    const confirm = page.querySelector('main button[type="submit"]')
    const cancel = page.querySelector('main form a[href="/crud/6/edit"]')

    expectPageScaffold(page, 'Delete lookup table item')
    expect(details?.querySelector('caption')?.textContent.trim()).toBe('Record to delete')
    expect(details?.querySelector('th[scope="row"]')?.textContent.trim()).toBe('id')
    expect(details?.textContent).toContain('CATTLE')
    expect(confirm?.textContent.trim()).toBe('Confirm delete')
    expect(cancel?.textContent.trim()).toBe('Cancel')
    expectKeyboardOrder(page, [back, confirm, cancel])
    await expectAxeClean(page)
  })

  it('explains dependent records and removes the delete action from the keyboard order', async () => {
    mockBackend({
      'DELETE /admin/lookups/species/items': () => jsonResponse({
        category: 'has_dependants',
        dependants: { species_animal_breeds: 2, species_animal_purposes: 1 }
      }, 409),
      'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
    })
    const page = await getPage(server, {
      method: 'POST',
      url: '/crud/6/delete',
      payload: { code: 'CATTLE', version: '0' }
    }, 409)

    expectPageScaffold(page, 'Delete lookup table item')
    expect(page.title).toMatch(/^Error:/)
    expect(page.querySelector('main')?.textContent).toContain('Remove these first:')
    expect(page.querySelector('main')?.textContent).toContain('2 species animal breed(s)')
    expect(page.querySelector('main button[type="submit"]')).toBeNull()
    expect(page.querySelector('main a[href="/crud/6/edit"]')).not.toBeNull()
    expect(visibleFocusableElements(page.body).some((element) => element.textContent.includes('Confirm delete')))
      .toBe(false)
    await expectAxeClean(page)
  })

  it('exposes an edit confirmation as an announced notification', async () => {
    mockBackend({
      'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
    })
    const response = await server.inject({
      method: 'POST',
      url: '/crud/6/edit',
      payload: editPayload
    })
    const cookie = response.headers['set-cookie'].map((value) => value.split(';')[0]).join('; ')
    const page = await getPage(server, {
      url: '/crud/6/edit',
      headers: { cookie }
    })
    const notification = page.querySelector('main .govuk-notification-banner')

    expect(response.statusCode).toBe(302)
    expect(notification?.textContent).toContain('No changes to save')
    expect(notification?.getAttribute('role')).toBe('alert')
    await expectAxeClean(page)
  })

  it('shows an accessible service error page when lookup data is unavailable', async () => {
    mockBackend({
      'GET /admin/lookups/species': () => jsonResponse({}, 503)
    })
    const page = await getPage(server, '/crud/6/edit', 503)
    const back = page.querySelector('main a[href="/crud/"]')

    expectPageScaffold(page, 'Sorry, there is a problem with the service')
    expect(page.querySelector('main')?.textContent).toContain('No changes were made')
    expectKeyboardOrder(page, [back])
    await expectAxeClean(page)
  })
})
