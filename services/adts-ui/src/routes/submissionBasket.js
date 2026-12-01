import {
  BAD_GATEWAY_STATUS,
  BAD_REQUEST_STATUS,
  loadClientSummary
} from './submissionViewHelpers.js'
import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'

const pageName = 'submission-05-basket'
const nextPageName = 'submission-06-delivery-address'
const vatRate = 0.2
const text = (value) => (typeof value === 'string' ? value.trim() : '')
const formatPrice = (pence) => new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP'
}).format(pence / 100)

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

const buildBasket = (basket) => {
  if (basket !== undefined &&
    (basket === null || typeof basket !== 'object' || Array.isArray(basket))) {
    return { error: 'The selected tests could not be loaded. Return to Choose tests and try again.' }
  }

  const sourceItems = basket?.items
  if (sourceItems !== undefined && !Array.isArray(sourceItems)) {
    return { error: 'The selected tests could not be loaded. Return to Choose tests and try again.' }
  }

  const items = (sourceItems ?? []).map((item, index) => {
    const productId = item?.productId === undefined ? '' : String(item.productId)
    const name = text(item?.name)
    const code = text(item?.testCode) || productId
    const price = item?.price
    const sampleTypes = normalizeSampleTypes(item ?? {})

    if (!productId || !name || !code || typeof price !== 'number' ||
      !Number.isFinite(price) || price < 0 || !sampleTypes ||
      sampleTypes.some((sampleType) => !sampleType)) {
      return undefined
    }

    const selectedSampleType = sampleTypes.length === 1
      ? sampleTypes[0].value
      : text(item.sampleType)
    const pricePence = Math.round(price * 100)
    return {
      productId,
      name,
      code,
      index,
      sampleTypes,
      selectedSampleType,
      selectedSampleTypeName: sampleTypes.find(({ value }) => value === selectedSampleType)?.label,
      price: formatPrice(pricePence),
      pricePence
    }
  })

  if (items.some((item) => !item)) {
    return { error: 'The selected tests could not be loaded. Return to Choose tests and try again.' }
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
      const submittedSampleType = text(submittedSampleTypes[`sampleType${item.index}`])
      const selectedSampleType = submittedSampleType || item.selectedSampleType
      return {
        ...item,
        selectedSampleType,
        selectedSampleTypeName: item.sampleTypes.find(({ value }) => value === selectedSampleType)?.label,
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
      handler: async (request, h) => {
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
          const productId = removeProductId
          const remainingItems = (formData.basket?.items ?? []).filter((item) =>
            String(item.productId) !== productId)

          if (!productId || remainingItems.length === basket.items.length) {
            return renderPage(h, submissionFormState, {
              errors: [{ text: 'Select a test that is in your basket to remove it.' }]
            })
          }

          const updatedFormData = {
            ...formData,
            basket: {
              ...formData.basket,
              items: remainingItems
            }
          }
          const saved = await persistSubmissionDraft(
            request,
            submissionFormStateKey,
            'basket',
            updatedFormData
          )

          if (!saved) {
            return renderPage(h, submissionFormState, { saveError: DRAFT_SAVE_ERROR })
          }

          return h.redirect(`/${pageName}`)
        }

        if (action === 'continue') {
          if (!basket.items.length) {
            return renderPage(h, submissionFormState, {
              errors: [{ text: 'Add at least one test to your basket before continuing.' }]
            })
          }

          const errors = []
          const updatedItems = basket.items.map((item) => {
            const selectedSampleType = text(request.payload?.[`sampleType${item.index}`]) ||
              item.selectedSampleType

            if (item.sampleTypes.length > 1 &&
              !item.sampleTypes.some(({ value }) => value === selectedSampleType)) {
              const errorText = `Product ${item.code} is in basket but no sample type is selected`
              errors.push({
                text: errorText,
                href: `#sampleType-${item.index}`,
                itemIndex: item.index
              })
              return item
            }

            const savedItem = { ...formData.basket.items[item.index] }
            delete savedItem.sampleType
            return item.sampleTypes.length
              ? { ...savedItem, sampleType: selectedSampleType }
              : savedItem
          })

          if (errors.length) {
            return renderPage(h, submissionFormState, {
              errors,
              submittedSampleTypes: request.payload || {}
            })
          }

          const updatedFormData = {
            ...formData,
            basket: { ...formData.basket, items: updatedItems }
          }
          const saved = await persistSubmissionDraft(
            request,
            submissionFormStateKey,
            'basket',
            updatedFormData
          )
          if (!saved) {
            return renderPage(h, submissionFormState, {
              saveError: DRAFT_SAVE_ERROR,
              submittedSampleTypes: request.payload || {}
            })
          }

          return h.redirect(`/${nextPageName}`)
        }

        return renderPage(h, submissionFormState, {
          errors: [{ text: 'Choose an action to update your basket.' }],
          submittedSampleTypes: request.payload || {}
        })
      }
    }
  ])
}

export default submissionBasket
