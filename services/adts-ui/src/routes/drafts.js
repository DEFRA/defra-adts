import { deleteDraft, getDraft } from '../backend/drafts.js'
import { getProducts } from '../backend/products.js'
import { getSpecies } from '../backend/species.js'
import { deserializeSubmissionDraft } from './submissionDraftPayload.js'
import {
  clearPreviousTestSearch,
  getAnimalCount,
  toBasketItem
} from './submissionTestsHelpers.js'
import { safeLoad } from './submissionViewHelpers.js'

const resumePaths = {
  clientDetails: '/submission-01-client-details',
  species: '/submission-02-species',
  animalDetails: '/submission-02-animal-details',
  clinicalHistory: '/submission-03-clinical-history',
  chooseTests: '/submission-04-tests',
  basket: '/submission-05-basket',
  deliveryAddress: '/submission-06-delivery-address',
  'submission-06-delivery-address': '/submission-06-delivery-address',
  'submission-01-client-details': '/submission-01-client-details',
  'submission-02-species': '/submission-02-species',
  'submission-02-animal-details': '/submission-02-animal-details',
  'submission-03-clinical-history': '/submission-03-clinical-history'
}

const NOT_FOUND = 404
const CONFLICT = 409
const UNPROCESSABLE = 422
const BAD_GATEWAY = 502
const UNAVAILABLE_MESSAGE =
  'This draft cannot be continued because its saved progress is unavailable.'
const CANCEL_DRAFT_ERROR_TITLE = 'Unable to cancel draft'
const DRAFT_LOAD_ERROR_MESSAGE =
  'We could not load this draft. Please try again later or contact ADTS.'

const draftError = (h, statusCode, message, title = 'Unable to continue draft') =>
  h.view('draft-error.njk', { message, title }).code(statusCode)

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const isContinuableDraft = (draft, draftId) =>
  isPlainObject(draft) &&
  (draft.draftId ?? draft.draftSubmissionId) === draftId &&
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
  return isPlainObject(draft.formData)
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

const restoreDraftProduct = async (savedProduct, restored, request) => {
  const species = restored.formData.animalDetails?.speciesId
  const products = await getProducts({ filter: savedProduct.productId, species }, request)
  const product = products.find(({ productId }) => productId === savedProduct.productId)
  if (!product) {
    throw new Error(`Saved product ${savedProduct.productId} is no longer available`)
  }

  const item = toBasketItem(product, getAnimalCount(restored))
  if (item.price === undefined) {
    throw new Error(`Saved product ${savedProduct.productId} has no available price`)
  }

  return {
    ...item,
    productType: item.productType ?? savedProduct.productType,
    sampleTypes: item.sampleTypes?.length ? item.sampleTypes : savedProduct.sampleTypes,
    samples: savedProduct.samples,
    ...(savedProduct.sampleType && { sampleType: savedProduct.sampleType })
  }
}

const restoreDraftProducts = async (restored, request) => {
  const tests = restored.formData.chooseTests?.tests
  if (!Array.isArray(tests) || !tests.length) {
    return { data: restored }
  }

  const results = await Promise.all(tests.map((savedProduct) =>
    safeLoad(
      () => restoreDraftProduct(savedProduct, restored, request),
      'Error restoring draft test:'
    )
  ))
  const failedResult = results.find(({ error }) => error)
  if (failedResult) {
    return failedResult
  }

  return {
    data: {
      ...restored,
      formData: {
        ...restored.formData,
        chooseTests: {
          ...restored.formData.chooseTests,
          tests: results.map(({ data }) => data)
        }
      }
    }
  }
}

const continueDraft = (submissionFormStateKey) => async (request, h) => {
  const result = await safeLoad(() => getDraft(request.params.draftId, request))
  if (result.error) {
    const statusCode = result.error.statusCode === NOT_FOUND ? NOT_FOUND : BAD_GATEWAY
    return draftError(h, statusCode, DRAFT_LOAD_ERROR_MESSAGE)
  }

  const draft = result.data
  if (!isContinuableDraft(draft, request.params.draftId)) {
    return draftError(h, UNPROCESSABLE, UNAVAILABLE_MESSAGE)
  }
  const restored = deserializeSubmissionDraft(draft)
  const productsResult = await restoreDraftProducts(restored, request)
  if (productsResult.error) {
    return draftError(h, BAD_GATEWAY, DRAFT_LOAD_ERROR_MESSAGE)
  }

  const restoredDraft = productsResult.data
  const speciesId = restoredDraft.formData.animalDetails?.speciesId
  if (speciesId) {
    const speciesResult = await safeLoad(() => getSpecies(request))
    const species = speciesResult.data?.find((item) => item.speciesId === speciesId)
    if (species) {
      restoredDraft.formData.animalDetails.species = species.name
    }
  }
  const resumableDraft = {
    draftId: draft.draftId ?? draft.draftSubmissionId,
    lastSavedPage: restoredDraft.lastSavedPage,
    formData: restoredDraft.formData
  }
  if (!hasResumableState(resumableDraft)) {
    return draftError(h, UNPROCESSABLE, UNAVAILABLE_MESSAGE)
  }
  const resumePath = getResumePath(resumableDraft)

  clearPreviousTestSearch(request)
  request.yar.set(submissionFormStateKey, resumableDraft)
  request.yar.touch()
  return h.redirect(resumePath)
}

const confirmDraftCancellation = async (request, h) => {
  const result = await safeLoad(() => getDraft(request.params.draftId, request))
  if (result.error) {
    const statusCode = result.error.statusCode === NOT_FOUND ? NOT_FOUND : BAD_GATEWAY
    return draftError(
      h,
      statusCode,
      DRAFT_LOAD_ERROR_MESSAGE,
      CANCEL_DRAFT_ERROR_TITLE
    )
  }

  if (!isContinuableDraft(result.data, request.params.draftId)) {
    return draftError(
      h,
      UNPROCESSABLE,
      UNAVAILABLE_MESSAGE,
      CANCEL_DRAFT_ERROR_TITLE
    )
  }

  return h.view('draft-cancel.njk', {
    draftId: request.params.draftId
  })
}

const cancelDraft = (submissionFormStateKey) => async (request, h) => {
  try {
    await deleteDraft(request.params.draftId, request)
  } catch (error) {
    console.error('Error cancelling draft:', error.message)
    const statusCode = [NOT_FOUND, CONFLICT].includes(error.statusCode)
      ? error.statusCode
      : BAD_GATEWAY
    const message = statusCode === CONFLICT
      ? 'This draft has changed. Check the draft and try again.'
      : 'We could not cancel this draft. Please try again later or contact ADTS.'
    return draftError(h, statusCode, message, CANCEL_DRAFT_ERROR_TITLE)
  }

  const submissionFormState = request.yar.get(submissionFormStateKey)
  if (submissionFormState?.draftId === request.params.draftId) {
    request.yar.clear(submissionFormStateKey)
  }
  return h.redirect('/results?status=cancelled')
}

const drafts = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: '/drafts/{draftId}/continue',
      handler: continueDraft(submissionFormStateKey)
    },
    {
      method: 'GET',
      path: '/drafts/{draftId}/cancel',
      handler: confirmDraftCancellation
    },
    {
      method: 'POST',
      path: '/drafts/{draftId}/cancel',
      handler: cancelDraft(submissionFormStateKey)
    }
  ])
}

export default drafts
