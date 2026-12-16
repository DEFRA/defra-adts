import { createUpdateDraft } from '../backend/drafts.js'

export const DRAFT_SAVE_ERROR =
  'We could not save your draft. Please try again later or contact ADTS.'

export const persistSubmissionDraft = async (
  request,
  submissionFormStateKey,
  lastSavedPage,
  formData
) => {
  const submissionFormState = request.yar.get(submissionFormStateKey) || {}

  try {
    const draft = await createUpdateDraft({
      request,
      ...(submissionFormState.draftId && { draftId: submissionFormState.draftId }),
      formData
    })

    request.yar.set(submissionFormStateKey, {
      ...submissionFormState,
      draftId: draft.draftId,
      lastSavedPage,
      formData
    })
    request.yar.touch()
    return true
  } catch (error) {
    console.error('Error saving submission draft:', error.message)
    return false
  }
}
