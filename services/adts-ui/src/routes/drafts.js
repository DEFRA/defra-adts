import { getDraft } from '../backend/drafts.js'
import { safeLoad } from './submissionViewHelpers.js'
import { clearPreviousTestSearch } from './submissionTestsHelpers.js'

const resumePaths = {
  clientDetails: '/submission-01-client-details',
  species: '/submission-02-species',
  animalDetails: '/submission-02-animal-details',
  clinicalHistory: '/submission-03-clinical-history',
  chooseTests: '/submission-04-tests',
  basket: '/submission-05-basket',
  'submission-01-client-details': '/submission-01-client-details',
  'submission-02-species': '/submission-02-species',
  'submission-02-animal-details': '/submission-02-animal-details',
  'submission-03-clinical-history': '/submission-03-clinical-history'
}

const NOT_FOUND = 404
const UNPROCESSABLE = 422
const BAD_GATEWAY = 502
const UNAVAILABLE_MESSAGE =
  'This draft cannot be continued because its saved progress is unavailable.'

const draftError = (h, statusCode, message) =>
  h.view('draft-error.njk', { message }).code(statusCode)

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const isContinuableDraft = (draft, draftId) =>
  isPlainObject(draft) &&
  draft.draftId === draftId &&
  typeof draft.status === 'string' &&
  draft.status.toLowerCase() === 'draft'

const hasResumableState = (draft) => {
  if (!resumePaths[draft.lastSavedPage]) {
    return false
  }
  if (
    draft.lastSavedPage === 'animalDetails' &&
    !draft.formData?.animalDetails?.speciesId
  ) {
    return false
  }
  return Number.isInteger(draft.revision) && isPlainObject(draft.formData)
}

const hasSelectedTests = (formData) => {
  const items = formData.basket === undefined
    ? formData.chooseTests?.tests
    : formData.basket?.items
  return Array.isArray(items) && items.length > 0
}

const getResumePath = (draft) => {
  if (draft.lastSavedPage === 'chooseTests' || draft.lastSavedPage === 'basket') {
    return hasSelectedTests(draft.formData)
      ? resumePaths.basket
      : resumePaths.chooseTests
  }
  return resumePaths[draft.lastSavedPage]
}

const drafts = (server, submissionFormStateKey) => {
  server.route({
    method: 'GET',
    path: '/drafts/{draftId}/continue',
    handler: async (request, h) => {
      const result = await safeLoad(() => getDraft(request.params.draftId, request))
      if (result.error) {
        const statusCode = result.error.statusCode === NOT_FOUND ? NOT_FOUND : BAD_GATEWAY
        return draftError(h, statusCode, 'We could not load this draft. Try again later.')
      }

      const draft = result.data
      if (!isContinuableDraft(draft, request.params.draftId) || !hasResumableState(draft)) {
        return draftError(h, UNPROCESSABLE, UNAVAILABLE_MESSAGE)
      }
      const resumePath = getResumePath(draft)

      clearPreviousTestSearch(request)
      request.yar.set(submissionFormStateKey, {
        draftId: draft.draftId,
        draftRevision: draft.revision,
        lastSavedPage: draft.lastSavedPage,
        formData: draft.formData
      })
      request.yar.touch()

      return h.redirect(resumePath)
    }
  })
}

export default drafts
