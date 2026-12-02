import {
  getAdvice,
  pageName,
  renderAdvisorResults,
  renderPage,
  renderSearchResults,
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
          return renderAdvisorResults(
            request,
            h,
            submissionFormState,
            text(request.query.clinicalCategory),
            text(request.query.sampleType)
          )
        }

        return renderSearchResults(
          request,
          h,
          submissionFormState,
          text(request.query.searchTerm),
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
