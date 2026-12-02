import { getProducts } from '../backend/products.js'
import { getAnimalDetails } from '../backend/animalDetails.js'
import {
  BAD_GATEWAY_STATUS,
  BAD_REQUEST_STATUS,
  loadClientSummary,
  safeLoad
} from './submissionViewHelpers.js'
import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'

export const pageName = 'submission-04-tests'
export const nextPageName = 'submission-05-basket'
const viewName = 'submission-tests.njk'
const testResultsViewName = 'submission-test-results.njk'
export const text = (value) => (typeof value === 'string' ? value.trim() : '')
export const EMPTY_BASKET_ERROR = 'Please add at least one test to the basket'

export const getAdvice = (value, savedAdvice = 'no') =>
  ['no', 'yes'].includes(value) ? value : savedAdvice

const getAnimalCount = (submissionFormState) => {
  const count = submissionFormState.formData?.animalDetails?.numberOfAnimals
  return Number.isInteger(count) && count > 0 ? count : 1
}

export const getBasket = (submissionFormState) => {
  const tests = submissionFormState.formData?.chooseTests?.tests
  if (!Array.isArray(tests)) {
    return []
  }

  const quantity = getAnimalCount(submissionFormState)
  return tests.map((item) => ({ ...item, quantity }))
}

const productName = (product) => text(product.name) || text(product.label) || product.productId
const AVIAN_CATEGORIES = [
  { value: 'Enteric', label: 'Enteric' },
  { value: 'Respiratory', label: 'Respiratory' },
  { value: 'Waterfowl diseases', label: 'Waterfowl diseases' }
]

const getSpeciesGroup = (speciesId, speciesName, details) => {
  const speciesNameLower = text(speciesName).toLowerCase()
  if (details.isAvian) {
    return 'Avian'
  }
  if (speciesId === 'CATTLE' || speciesNameLower === 'cattle') {
    return 'Cattle'
  }
  if (speciesId === 'PIG' || speciesNameLower === 'pig') {
    return 'Pig'
  }
  if (details.isRuminant) {
    return 'Small ruminant'
  }
  return null
}

const getAdvisorContext = async (submissionFormState, request) => {
  const animalDetails = submissionFormState.formData?.animalDetails || {}
  const speciesId = animalDetails.speciesId
  if (!speciesId) {
    return { data: { speciesGroup: null, categories: [] } }
  }

  const detailsResult = await safeLoad(
    () => getAnimalDetails(speciesId, request),
    'Error loading advisor options:'
  )
  if (detailsResult.error) {
    return detailsResult
  }

  const details = detailsResult.data
  const speciesGroup = getSpeciesGroup(speciesId, animalDetails.species, details)
  const categories = details.isAvian
    ? AVIAN_CATEGORIES
    : details.clinicalSigns || []

  return {
    data: {
      speciesId,
      speciesGroup,
      categories
    }
  }
}
const sampleTypeName = (sampleType) => {
  if (typeof sampleType === 'string') {
    return sampleType
  }
  return text(sampleType?.sampleName) ||
    text(sampleType?.testSampleName) ||
    text(sampleType?.sampleType) ||
    text(sampleType?.name) ||
    text(sampleType?.sampleId)
}

const getSampleTypeOptions = (products) =>
  [...new Set(products.flatMap((product) =>
    (Array.isArray(product.sampleTypes) ? product.sampleTypes : [])
      .map(sampleTypeName)
      .filter(Boolean)
  ))]

const filterBySampleType = (products, sampleType) => !sampleType
  ? products
  : products.filter((product) =>
    (Array.isArray(product.sampleTypes) ? product.sampleTypes : [])
      .some((sample) => sampleTypeName(sample).toLowerCase() === sampleType.toLowerCase())
  )

export const renderPage = async (
  request,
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
    successMessage,
    clinicalCategory = '',
    sampleType = '',
    sampleTypeOptions = []
  } = {}
) => {
  const [clientSummaryResult, advisorContextResult] = await Promise.all([
    loadClientSummary(submissionFormState, request),
    advice === 'yes'
      ? getAdvisorContext(submissionFormState, request)
      : Promise.resolve({ data: null })
  ])
  const advisorContext = advisorContextResult.data
  const view = h.view(viewName, {
    submissionFormState,
    ...clientSummaryResult,
    mode: advice === 'yes' ? 'advisor' : 'manual',
    advice,
    searchTerm,
    results,
    hasSearched,
    errors,
    searchError,
    saveError,
    successMessage,
    clinicalCategory,
    sampleType,
    sampleTypeOptions,
    advisorContext,
    advisorUnavailable: advice === 'yes' && !advisorContext?.speciesGroup,
    basket: getBasket(submissionFormState)
  })

  if (clientSummaryResult.clientSummaryError || advisorContextResult.error || searchError || saveError) {
    return view.code(BAD_GATEWAY_STATUS)
  }

  if (Object.keys(errors).length) {
    return view.code(BAD_REQUEST_STATUS)
  }

  return view
}

