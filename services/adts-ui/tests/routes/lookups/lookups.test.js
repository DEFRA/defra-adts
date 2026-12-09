import { afterAll, afterEach, beforeAll, describe, expect, test, jest } from '@jest/globals'
import { startServer, mockBackend, jsonResponse, pageBody, speciesItems, breedItems } from './helpers.js'

describe('Lookup pages', () => {
  let server

  beforeAll(async () => {
    server = await startServer()
  })

  afterAll(async () => {
    await server.stop()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('menu', () => {
    test('lists the nine lookup tables in order with accessible edit links', async () => {
      const response = await server.inject('/crud/')

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('Lookups Management')
      expect(response.payload).toContain('Lookup Table Code')
      const labels = ['Age Categories', 'Clinical Signs', 'Counties', 'Organic Environment', 'Sex Groups', 'Species', 'Species Animal Breeds', 'Species Animal Purposes', 'Species Housings']
      const positions = labels.map((label) => response.payload.indexOf(`>${label}</th>`))
      expect(positions.every((position) => position > 0)).toBe(true)
      expect([...positions].sort((a, b) => a - b)).toEqual(positions)
      expect(response.payload).toContain('href="/crud/6/edit">Edit<span class="govuk-visually-hidden"> Species</span>')
      expect(response.payload).toContain('species_housings')
    })

    test('redirects /crud to /crud/', async () => {
      const response = await server.inject('/crud')
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe('/crud/')
    })
  })

  describe('edit page', () => {
    test('shows species with check boxes, no test filter, and the add button', async () => {
      const calls = mockBackend({
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })

      const response = await server.inject('/crud/6/edit')

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('Edit Species Lookup Table')
      expect(response.payload).toContain('Add new items')
      expect(response.payload).toContain('href="/crud/6/create"')
      expect(response.payload).toMatch(/type="checkbox"[^>]*name="mostCommon_0"[^>]*checked|name="mostCommon_0"[^>]*checked/)
      expect(response.payload).not.toContain('test_filter')
      // A visually hidden label also hides the checkbox box drawn by its ::before (invisible in Safari)
      expect(response.payload).not.toMatch(/<label class="govuk-label govuk-checkboxes__label govuk-visually-hidden/)
      expect(response.payload).toContain('<span class="govuk-visually-hidden">Most common – Cattle</span>')
      expect(response.payload).toContain('name="version_1" value="2"')
      expect(response.payload).toContain('Delete<span class="govuk-visually-hidden"> Cattle</span>')
      expect(calls[0].headers['x-admin-user']).toBe('unauthenticated')
    })

    test('shows pagination and omits the positional Id column', async () => {
      mockBackend({
        'GET /admin/lookups/species': ({ url }) => {
          expect(url.searchParams.get('page')).toBe('2')
          expect(url.searchParams.has('search')).toBe(false)
          return jsonResponse(pageBody([{ ...speciesItems[0], position: 51 }], { page: 2, pageCount: 5 }))
        }
      })

      const response = await server.inject('/crud/6/edit?page=2')

      expect(response.payload).toContain('3 of 5')
      expect(response.payload).toContain('1 of 5')
      expect(response.payload).toContain('/crud/6/edit?page=3')
      expect(response.payload).not.toContain('data-label="Id"')
      expect(response.payload).not.toMatch(/<th[^>]*>Id<\/th>/)
    })

    test('shows a species selection read-only for breeds', async () => {
      mockBackend({
        'GET /admin/lookups/species_animal_breeds': () => jsonResponse(pageBody(breedItems)),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems, { pageSize: 'all' }))
      })

      const response = await server.inject('/crud/7/edit')

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('name="originalSpeciesCode_0" value="CATTLE"')
      expect(response.payload).toContain('species=CATTLE')
    })

    test('shows an empty message when the table has no items', async () => {
      mockBackend({ 'GET /admin/lookups/counties': () => jsonResponse(pageBody([])) })
      const response = await server.inject('/crud/3/edit')
      expect(response.payload).toContain('No items found.')
    })

    test('returns 404 for an unknown lookup type', async () => {
      const response = await server.inject('/crud/10/edit')
      expect(response.statusCode).toBe(404)
    })

    test.each([[503, 503], [500, 502]])('shows an error page when the backend returns %i', async (backendStatus, expected) => {
      mockBackend({ 'GET /admin/lookups/species': () => jsonResponse({}, backendStatus) })
      const response = await server.inject('/crud/6/edit')
      expect(response.statusCode).toBe(expected)
      expect(response.payload).toContain('No changes were made')
    })

    test('shows an error page when the backend cannot be reached', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {})
      jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('down'))
      const response = await server.inject('/crud/6/edit')
      expect(response.statusCode).toBe(502)
    })
  })

  describe('saving edits', () => {
    const payload = {
      page: '1',
      rowCount: '2',
      code_0: 'CATTLE',
      version_0: '0',
      position_0: '1',
      description_0: 'Cattle',
      mostCommon_0: 'true',
      index_0: '0',
      code_1: 'SHEEP',
      version_1: '2',
      position_1: '2',
      description_1: 'Sheep',
      index_1: '1'
    }

    test('sends rows with unticked check boxes as false and redirects with confirmation', async () => {
      const calls = mockBackend({
        'PUT /admin/lookups/species/items': () => jsonResponse({ updated: 1 }),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })

      const response = await server.inject({ method: 'POST', url: '/crud/6/edit', payload })

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe('/crud/6/edit')
      const sent = calls.find((call) => call.key.startsWith('PUT')).body.items
      expect(sent[0]).toEqual({ code: 'CATTLE', version: 0, values: { description: 'Cattle', mostCommon: true, isAvian: false, isMammal: false, isRuminant: false, index: 0 } })
      expect(sent[1].values.mostCommon).toBe(false)

      const cookie = response.headers['set-cookie'].map((value) => value.split(';')[0]).join('; ')
      const next = await server.inject({ url: '/crud/6/edit', headers: { cookie } })
      expect(next.payload).toContain('Changes saved (1 item updated)')
    })

    test('keeps the page after saving', async () => {
      mockBackend({
        'PUT /admin/lookups/species/items': () => jsonResponse({ updated: 2 }),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })
      const response = await server.inject({ method: 'POST', url: '/crud/6/edit', payload: { ...payload, page: '3' } })
      expect(response.headers.location).toBe('/crud/6/edit?page=3')
    })

    test('re-renders with field errors and the submitted values on validation failure', async () => {
      mockBackend({
        'PUT /admin/lookups/species/items': () => jsonResponse({
          category: 'validation_error',
          errors: [{ row: 1, field: 'description', message: 'Description is required' }]
        }, 400),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })

      const response = await server.inject({ method: 'POST', url: '/crud/6/edit', payload: { ...payload, description_0: '' } })

      expect(response.statusCode).toBe(400)
      expect(response.payload).toContain('There is a problem')
      expect(response.payload).toContain('Item 1: Description is required')
      expect(response.payload).toContain('href="#description-0"')
    })

    test('reports a conflict when another administrator changed an item', async () => {
      mockBackend({
        'PUT /admin/lookups/species/items': () => jsonResponse({ category: 'conflict', errors: [{ code: 'SHEEP' }] }, 409),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })

      const response = await server.inject({ method: 'POST', url: '/crud/6/edit', payload })

      expect(response.statusCode).toBe(409)
      expect(response.payload).toContain('Item SHEEP has been changed or deleted by someone else')
    })

    test('shows an error page when the backend is unavailable and nothing is saved', async () => {
      mockBackend({
        'PUT /admin/lookups/species/items': () => jsonResponse({ category: 'dependency_unavailable' }, 503),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })
      const response = await server.inject({ method: 'POST', url: '/crud/6/edit', payload })
      expect(response.statusCode).toBe(503)
    })

    describe('rows that were not changed', () => {
      const unchangedPayload = {
        page: '1',
        rowCount: '2',
        code_0: 'CATTLE',
        version_0: '0',
        description_0: 'Cattle',
        mostCommon_0: 'true',
        isMammal_0: 'true',
        isRuminant_0: 'true',
        index_0: '0',
        code_1: 'SHEEP',
        version_1: '2',
        description_1: 'Sheep',
        isMammal_1: 'true',
        isRuminant_1: 'true',
        index_1: '1'
      }

      test('saving with no changes sends nothing and says so', async () => {
        const calls = mockBackend({ 'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems)) })

        const response = await server.inject({ method: 'POST', url: '/crud/6/edit', payload: unchangedPayload })

        expect(response.statusCode).toBe(302)
        expect(calls.some((call) => call.key.startsWith('PUT'))).toBe(false)
        const cookie = response.headers['set-cookie'].map((value) => value.split(';')[0]).join('; ')
        const next = await server.inject({ url: '/crud/6/edit', headers: { cookie } })
        expect(next.payload).toContain('No changes to save')
      })

      test('sends only the rows that changed', async () => {
        const calls = mockBackend({
          'PUT /admin/lookups/species/items': () => jsonResponse({ updated: 1 }),
          'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
        })

        await server.inject({ method: 'POST', url: '/crud/6/edit', payload: { ...unchangedPayload, description_1: 'Sheep (edited)' } })

        const sent = calls.find((call) => call.key.startsWith('PUT')).body.items
        expect(sent).toHaveLength(1)
        expect(sent[0].code).toBe('SHEEP')
      })
    })
  })

  describe('create page', () => {
    test('shows ten blank rows, save and cancel', async () => {
      const response = await server.inject('/crud/6/create')

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('Create Species Lookup Table Values')
      expect(response.payload.match(/data-label="Code"/g)).toHaveLength(10)
      expect(response.payload).toContain('Save changes')
      expect(response.payload).toContain('href="/crud/6/edit"')
    })

    test('offers a species selection for breeds', async () => {
      mockBackend({ 'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems, { pageSize: 'all' })) })
      const response = await server.inject('/crud/7/create')
      expect(response.payload).toContain('<option value="CATTLE">Cattle</option>')
    })

    test('sends completed rows with the species outside the values and redirects with confirmation', async () => {
      const calls = mockBackend({ 'POST /admin/lookups/species_animal_breeds/items': () => jsonResponse({ created: 1 }, 201) })

      const response = await server.inject({
        method: 'POST',
        url: '/crud/7/create',
        payload: { speciesCode_0: 'CATTLE', code_0: 'HEREFORD', description_0: 'Hereford', index_0: '' }
      })

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe('/crud/7/edit')
      expect(calls[0].body.items).toHaveLength(10)
      expect(calls[0].body.items[0]).toEqual({ code: 'HEREFORD', speciesCode: 'CATTLE', values: { description: 'Hereford' } })
    })

    test('re-renders with row and field errors and keeps entered values', async () => {
      mockBackend({
        'POST /admin/lookups/species/items': () => jsonResponse({
          category: 'validation_error',
          errors: [{ row: 2, field: 'code', message: 'Code is required' }]
        }, 400)
      })

      const response = await server.inject({ method: 'POST', url: '/crud/6/create', payload: { description_1: 'Goat' } })

      expect(response.statusCode).toBe(400)
      expect(response.payload).toContain('Row 2: Code is required')
      expect(response.payload).toContain('value="Goat"')
    })

    test('reports duplicate codes with a conflict status', async () => {
      mockBackend({
        'POST /admin/lookups/species/items': () => jsonResponse({
          category: 'duplicate_code',
          errors: [{ row: 1, field: 'code', message: 'Code is already used' }]
        }, 409)
      })

      const response = await server.inject({ method: 'POST', url: '/crud/6/create', payload: { code_0: 'CATTLE', description_0: 'Cattle' } })

      expect(response.statusCode).toBe(409)
      expect(response.payload).toContain('Code is already used')
    })

    test('asks for at least one completed row when the backend reports none', async () => {
      mockBackend({
        'POST /admin/lookups/species/items': () => jsonResponse({ category: 'validation_error', errors: [{ field: 'items', message: 'x' }] }, 400)
      })
      const response = await server.inject({ method: 'POST', url: '/crud/6/create', payload: {} })
      expect(response.statusCode).toBe(400)
    })

    test('shows an error page when the backend fails', async () => {
      mockBackend({ 'POST /admin/lookups/species/items': () => jsonResponse({}, 503) })
      const response = await server.inject({ method: 'POST', url: '/crud/6/create', payload: { code_0: 'A', description_0: 'A' } })
      expect(response.statusCode).toBe(503)
    })
  })

  describe('delete', () => {
    test('asks for confirmation showing the record as in production', async () => {
      mockBackend({ 'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems)) })

      const response = await server.inject('/crud/6/delete?code=CATTLE')

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('Delete lookup table item')
      expect(response.payload).toContain('delete the record from table species')
      expect(response.payload).toMatch(/>lims_code<\/th>\s*<td class="govuk-table__cell">CATTLE</)
      expect(response.payload).toMatch(/>most_common<\/th>\s*<td class="govuk-table__cell">1</)
      expect(response.payload).toMatch(/>is_avian<\/th>\s*<td class="govuk-table__cell">0</)
      expect(response.payload).toContain('Confirm delete')
      expect(response.payload).toContain('name="version" value="0"')
      expect(response.payload).toContain('href="/crud/6/edit"')
    })

    test('returns 404 when the item does not exist', async () => {
      mockBackend({ 'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems)) })
      const response = await server.inject('/crud/6/delete?code=NOPE')
      expect(response.statusCode).toBe(404)
    })

    test('matches breeds by species as well as code', async () => {
      mockBackend({ 'GET /admin/lookups/species_animal_breeds': () => jsonResponse(pageBody(breedItems)) })
      const found = await server.inject('/crud/7/delete?code=ANGUS&species=CATTLE')
      expect(found.statusCode).toBe(200)
      const other = await server.inject('/crud/7/delete?code=ANGUS&species=SHEEP')
      expect(other.statusCode).toBe(404)
    })

    test('deletes with the loaded version and redirects with confirmation', async () => {
      const calls = mockBackend({ 'DELETE /admin/lookups/species/items': () => jsonResponse({}, 204) })

      const response = await server.inject({ method: 'POST', url: '/crud/6/delete', payload: { code: 'SHEEP', speciesCode: '', version: '2' } })

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe('/crud/6/edit')
      expect(calls[0].url.searchParams.get('version')).toBe('2')
      expect(calls[0].url.searchParams.get('code')).toBe('SHEEP')
    })

    test('refuses to delete a species that has dependants and explains why', async () => {
      mockBackend({
        'DELETE /admin/lookups/species/items': () => jsonResponse({ category: 'has_dependants', dependants: { species_animal_breeds: 12, species_animal_purposes: 4 } }, 409),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })

      const response = await server.inject({ method: 'POST', url: '/crud/6/delete', payload: { code: 'CATTLE', version: '0' } })

      expect(response.statusCode).toBe(409)
      expect(response.payload).toContain('cannot be deleted because other items depend on it')
      expect(response.payload).toContain('12 species animal breed(s)')
      expect(response.payload).toContain('4 species animal purpose(s)')
      expect(response.payload).not.toContain('name="version"')
    })

    test('reports a conflict when the item changed', async () => {
      mockBackend({
        'DELETE /admin/lookups/species/items': () => jsonResponse({ category: 'conflict' }, 409),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })

      const response = await server.inject({ method: 'POST', url: '/crud/6/delete', payload: { code: 'SHEEP', version: '1' } })

      expect(response.statusCode).toBe(409)
      expect(response.payload).toContain('changed or deleted by someone else')
    })

    test('shows an error page when the backend fails', async () => {
      mockBackend({
        'DELETE /admin/lookups/species/items': () => jsonResponse({}, 503),
        'GET /admin/lookups/species': () => jsonResponse(pageBody(speciesItems))
      })
      const response = await server.inject({ method: 'POST', url: '/crud/6/delete', payload: { code: 'SHEEP', version: '2' } })
      expect(response.statusCode).toBe(503)
    })
  })
})
