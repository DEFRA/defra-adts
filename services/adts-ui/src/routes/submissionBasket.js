import {
  BAD_GATEWAY_STATUS,
  BAD_REQUEST_STATUS,
  loadClientSummary
} from './submissionViewHelpers.js'
import { getAddMoreTestsUrl } from './submissionTestsHelpers.js'
import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'

const pageName = 'submission-05-basket'
const nextPageName = 'submission-06-delivery-address'
const vatRate = 0.2
const DEFAULT_ANIMAL_COUNT = 1
const SAMPLE_NUMBER_LENGTH = 3
const BASKET_LOAD_ERROR =
  'The selected tests could not be loaded. Please try again later or contact ADTS.'
const text = (value) => (typeof value === 'string' ? value.trim() : '')
const formatPrice = (pence) => new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP'
}).format(pence / 100)

const isValidPrice = (price) =>
  typeof price === 'number' && Number.isFinite(price) && price >= 0

const isBasketRecord = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const hasValidBasketItemDetails = ({ productId, name, code, price }) =>
  Boolean(productId) &&
  Boolean(name) &&
  Boolean(code) &&
  isValidPrice(price)

const normalizeSampleTypes = (item) => {
  if (item.sampleTypes === undefined) {
    return []
  }
  if (!Array.isArray(item.sampleTypes)) {
    return undefined
  }

  return item.sampleTypes.map((sampleType) => {
    const value = sampleType?.sampleId ?? sampleType?.value
    const label = sampleType?.sampleName ?? sampleType?.label ?? sampleType?.testSampleName
    if (value === undefined || !text(String(value)) || !text(label)) {
      return undefined
    }

    return {
      value: String(value),
      label: text(label),
      isPooled: sampleType?.isPooled === true,
      isPairable: sampleType?.isPairable === true
    }
  })
}

const getBasketItemDetails = (item) => {
  if (!isBasketRecord(item)) {
    return undefined
  }

  const productId = item.productId === undefined ? '' : String(item.productId)
  const name = text(item.name)
  const code = text(item.testCode) || productId

  if (!hasValidBasketItemDetails({ productId, name, code, price: item.price })) {
    return undefined
  }

  return {
    productId,
    name,
    code,
    productType: text(item.productType) || text(item.type),
    maximumTurnaround: item.maximumTurnaround,
    averageTurnaround: item.averageTurnaround
  }
}

const getAnimalCount = (item, animalDetails) => {
  if (Number.isInteger(item.quantity) && item.quantity > 0) {
    return item.quantity
  }
  if (Number.isInteger(animalDetails.numberOfAnimals) && animalDetails.numberOfAnimals > 0) {
    return animalDetails.numberOfAnimals
  }
  return DEFAULT_ANIMAL_COUNT
}

const buildBasketItem = (item, index, animalDetails) => {
  const details = getBasketItemDetails(item)
  if (!details) {
    return undefined
  }

  const sampleTypes = normalizeSampleTypes(item)
  if (!sampleTypes) {
    return undefined
  }
  if (sampleTypes.some((sampleType) => !sampleType)) {
    return undefined
  }

  const selectedType = sampleTypes.length === 1
    ? sampleTypes[0].value
    : text(item.sampleType)
  const pricePence = Math.round(item.price * 100)
  const quantity = getAnimalCount(item, animalDetails)
  const samples = Array.isArray(item.samples) ? item.samples : []
  const selectedSampleType = sampleTypes.find(({ value }) => value === selectedType)
  const supportsPairedSerology = sampleTypes.some(({ isPairable }) => isPairable)

  return {
    ...details,
    index,
    sampleTypes,
    supportsPairedSerology,
    isPackage: details.productType.toUpperCase() === 'PACKAGE',
    isSOP: item.isSOP === true,
    selectedSampleType: selectedType,
    selectedSampleTypeName: selectedSampleType?.label,
    hasPooledSampleType: selectedSampleType?.isPooled || false,
    price: formatPrice(pricePence),
    pricePence,
    quantity,
    animals: Array.from({ length: quantity }, (_, animalIndex) => ({
      index: animalIndex,
      sampleNumber: String(animalIndex + 1).padStart(SAMPLE_NUMBER_LENGTH, '0'),
      animalId: text(animalDetails.animalIds?.[animalIndex]) ||
        String(animalIndex + 1).padStart(SAMPLE_NUMBER_LENGTH, '0'),
      sampleId: text(samples[animalIndex]?.sampleId),
      poolGroupId: text(samples[animalIndex]?.poolGroupId)
    }))
  }
}

