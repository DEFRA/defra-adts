import { getProducts } from '../backend/products.js'
import {
  BAD_GATEWAY_STATUS,
  BAD_REQUEST_STATUS,
  loadClientSummary,
  safeLoad
} from './submissionViewHelpers.js'
import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'

const pageName = 'submission-04-tests'
const viewName = 'submission-tests.njk'
const text = (value) => (typeof value === 'string' ? value.trim() : '')

const getAdvice = (value, savedAdvice = 'no') =>
  ['no', 'yes'].includes(value) ? value : savedAdvice

const getBasket = (submissionFormState) =>
  submissionFormState.formData?.chooseTests?.tests || []

const productName = (product) => text(product.name) || text(product.label) || product.productId

const renderPage = async (
  h,
  submissionFormState,
  {
    advice = 'no',
    searchTerm = '',
    results = [],
    hasSearched = false,
    errors = {},
    searchError = false,
    saveError,
    successMessage
  } = {}
) => {
  const clientSummaryResult = await loadClientSummary(submissionFormState)
  const view = h.view(viewName, {
    submissionFormState,
    ...clientSummaryResult,
    advice,
    searchTerm,
    results,
    hasSearched,
    errors,
    searchError,
    saveError,
    successMessage,
    basket: getBasket(submissionFormState)
  })

  if (clientSummaryResult.clientSummaryError || searchError || saveError) {
    return view.code(BAD_GATEWAY_STATUS)
  }

  if (Object.keys(errors).length) {
    return view.code(BAD_REQUEST_STATUS)
  }

  return view
}

const searchProducts = async (submissionFormState, searchTerm) => {
  const species = submissionFormState.formData?.animalDetails?.speciesId
  return getProducts({ filter: searchTerm, species })
}

const renderSearchResults = async (h, submissionFormState, searchTerm, advice) => {
  if (advice !== 'no') {
    return h.view('submission-test-results.njk', {
      searchTerm,
      results: [],
      hasSearched: false,
      adviceError: true
    })
  }

  if (!searchTerm) {
    return h.view('submission-test-results.njk', {
      searchTerm,
      results: [],
      hasSearched: false
    })
  }

  const productsResult = await safeLoad(
    () => searchProducts(submissionFormState, searchTerm),
    'Error searching tests:'
  )
  const view = h.view('submission-test-results.njk', {
    searchTerm,
    results: productsResult.data || [],
    hasSearched: !productsResult.error,
    searchError: Boolean(productsResult.error)
  })

  return productsResult.error ? view.code(BAD_GATEWAY_STATUS) : view
}

const submissionTests = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: `/${pageName}/results`,
      handler: (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
        return renderSearchResults(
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
        return renderPage(h, submissionFormState, { advice })
      }
    },
    {
      method: 'POST',
      path: `/${pageName}`,
      handler: async (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
        const payload = request.payload || {}
        const advice = getAdvice(
          text(payload.advice),
          submissionFormState.formData?.chooseTests?.advice || 'no'
        )
        const searchTerm = text(payload.searchTerm)
        const errors = {}

        if (advice === 'yes') {
          return renderPage(h, submissionFormState, {
            advice,
            searchTerm,
            errors: { advice: 'Select No to search for tests manually' }
          })
        }

        if (!searchTerm) {
          errors.searchTerm = 'Enter a test, disease or sample term'
          return renderPage(h, submissionFormState, { advice, searchTerm, errors })
        }

        const productsResult = await safeLoad(
          () => searchProducts(submissionFormState, searchTerm),
          'Error searching tests:'
        )
        if (productsResult.error) {
          return renderPage(h, submissionFormState, {
            advice,
            searchTerm,
            searchError: true
          })
        }

        const results = productsResult.data
        if (text(payload.intent) !== 'addToBasket') {
          return renderPage(h, submissionFormState, {
            advice,
            searchTerm,
            results,
            hasSearched: true
          })
        }

        const productId = text(payload.productId)
        const product = results.find((result) => result.productId === productId)
        if (!product) {
          return renderPage(h, submissionFormState, {
            advice,
            searchTerm,
            results,
            hasSearched: true,
            errors: { product: 'This test is no longer available. Search again to refresh the results.' }
          })
        }

        const basket = getBasket(submissionFormState)
        if (basket.some((item) => item.productId === product.productId)) {
          return renderPage(h, submissionFormState, {
            advice,
            searchTerm,
            results,
            hasSearched: true,
            successMessage: `${productName(product)} is already in your basket.`
          })
        }

        const updatedFormData = {
          ...(submissionFormState.formData || {}),
          chooseTests: {
            advice: 'no',
            tests: [
              ...basket,
              {
                productId: product.productId,
                name: productName(product)
              }
            ]
          }
        }
        const saved = await persistSubmissionDraft(
          request,
          submissionFormStateKey,
          'chooseTests',
          updatedFormData
        )
        if (!saved) {
          return renderPage(h, submissionFormState, {
            advice,
            searchTerm,
            results,
            hasSearched: true,
            saveError: DRAFT_SAVE_ERROR
          })
        }

        return renderPage(
          h,
          request.yar.get(submissionFormStateKey),
          {
            advice,
            searchTerm,
            results,
            hasSearched: true,
            successMessage: `${productName(product)} has been added to your basket.`
          }
        )
      }
    }
  ])
}

export default submissionTests
