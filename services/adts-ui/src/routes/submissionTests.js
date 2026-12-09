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

const submissionTests = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: `/${pageName}/results`,
      handler: (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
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
      handler: async (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
        const advice = getAdvice(
          text(request.query.advice),
          submissionFormState.formData?.chooseTests?.advice || 'no'
        )
        const searchTerm = text(request.query.searchTerm)
        const clinicalCategory = text(request.query.clinicalCategory)
        const sampleType = text(request.query.sampleType)

        if (advice === 'yes' && clinicalCategory) {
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

        if (advice === 'no' && searchTerm) {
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

        return renderPage(request, h, submissionFormState, { advice })
      }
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