const buildBasket = (basket, animalDetails = {}) => {
  if (basket !== undefined &&
    (basket === null || typeof basket !== 'object' || Array.isArray(basket))) {
    return { error: BASKET_LOAD_ERROR }
  }

  const sourceItems = basket?.items
  if (sourceItems !== undefined && !Array.isArray(sourceItems)) {
    return { error: BASKET_LOAD_ERROR }
  }

  const items = (sourceItems ?? []).map((item, index) =>
    buildBasketItem(item, index, animalDetails))

  if (items.some((item) => !item)) {
    return { error: BASKET_LOAD_ERROR }
  }

  const itemCount = items.reduce((total, item) => total + item.quantity, 0)
  const subtotalPence = items.reduce(
    (total, item) => total + (item.pricePence * item.quantity),
    0
  )
  const vatPence = Math.round(subtotalPence * vatRate)

  return {
    items,
    itemCount,
    subtotal: formatPrice(subtotalPence),
    vat: formatPrice(vatPence),
    total: formatPrice(subtotalPence + vatPence)
  }
}

const getBasketData = (formData) => formData.basket === undefined
  ? { items: formData.chooseTests?.tests ?? [] }
  : formData.basket

const getSavedBasketItems = (formData) => formData.basket === undefined
  ? formData.chooseTests?.tests ?? []
  : formData.basket?.items ?? []

const updateBasketItems = (formData, items) => {
  const updatedFormData = {
    ...formData,
    chooseTests: {
      ...formData.chooseTests,
      tests: items
    }
  }
  delete updatedFormData.basket
  return updatedFormData
}

const getSelectedSampleType = (payload, item) => {
  const fieldName = `sampleType${item.index}`
  if (Object.hasOwn(payload, fieldName)) {
    return text(payload[fieldName])
  }

  return item.selectedSampleType
}

const getSelectedIsSOP = (payload, item) => {
  const fieldName = `isSOP${item.index}`
  if (Object.hasOwn(payload, fieldName)) {
    return payload[fieldName] === 'true'
  }

  return item.isSOP
}

const getPoolGroupId = (selectedSampleType, payload, fieldName, existingPoolGroupId) => {
  if (!selectedSampleType?.isPooled) {
    return ''
  }
  if (Object.hasOwn(payload, fieldName)) {
    return text(payload[fieldName])
  }
  return existingPoolGroupId
}

const renderPage = async (request, h, submissionFormState, {
  errors = [],
  saveError,
  submittedAnswers = {}
} = {}) => {
  const clientSummaryResult = await loadClientSummary(
    submissionFormState,
    request,
    'Error loading client summary:'
  )
  const formData = submissionFormState.formData || {}
  const basketResult = buildBasket(
    getBasketData(formData),
    formData.animalDetails || {}
  )
  if (!basketResult.error) {
    basketResult.items = basketResult.items.map((item) => {
      const selectedType = getSelectedSampleType(submittedAnswers, item)
      const selectedSampleType = item.sampleTypes.find(({ value }) => value === selectedType)
      return {
        ...item,
        selectedSampleType: selectedType,
        isSOP: getSelectedIsSOP(submittedAnswers, item),
        selectedSampleTypeName: selectedSampleType?.label,
        hasPooledSampleType: selectedSampleType?.isPooled || false,
        error: errors.find(({ itemIndex }) => itemIndex === item.index)?.text
      }
    })
  }
  const view = h.view('submission-basket.njk', {
    submissionFormState,
    ...clientSummaryResult,
    addMoreTestsUrl: getAddMoreTestsUrl(request),
    basket: basketResult,
    basketError: basketResult.error,
    errors,
    saveError
  })

  if (clientSummaryResult.clientSummaryError || basketResult.error || saveError) {
    return view.code(BAD_GATEWAY_STATUS)
  }

  if (errors.length) {
    return view.code(BAD_REQUEST_STATUS)
  }

  return view
}

const persistBasket = async (request, submissionFormStateKey, submissionFormState, formData, h, redirectTo, options = {}) => {
  const saved = await persistSubmissionDraft(
    request,
    submissionFormStateKey,
    'basket',
    formData
  )

  if (!saved) {
    return renderPage(request, h, submissionFormState, { ...options, saveError: DRAFT_SAVE_ERROR })
  }

  return h.redirect(`/${redirectTo}`)
}

