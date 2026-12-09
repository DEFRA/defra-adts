import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'
import { safeLoad } from './submissionViewHelpers.js'
import {
  EMPTY_BASKET_ERROR,
  getAdvice,
  getBasket,
  getLastManualSearchTerm,
  loadAdvisorProducts,
  nextPageName,
  renderPage,
  saveBasketItem,
  searchProducts,
  setLastManualSearchTerm,
  setTestSearchState,
  text
} from './submissionTestsHelpers.js'

const handleContinue = async (
  request,
  h,
  submissionFormStateKey,
  submissionFormState,
  advice,
  searchTerm,
  clinicalCategory,
  sampleType
) => {
  setTestSearchState(request, { advice, searchTerm, clinicalCategory, sampleType })
  const basket = getBasket(submissionFormState)
  if (!basket.length) {
    const lastSearchTerm = advice === 'no'
      ? searchTerm || getLastManualSearchTerm(request)
      : ''
    const advisorResult = advice === 'yes' && clinicalCategory
      ? await loadAdvisorProducts(submissionFormState, clinicalCategory, request, sampleType)
      : null
    const productsResult = lastSearchTerm
      ? await safeLoad(
        () => searchProducts(submissionFormState, lastSearchTerm, request),
        'Error searching tests:'
      )
      : { data: [] }

    return renderPage(request, h, submissionFormState, {
      advice,
      clinicalCategory,
      sampleType,
      searchTerm: lastSearchTerm,
      sampleTypeOptions: advisorResult?.data?.sampleTypeOptions || [],
      results: advice === 'yes'
        ? advisorResult?.data?.results || []
        : productsResult.data || [],
      hasSearched: advice === 'yes'
        ? Boolean(advisorResult && !advisorResult.error &&
          !advisorResult.validationError && !advisorResult.data?.unavailable)
        : Boolean(lastSearchTerm) && !productsResult.error,
      searchError: Boolean(productsResult.error || advisorResult?.error),
      errors: {
        basket: EMPTY_BASKET_ERROR,
        ...(advisorResult?.validationError && { clinicalCategory: advisorResult.validationError })
      }
    })
  }

  const updatedFormData = {
    ...submissionFormState.formData,
    chooseTests: {
      ...submissionFormState.formData?.chooseTests,
      advice,
      tests: basket
    }
  }
  const saved = await persistSubmissionDraft(
    request,
    submissionFormStateKey,
    'chooseTests',
    updatedFormData
  )
  if (!saved) {
    return renderPage(request, h, submissionFormState, {
      advice,
      saveError: DRAFT_SAVE_ERROR
    })
  }

  return h.redirect(`/${nextPageName}`)
}

const handleAdviceSelection = (request, h, submissionFormStateKey, state, advice) => {
  const updatedState = {
    ...state,
    formData: {
      ...state.formData,
      chooseTests: {
        ...state.formData?.chooseTests,
        advice,
        tests: getBasket(state)
      }
    }
  }
  request.yar.set(submissionFormStateKey, updatedState)
  return renderPage(request, h, updatedState, { advice })
}

const renderOrAddProduct = async (
  request,
  h,
  submissionFormStateKey,
  submissionFormState,
  { advice, intent, productId, ...options }
) => {
  const pageOptions = { ...options, advice }
  if (intent !== 'addToBasket') {
    return renderPage(request, h, submissionFormState, pageOptions)
  }

  const product = options.results.find((result) => result.productId === productId)
  if (!product) {
    return renderPage(request, h, submissionFormState, {
      ...pageOptions,
      errors: { product: 'This test is no longer available. Search again to refresh the results.' }
    })
  }

  const basketResult = await saveBasketItem(
    request,
    submissionFormStateKey,
    submissionFormState,
    advice,
    product
  )
  return renderPage(request, h, basketResult.submissionFormState, {
    ...pageOptions,
    successMessage: basketResult.successMessage,
    saveError: basketResult.saveError
  })
}

const handleAdvisorSubmission = async (
  request,
  h,
  submissionFormStateKey,
  submissionFormState,
  { advice, payload, clinicalCategory, sampleType }
) => {
  setTestSearchState(request, { advice, clinicalCategory, sampleType })
  const advisorResult = await loadAdvisorProducts(
    submissionFormState,
    clinicalCategory,
    request,
    sampleType
  )
  const displayState = { advice, clinicalCategory, sampleType }

  if (advisorResult.error) {
    return renderPage(request, h, submissionFormState, {
      ...displayState,
      searchError: true
    })
  }
  if (advisorResult.validationError) {
    return renderPage(request, h, submissionFormState, {
      ...displayState,
      errors: { clinicalCategory: advisorResult.validationError }
    })
  }
  if (advisorResult.data.unavailable) {
    return renderPage(request, h, submissionFormState, displayState)
  }

  return renderOrAddProduct(
    request,
    h,
    submissionFormStateKey,
    submissionFormState,
    {
      ...displayState,
      intent: text(payload.intent),
      productId: text(payload.productId),
      sampleTypeOptions: advisorResult.data.sampleTypeOptions,
      results: advisorResult.data.results,
      hasSearched: true
    }
  )
}

const handleManualSubmission = async (
  request,
  h,
  submissionFormStateKey,
  submissionFormState,
  advice,
  payload,
  searchTerm
) => {
  setTestSearchState(request, { advice, searchTerm })
  if (!searchTerm) {
    setLastManualSearchTerm(request, '')
    return renderPage(request, h, submissionFormState, {
      advice,
      searchTerm,
      errors: { searchTerm: 'Enter a test, disease or sample term' }
    })
  }

  const productsResult = await safeLoad(
    () => searchProducts(submissionFormState, searchTerm, request),
    'Error searching tests:'
  )
  if (productsResult.error) {
    return renderPage(request, h, submissionFormState, {
      advice,
      searchTerm,
      searchError: true
    })
  }

  setLastManualSearchTerm(request, searchTerm)
  return renderOrAddProduct(
    request,
    h,
    submissionFormStateKey,
    submissionFormState,
    {
      advice,
      intent: text(payload.intent),
      productId: text(payload.productId),
      searchTerm,
      results: productsResult.data,
      hasSearched: true
    }
  )
}

export const handleSubmissionTestsPost = async (request, h, submissionFormStateKey) => {
  const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
  const payload = request.payload || {}
  const intent = text(payload.intent)
  const advice = getAdvice(
    text(payload.advice),
    submissionFormState.formData?.chooseTests?.advice || 'no'
  )

  if (intent === 'continue') {
    return handleContinue(
      request,
      h,
      submissionFormStateKey,
      submissionFormState,
      advice,
      text(payload.searchTerm),
      text(payload.clinicalCategory),
      text(payload.sampleType)
    )
  }
  if (intent === 'selectAdvice') {
    return handleAdviceSelection(request, h, submissionFormStateKey, submissionFormState, advice)
  }

  const clinicalCategory = text(payload.clinicalCategory)
  const sampleType = text(payload.sampleType)
  if (advice === 'yes') {
    return handleAdvisorSubmission(
      request,
      h,
      submissionFormStateKey,
      submissionFormState,
      { advice, payload, clinicalCategory, sampleType }
    )
  }

  return handleManualSubmission(
    request,
    h,
    submissionFormStateKey,
    submissionFormState,
    advice,
    payload,
    text(payload.searchTerm)
  )
}