export const searchProducts = async (submissionFormState, searchTerm, request) => {
  const species = submissionFormState.formData?.animalDetails?.speciesId
  return getProducts({ filter: searchTerm, species }, request)
}

export const saveBasketItem = async (
  request,
  submissionFormStateKey,
  submissionFormState,
  advice,
  product
) => {
  const basket = getBasket(submissionFormState)
  if (basket.some((item) => item.productId === product.productId)) {
    return {
      submissionFormState,
      successMessage: `${productName(product)} is already in your basket.`
    }
  }

  const updatedFormData = {
    ...submissionFormState.formData,
    chooseTests: {
      advice,
      tests: [
        ...basket,
        {
          productId: product.productId,
          name: productName(product),
          quantity: getAnimalCount(submissionFormState)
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
    return {
      submissionFormState,
      saveError: DRAFT_SAVE_ERROR
    }
  }

  return {
    submissionFormState: request.yar.get(submissionFormStateKey),
    successMessage: `${productName(product)} has been added to your basket.`
  }
}

export const renderSearchResults = async (request, h, submissionFormState, searchTerm, advice) => {
  if (advice !== 'no') {
    return h.view(testResultsViewName, {
      searchTerm,
      results: [],
      hasSearched: false,
      adviceError: true
    })
  }

  if (!searchTerm) {
    return h.view(testResultsViewName, {
      searchTerm,
      results: [],
      hasSearched: false
    })
  }

  const productsResult = await safeLoad(
    () => searchProducts(submissionFormState, searchTerm, request),
    'Error searching tests:'
  )
  const view = h.view(testResultsViewName, {
    searchTerm,
    results: productsResult.data || [],
    hasSearched: !productsResult.error,
    searchError: Boolean(productsResult.error)
  })

  return productsResult.error ? view.code(BAD_GATEWAY_STATUS) : view
}

export const renderAdvisorResults = async (
  request,
  h,
  submissionFormState,
  clinicalCategory,
  sampleType = ''
) => {
  const productsResult = await loadAdvisorProducts(
    submissionFormState,
    clinicalCategory,
    request,
    sampleType
  )

  if (productsResult.error) {
    return h.view(testResultsViewName, {
      mode: 'advisor',
      clinicalCategory,
      searchError: true
    }).code(BAD_GATEWAY_STATUS)
  }

  if (productsResult.validationError) {
    return h.view(testResultsViewName, {
      mode: 'advisor',
      advisorError: productsResult.validationError
    }).code(BAD_REQUEST_STATUS)
  }
  if (productsResult.data.unavailable) {
    return h.view(testResultsViewName, {
      mode: 'advisor',
      advisorUnavailable: true
    })
  }

  return h.view(testResultsViewName, {
    mode: 'advisor',
    clinicalCategory,
    sampleType,
    sampleTypeOptions: productsResult.data.sampleTypeOptions,
    results: productsResult.data.results,
    hasSearched: true
  })
}

export const loadAdvisorProducts = async (
  submissionFormState,
  clinicalCategory,
  request,
  sampleType = ''
) => {
  const advisorResult = await getAdvisorContext(submissionFormState, request)
  if (advisorResult.error) {
    return advisorResult
  }

  const advisorContext = advisorResult.data
  if (!advisorContext.speciesGroup) {
    return { data: { unavailable: true } }
  }

  const category = advisorContext.categories.find(({ value }) => value === clinicalCategory)
  if (!category) {
    return { validationError: 'Select a clinical sign or disease category' }
  }

  const productsResult = await safeLoad(
    () => searchProducts(submissionFormState, category.label, request),
    'Error searching advisor tests:'
  )
  if (productsResult.error) {
    return productsResult
  }

  const products = productsResult.data
  return {
    data: {
      sampleTypeOptions: getSampleTypeOptions(products),
      results: filterBySampleType(products, sampleType)
    }
  }
}
