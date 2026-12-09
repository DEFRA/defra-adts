import {
  getAdvice,
  pageName,
  renderAdvisorResults,
  renderPage,
  renderSearchResults,
  setTestSearchState,
  text
} from './submissionTestsHelpers.js'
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
      handler: (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
        const advice = getAdvice(
          submissionFormState.formData?.chooseTests?.advice,
          'no'
        )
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
