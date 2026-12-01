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

const buildBasket = (basket) => {
  if (basket !== undefined &&
    (basket === null || typeof basket !== 'object' || Array.isArray(basket))) {
    return { error: 'The selected tests could not be loaded. Return to Choose tests and try again.' }
  }

  const sourceItems = basket?.items
  if (sourceItems !== undefined && !Array.isArray(sourceItems)) {
    return { error: 'The selected tests could not be loaded. Return to Choose tests and try again.' }
  }

  const items = (sourceItems ?? []).map((item) => {
    const productId = item?.productId === undefined ? '' : String(item.productId)
    const name = text(item?.name)
    const code = text(item?.testCode) || productId
    const price = item?.price

    if (!productId || !name || !code || typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
      return undefined
    }

    const pricePence = Math.round(price * 100)
    return {
      productId,
      name,
      code,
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
  saveError
} = {}) => {
  const clientSummaryResult = await loadClientSummary(
    submissionFormState,
    'Error loading client summary:'
  )
  const basketResult = buildBasket(submissionFormState.formData?.basket)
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
        if (action === 'remove') {
          const productId = text(request.payload?.productId)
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

          const saved = await persistSubmissionDraft(
            request,
            submissionFormStateKey,
            'basket',
            formData
          )
          if (!saved) {
            return renderPage(h, submissionFormState, { saveError: DRAFT_SAVE_ERROR })
          }

          return h.redirect(`/${nextPageName}`)
        }

        return renderPage(h, submissionFormState, {
          errors: [{ text: 'Choose an action to update your basket.' }]
        })
      }
    }
  ])
}

export default submissionBasket
