import {
  getAdvice,
  loadAdvisorProducts,
  pageName,
  renderAdvisorResults,
  renderPage,
  renderSearchResults,
  searchProducts,
  setLastManualSearchTerm,
  setTestSearchState,
  text
} from './submissionTestsHelpers.js'
import { safeLoad } from './submissionViewHelpers.js'
import { handleSubmissionTestsPost } from './submissionTestsHandlers.js'

const getSubmissionFormState = (request, submissionFormStateKey) =>
  request.yar.get(submissionFormStateKey) || { formData: {} }

const renderAdvisorPage = async (
  request,
  h,
  submissionFormState,
  advice,
  clinicalCategory,
  sampleType
) => {
  setTestSearchState(request, { advice, clinicalCategory, sampleType })
  const advisorResult = await loadAdvisorProducts(
    submissionFormState,
    clinicalCategory,
    request,
    sampleType
  )

  return renderPage(request, h, submissionFormState, {
    advice,
    clinicalCategory,
    sampleType,
    sampleTypeOptions: advisorResult.data?.sampleTypeOptions || [],
    results: advisorResult.data?.results || [],
    hasSearched: Boolean(
      advisorResult.data &&
      !advisorResult.error &&
      !advisorResult.validationError &&
      !advisorResult.data.unavailable
    ),
    searchError: Boolean(advisorResult.error),
    errors: advisorResult.validationError
      ? { clinicalCategory: advisorResult.validationError }
      : {}
  })
}

const renderManualPage = async (
  request,
  h,
  submissionFormState,
  advice,
  searchTerm
) => {
  setTestSearchState(request, { advice, searchTerm })
  const productsResult = await safeLoad(
    () => searchProducts(submissionFormState, searchTerm, request),
    'Error searching tests:'
  )
  if (!productsResult.error) {
    setLastManualSearchTerm(request, searchTerm)
  }

  return renderPage(request, h, submissionFormState, {
    advice,
    searchTerm,
    results: productsResult.data || [],
    hasSearched: !productsResult.error,
    searchError: Boolean(productsResult.error)
  })
}

const handleChooseTestsPageGet = async (request, h, submissionFormStateKey) => {
  const submissionFormState = getSubmissionFormState(request, submissionFormStateKey)
  const advice = getAdvice(
    text(request.query.advice),
    submissionFormState.formData?.chooseTests?.advice || 'no'
  )
  const searchTerm = text(request.query.searchTerm)
  const clinicalCategory = text(request.query.clinicalCategory)
  const sampleType = text(request.query.sampleType)

  if (advice === 'yes' && clinicalCategory) {
    return renderAdvisorPage(
      request,
      h,
      submissionFormState,
      advice,
      clinicalCategory,
      sampleType
    )
  }

  if (advice === 'no' && searchTerm) {
    return renderManualPage(request, h, submissionFormState, advice, searchTerm)
  }

  return renderPage(request, h, submissionFormState, { advice })
}

const submissionTests = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: `/${pageName}/results`,
      handler: (request, h) => {
        const submissionFormState = getSubmissionFormState(request, submissionFormStateKey)
        if (request.query.advice === 'yes') {
          const clinicalCategory = text(request.query.clinicalCategory)
          const sampleType = text(request.query.sampleType)
          setTestSearchState(request, {
            advice: 'yes',
            clinicalCategory,
            sampleType
          })
          return renderAdvisorResults(
            request,
            h,
            submissionFormState,
            clinicalCategory,
            sampleType
          )
        }

        const searchTerm = text(request.query.searchTerm)
        setTestSearchState(request, { advice: 'no', searchTerm })
        return renderSearchResults(
          request,
          h,
          submissionFormState,
          searchTerm,
          text(request.query.advice) || 'no'
        )
      }
    },
    {
      method: 'GET',
      path: `/${pageName}`,
      handler: (request, h) =>
        handleChooseTestsPageGet(request, h, submissionFormStateKey)
    },
    {
      method: 'POST',
      path: `/${pageName}`,
      handler: (request, h) => handleSubmissionTestsPost(
        request,
        h,
        submissionFormStateKey
      )
    }
  ])
}

export default submissionTests
