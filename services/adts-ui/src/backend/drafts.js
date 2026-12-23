import { fetchFromBackend } from './auth.js'
import { serializeSubmissionDraft } from '../routes/submissionDraftPayload.js'

export const createUpdateDraft = async ({
  request,
  draftId,
  formData
}) => {
  const backendBaseUrl = process.env.BACKEND_SERVICE_URL
  const response = await fetchFromBackend(
    `${backendBaseUrl}/drafts`,
    request,
    { 'Content-Type': 'application/json' },
    {
      method: 'POST',
      body: JSON.stringify(serializeSubmissionDraft(formData, draftId))
    }
  )

  if (!response.ok) {
    throw new Error(`Saving draft failed with status ${response.status}`)
  }

  const draft = await response.json()
  if (typeof draft.draftId !== 'string' || draft.draftId.length === 0) {
    throw new TypeError('Saving draft returned an invalid response')
  }

  return { draftId: draft.draftId }
}

export const getDraft = async (draftId, request) => {
  const backendBaseUrl = process.env.BACKEND_SERVICE_URL
  const response = await fetchFromBackend(
    `${backendBaseUrl}/drafts/${encodeURIComponent(draftId)}`,
    request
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
  const response = await fetchFromBackend(
    `${backendBaseUrl}/drafts/${encodeURIComponent(draftId)}`,
    request,
    {},
    { method: 'DELETE' }
  )

  if (!response.ok) {
    const error = new Error(`Draft cancellation failed with status ${response.status}`)
    error.statusCode = response.status
    throw error
  }
}
