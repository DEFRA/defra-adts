import { afterEach, describe, expect, jest, test } from '@jest/globals'
import { createUpdateDraft } from '../../src/backend/drafts.js'

const originalBackendUrl = process.env.BACKEND_SERVICE_URL

afterEach(() => {
  if (originalBackendUrl === undefined) {
    delete process.env.BACKEND_SERVICE_URL
  } else {
    process.env.BACKEND_SERVICE_URL = originalBackendUrl
  }
  jest.restoreAllMocks()
})

describe('draft backend requests', () => {
  test('requires a positive display reference when creating a draft', async () => {
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    const request = {
      server: {
        app: {
          authMode: 'live',
          getAuthSession: () => ({ token: 'access-token' })
        }
      }
    }

    const fetchMock = jest.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({
        draftId: 'draft-001',
        displayReference: 1,
        revision: 1
      }), { status: 201, headers: { 'Content-Type': 'application/json' } }))

    await expect(createUpdateDraft({
      request,
      lastSavedPage: 'clientDetails',
      formData: {}
    })).resolves.toMatchObject({ displayReference: 1 })

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      draftId: 'draft-002',
      revision: 1
    }), { status: 201, headers: { 'Content-Type': 'application/json' } }))

    await expect(createUpdateDraft({
      request,
      lastSavedPage: 'clientDetails',
      formData: {}
    })).rejects.toThrow('Saving draft returned an invalid response')
  })

  test('sends the authenticated access token when saving a draft', async () => {
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    const request = {
      server: {
        app: {
          authMode: 'live',
          getAuthSession: () => ({ token: 'access-token' })
        }
      }
    }
    const draft = {
      draftId: 'draft-001',
      revision: 3,
      lastSavedPage: 'species',
      formData: { animalDetails: { speciesId: 'cattle' } }
    }
    const savedDraft = { draftId: 'draft-001', revision: 4 }
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(savedDraft), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }))

    await expect(createUpdateDraft({ request, ...draft })).resolves.toEqual(savedDraft)

    expect(globalThis.fetch).toHaveBeenCalledWith('http://localhost:3200/drafts', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer access-token',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(draft)
    })
  })
})
