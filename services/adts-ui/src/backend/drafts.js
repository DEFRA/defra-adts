import { fetchFromBackend } from './auth.js'

const getLocalDraftOwnerHeader = (request) =>
  request.server.app.authMode === 'mock' && process.env.LOCAL_DRAFT_OWNER_ID
    ? { 'x-local-draft-owner-id': process.env.LOCAL_DRAFT_OWNER_ID }
    : {}

export const createUpdateDraft = async ({
  request,
  draftId,
  revision,
  lastSavedPage,
  formData
}) => {
  const backendBaseUrl = process.env.BACKEND_SERVICE_URL
  const response = await fetchFromBackend(
    `${backendBaseUrl}/drafts`,
    request,
    {
      'Content-Type': 'application/json',
      ...getLocalDraftOwnerHeader(request)
    },
    {
      method: 'POST',
      body: JSON.stringify({
        ...(draftId && { draftId }),
        ...(revision && { revision }),
        lastSavedPage,
        formData
      })
    }
  )

  if (!response.ok) {
    throw new Error(`Saving draft failed with status ${response.status}`)
  }

  const draft = await response.json()
  const invalidDisplayReference = draftId
    ? draft.displayReference !== undefined &&
      (!Number.isSafeInteger(draft.displayReference) || draft.displayReference < 1)
    : !Number.isSafeInteger(draft.displayReference) || draft.displayReference < 1
  if (
    typeof draft.draftId !== 'string' ||
    !Number.isSafeInteger(draft.revision) ||
    invalidDisplayReference
  ) {
    throw new TypeError('Saving draft returned an invalid response')
  }

  return draft
}

export const getDraft = async (draftId, request) => {
  const backendBaseUrl = process.env.BACKEND_SERVICE_URL
  const response = await fetchFromBackend(
    `${backendBaseUrl}/drafts/${encodeURIComponent(draftId)}`,
    request,
    getLocalDraftOwnerHeader(request)
  )

  if (!response.ok) {
    const error = new Error(`Draft retrieval failed with status ${response.status}`)
    error.statusCode = response.status
    throw error
  }

  return response.json()
}

export const deleteDraft = async (draftId, request) => {
  const backendBaseUrl = process.env.BACKEND_SERVICE_URL
  const headers = request.server.app.authMode === 'mock' && process.env.LOCAL_DRAFT_OWNER_ID
    ? { 'x-local-draft-owner-id': process.env.LOCAL_DRAFT_OWNER_ID }
    : {}
  const response = await fetchFromBackend(
    `${backendBaseUrl}/drafts/${encodeURIComponent(draftId)}`,
    request,
    headers,
    { method: 'DELETE' }
  )

  if (!response.ok) {
    const error = new Error(`Draft cancellation failed with status ${response.status}`)
    error.statusCode = response.status
    throw error
  }
}