const removeBasketItem = async (request, h, submissionFormStateKey, submissionFormState, productId) => {
  const formData = submissionFormState.formData || {}
  const currentItems = getSavedBasketItems(formData)
  const remainingItems = currentItems.filter((item) =>
    String(item.productId) !== productId)

  if (remainingItems.length === currentItems.length) {
    return renderPage(request, h, submissionFormState, {
      errors: [{ text: 'Select a test that is in your basket to remove it.' }]
    })
  }

  const updatedFormData = updateBasketItems(formData, remainingItems)
  return persistBasket(
    request,
    submissionFormStateKey,
    submissionFormState,
    updatedFormData,
    h,
    pageName
  )
}

const buildUpdatedItems = (basketItems, formItems, payload) => {
  const errors = []
  const items = basketItems.map((item) => {
    const sampleType = getSelectedSampleType(payload, item)
    const selectedSampleType = item.sampleTypes.find(({ value }) => value === sampleType)
    const isRequired = item.sampleTypes.length > 1
    const isValid = item.sampleTypes.some(({ value }) => value === sampleType)

    if (isRequired && !isValid) {
      errors.push({
        text: `Product ${item.code} is in basket but no sample type is selected`,
        href: `#sampleType-${item.index}`,
        itemIndex: item.index
      })
      return formItems[item.index]
    }

    const formItem = formItems[item.index]
    const samples = item.animals.map((animal) => {
      const sampleIdKey = `sampleId${item.index}_${animal.index}`
      const poolGroupIdKey = `poolGroupId${item.index}_${animal.index}`
      return {
        sampleId: Object.hasOwn(payload, sampleIdKey)
          ? text(payload[sampleIdKey])
          : animal.sampleId,
        poolGroupId: getPoolGroupId(
          selectedSampleType,
          payload,
          poolGroupIdKey,
          animal.poolGroupId
        )
      }
    })
    const savedItem = { ...formItem, samples }
    if (item.supportsPairedSerology) {
      savedItem.isFOP = true
      savedItem.isSOP = getSelectedIsSOP(payload, item)
    }
    delete savedItem.sampleType
    return item.sampleTypes.length
      ? { ...savedItem, sampleType }
      : savedItem
  })

  return { items, errors }
}

const continueBasket = async (request, h, submissionFormStateKey, submissionFormState, basket) => {
  if (!basket.items.length) {
    return renderPage(request, h, submissionFormState, {
      errors: [{ text: 'Add at least one test to your basket before continuing.' }]
    })
  }

  const formData = submissionFormState.formData || {}
  const formItems = getSavedBasketItems(formData)
  const { items, errors } = buildUpdatedItems(
    basket.items,
    formItems,
    request.payload || {}
  )
  const options = { errors, submittedAnswers: request.payload || {} }
  if (errors.length) {
    return renderPage(request, h, submissionFormState, options)
  }

  const updatedFormData = updateBasketItems(formData, items)
  return persistBasket(
    request,
    submissionFormStateKey,
    submissionFormState,
    updatedFormData,
    h,
    nextPageName,
    options
  )
}

const handleBasketPost = async (request, h, submissionFormStateKey) => {
  const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
  const formData = submissionFormState.formData || {}
  const basket = buildBasket(
    getBasketData(formData),
    formData.animalDetails || {}
  )
  if (basket.error) {
    return renderPage(request, h, submissionFormState)
  }

  const action = text(request.payload?.action)
  const removeProductId = text(request.payload?.removeProductId) ||
    (action === 'remove' ? text(request.payload?.productId) : '')
  if (removeProductId) {
    return removeBasketItem(
      request,
      h,
      submissionFormStateKey,
      submissionFormState,
      removeProductId
    )
  }

  if (action === 'continue') {
    return continueBasket(
      request,
      h,
      submissionFormStateKey,
      submissionFormState,
      basket
    )
  }

  return renderPage(request, h, submissionFormState, {
    errors: [{ text: 'Choose an action to update your basket.' }],
    submittedAnswers: request.payload || {}
  })
}

const submissionBasket = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: `/${pageName}`,
      handler: (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
        return renderPage(request, h, submissionFormState)
      }
    },
    {
      method: 'POST',
      path: `/${pageName}`,
      handler: (request, h) => handleBasketPost(request, h, submissionFormStateKey)
    }
  ])
}

export default submissionBasket
