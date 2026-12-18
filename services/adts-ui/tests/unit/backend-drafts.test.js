import { afterEach, describe, expect, jest, test } from '@jest/globals'
import {
  createUpdateDraft,
  deleteDraft,
  getDraft
} from '../../src/backend/drafts.js'

const originalBackendUrl = process.env.BACKEND_SERVICE_URL

const request = {
  server: {
    app: {
      authMode: 'live',
      getAuthSession: () => ({ token: 'access-token' })
    }
  }
}

afterEach(() => {
  if (originalBackendUrl === undefined) {
    delete process.env.BACKEND_SERVICE_URL
  } else {
    process.env.BACKEND_SERVICE_URL = originalBackendUrl
  }
  jest.restoreAllMocks()
})

describe('LIMS draft backend requests', () => {
  test('creates a serialized LIMS draft and validates the returned ID', async () => {
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    const fetchMock = jest.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ draftId: 'draft-001' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ draftId: '' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      }))

    await expect(createUpdateDraft({
      request,
      formData: { submissionType: 'sick', clientDetails: { name: 'Acme Farm' } }
    })).resolves.toEqual({ draftId: 'draft-001' })

    const payload = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(Object.keys(payload)).toHaveLength(52)
    expect(payload).toMatchObject({
      draftSubmissionId: null,
      submissionType: 'DIAG',
      pvsId: '',
      clientName: 'Acme Farm'
    })
    expect(payload).not.toHaveProperty('lastSavedPage')
    expect(payload).not.toHaveProperty('formData')

    await expect(createUpdateDraft({ request, formData: {} }))
      .rejects.toThrow('Saving draft returned an invalid response')
  })

  test('updates with the existing LIMS draft ID and sends the access token', async () => {
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    const savedDraft = { draftId: 'draft-001' }
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(
      JSON.stringify(savedDraft),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    ))

    await expect(createUpdateDraft({
      request,
      draftId: 'draft-001',
      formData: { submissionType: 'healthy' }
    })).resolves.toEqual(savedDraft)

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3200/drafts', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer access-token',
        'Content-Type': 'application/json'
      },
      body: expect.any(String)
    })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      draftSubmissionId: 'draft-001',
      submissionType: 'MONI'
    })
  })

  test('retrieves and cancels drafts using the authenticated backend request', async () => {
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    const draft = { draftSubmissionId: 'draft-001', status: 'Draft' }
    const fetchMock = jest.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(draft), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(getDraft('draft-001', request)).resolves.toEqual(draft)
    await expect(deleteDraft('draft-001', request)).resolves.toBeUndefined()

    expect(fetchMock.mock.calls[0]).toEqual([
      'http://localhost:3200/drafts/draft-001',
      { headers: { Authorization: 'Bearer access-token' } }
    ])
    expect(fetchMock.mock.calls[1]).toEqual([
      'http://localhost:3200/drafts/draft-001',
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer access-token' }
      }
    ])
  })
})
