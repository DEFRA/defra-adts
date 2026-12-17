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
const lastManualSearchTermKey = 'submissionTestsLastManualSearchTerm'
const testSearchStateKey = 'submissionTestsSearchState'

export const getAdvice = (value, savedAdvice = 'no') =>
  ['no', 'yes'].includes(value) ? value : savedAdvice

export const getLastManualSearchTerm = (request) =>
  text(request.yar.get(lastManualSearchTermKey))

export const setLastManualSearchTerm = (request, searchTerm) =>
  request.yar.set(lastManualSearchTermKey, searchTerm)

export const setTestSearchState = (request, searchState) =>
  request.yar.set(testSearchStateKey, {
    advice: getAdvice(searchState.advice),
    searchTerm: text(searchState.searchTerm),
    clinicalCategory: text(searchState.clinicalCategory),
    sampleType: text(searchState.sampleType)
  })

export const getAddMoreTestsUrl = (request) => {
  const searchState = request.yar.get(testSearchStateKey) || {}
  const query = new URLSearchParams()

  if (
    searchState.advice === 'yes' &&
    searchState.clinicalCategory &&
    searchState.sampleType
  ) {
    query.set('advice', 'yes')
    query.set('clinicalCategory', searchState.clinicalCategory)
    query.set('sampleType', searchState.sampleType)
  } else if (searchState.advice === 'yes' && searchState.clinicalCategory) {
    query.set('advice', 'yes')
    query.set('clinicalCategory', searchState.clinicalCategory)
  } else if (searchState.advice === 'no' && searchState.searchTerm) {
    query.set('advice', 'no')
    query.set('searchTerm', searchState.searchTerm)
  } else {
    return `/${pageName}`
  }

  const queryString = query.toString()
  return queryString
    ? `/${pageName}?${queryString}`
    : `/${pageName}`
}

export const clearPreviousTestSearch = (request) => {
  request.yar.set(lastManualSearchTermKey, '')
  request.yar.set(testSearchStateKey, {})
}

export const getAnimalCount = (submissionFormState) => {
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

const priceInPence = (price) => {
  if (typeof price !== 'number' && typeof price !== 'string') {
    return null
  }
  if (typeof price === 'string' && !price.trim()) {
    return null
  }

  const amount = Number(price)
  return Number.isFinite(amount) ? Math.round(amount * 100) : null
}

const getProductPriceInPence = (product) => {
  const directPrice = priceInPence(product.price)
  if (directPrice !== null) {
    return directPrice
  }

  if (!Array.isArray(product.constituentTests) || !product.constituentTests.length) {
    return null
  }

  const constituentPrices = product.constituentTests.map(({ price }) => priceInPence(price))
  if (constituentPrices.some((price) => price === null)) {
    return null
  }

  return constituentPrices.reduce((total, price) => total + price, 0)
}

const formatPrice = (amountInPence) => {
  return amountInPence === null ? null : (amountInPence / 100).toFixed(2)
}

const formatProductPrices = (products) => products.map((product) => ({
  ...product,
  formattedPrice: formatPrice(getProductPriceInPence(product))
}))

const getBasketSummary = (basket) => {
  if (!basket.length) {
    return { totalItems: 0, totalCost: '0.00' }
  }

  const prices = basket.map(({ price }) => priceInPence(price))
  const totalCost = prices.every((price) => price !== null)
    ? (basket.reduce((total, item, index) =>
        total + prices[index] * item.quantity, 0) / 100).toFixed(2)
    : null

  return {
    totalItems: basket.reduce((total, item) => total + item.quantity, 0),
    totalCost
  }
}

const productName = (product) => text(product.name) || text(product.label) || product.productId

// The basket keeps only what it needs from a catalogue product, so saved and restored items match.
export const toBasketItem = (product, quantity) => {
  const price = getProductPriceInPence(product)

  return {
    productId: product.productId,
    name: productName(product),
    ...(price !== null && { price: price / 100 }),
    ...((product.productType || product.type) && {
      productType: product.productType || product.type
    }),
    ...(product.maximumTurnaround !== undefined && {
      maximumTurnaround: product.maximumTurnaround
    }),
    ...(product.averageTurnaround !== undefined && {
      averageTurnaround: product.averageTurnaround
    }),
    ...(Array.isArray(product.sampleTypes) && { sampleTypes: product.sampleTypes }),
    quantity
  }
}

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
  const basket = getBasket(submissionFormState)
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
    results: formatProductPrices(results),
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
    basket,
    basketSummary: getBasketSummary(basket)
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
        toBasketItem(product, getAnimalCount(submissionFormState))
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
    setLastManualSearchTerm(request, '')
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
  if (!productsResult.error) {
    setLastManualSearchTerm(request, searchTerm)
  }
  const view = h.view(testResultsViewName, {
    searchTerm,
    results: formatProductPrices(productsResult.data || []),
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
    results: formatProductPrices(productsResult.data.results),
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
