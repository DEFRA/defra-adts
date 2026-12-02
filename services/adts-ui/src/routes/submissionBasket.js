import {
  BAD_GATEWAY_STATUS,
  BAD_REQUEST_STATUS,
  loadClientSummary
} from './submissionViewHelpers.js'
import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'

const pageName = 'submission-05-basket'
const nextPageName = 'submission-06-delivery-address'
const vatRate = 0.2
const BASKET_LOAD_ERROR = 'The selected tests could not be loaded. Return to Choose tests and try again.'
const text = (value) => (typeof value === 'string' ? value.trim() : '')
const formatPrice = (pence) => new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP'
}).format(pence / 100)

const isValidPrice = (price) =>
  typeof price === 'number' && Number.isFinite(price) && price >= 0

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

    return { value: String(value), label: text(label) }
  })
}

const getBasketItemDetails = (item) => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return undefined
  }

  const productId = item.productId === undefined ? '' : String(item.productId)
  const name = text(item.name)
  const code = text(item.testCode) || productId

  if (!productId || !name || !code || !isValidPrice(item.price)) {
    return undefined
  }

  return { productId, name, code }
}

const buildBasketItem = (item, index) => {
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

  return {
    ...details,
    index,
    sampleTypes,
    selectedSampleType: selectedType,
    selectedSampleTypeName: sampleTypes.find(({ value }) => value === selectedType)?.label,
    price: formatPrice(pricePence),
    pricePence
  }
}

const buildBasket = (basket) => {
  if (basket !== undefined &&
    (basket === null || typeof basket !== 'object' || Array.isArray(basket))) {
    return { error: BASKET_LOAD_ERROR }
  }

  const sourceItems = basket?.items
  if (sourceItems !== undefined && !Array.isArray(sourceItems)) {
    return { error: BASKET_LOAD_ERROR }
  }

  const items = (sourceItems ?? []).map(buildBasketItem)

  if (items.some((item) => !item)) {
    return { error: BASKET_LOAD_ERROR }
  }

  const subtotalPence = items.reduce((total, item) => total + item.pricePence, 0)
  const vatPence = Math.round(subtotalPence * vatRate)

  return {
    items,
    itemCount: items.length,
    subtotal: formatPrice(subtotalPence),
    vat: formatPrice(vatPence),
    total: formatPrice(subtotalPence + vatPence)
  }
}

const getSelectedSampleType = (payload, item) => {
  const fieldName = `sampleType${item.index}`
  if (Object.hasOwn(payload, fieldName)) {
    return text(payload[fieldName])
  }

  return item.selectedSampleType
}

const renderPage = async (h, submissionFormState, {
  errors = [],
  saveError,
  submittedSampleTypes = {}
} = {}) => {
  const clientSummaryResult = await loadClientSummary(
    submissionFormState,
    'Error loading client summary:'
  )
  const basketResult = buildBasket(submissionFormState.formData?.basket)
  if (!basketResult.error) {
    basketResult.items = basketResult.items.map((item) => {
      const selectedType = getSelectedSampleType(submittedSampleTypes, item)
      return {
        ...item,
        selectedSampleType: selectedType,
        selectedSampleTypeName: item.sampleTypes.find(({ value }) => value === selectedType)?.label,
        error: errors.find(({ itemIndex }) => itemIndex === item.index)?.text
      }
    })
  }
  const view = h.view('submission-basket.njk', {
    submissionFormState,
    ...clientSummaryResult,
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
    return renderPage(h, submissionFormState, { ...options, saveError: DRAFT_SAVE_ERROR })
  }

  return h.redirect(`/${redirectTo}`)
}

const removeBasketItem = async (request, h, submissionFormStateKey, submissionFormState, productId) => {
  const formData = submissionFormState.formData || {}
  const currentItems = formData.basket?.items ?? []
  const remainingItems = currentItems.filter((item) =>
    String(item.productId) !== productId)

  if (remainingItems.length === currentItems.length) {
    return renderPage(h, submissionFormState, {
      errors: [{ text: 'Select a test that is in your basket to remove it.' }]
    })
  }

  const updatedFormData = {
    ...formData,
    basket: { ...formData.basket, items: remainingItems }
  }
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

    const savedItem = { ...formItems[item.index] }
    delete savedItem.sampleType
    return item.sampleTypes.length
      ? { ...savedItem, sampleType }
      : savedItem
  })

  return { items, errors }
}

const continueBasket = async (request, h, submissionFormStateKey, submissionFormState, basket) => {
  if (!basket.items.length) {
    return renderPage(h, submissionFormState, {
      errors: [{ text: 'Add at least one test to your basket before continuing.' }]
    })
  }

  const formData = submissionFormState.formData || {}
  const { items, errors } = buildUpdatedItems(
    basket.items,
    formData.basket.items,
    request.payload || {}
  )
  const options = { errors, submittedSampleTypes: request.payload || {} }
  if (errors.length) {
    return renderPage(h, submissionFormState, options)
  }

  const updatedFormData = {
    ...formData,
    basket: { ...formData.basket, items }
  }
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
  const basket = buildBasket(formData.basket)
  if (basket.error) {
    return renderPage(h, submissionFormState)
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

  return renderPage(h, submissionFormState, {
    errors: [{ text: 'Choose an action to update your basket.' }],
    submittedSampleTypes: request.payload || {}
  })
}

const submissionBasket = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: `/${pageName}`,
      handler: (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
        return renderPage(h, submissionFormState)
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
