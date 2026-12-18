import {
  BAD_GATEWAY_STATUS,
  loadClientSummary,
  safeLoad
} from './submissionViewHelpers.js'
import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'
import { getDeliveryAddresses } from '../backend/deliveryAddresses.js'

const pageName = 'submission-06-delivery-address'
const nextPageName = 'submission-07-review-and-submit'
const deliveryAddressSessionKey = 'submissionDeliveryAddress'
const text = (value) => typeof value === 'string' ? value.trim() : ''
const DELIVERY_ADDRESS_INVALID =
  'The laboratory delivery address could not be displayed. Refresh the page to try again.'

const getSingleAddress = (result) => {
  const address = result?.singleAddress?.address
  if (!address || typeof address !== 'object' || Array.isArray(address)) {
    return undefined
  }

  const addressLines = [address.address1, address.address2, address.address3]
    .map(text)
    .filter(Boolean)
  const phone = text(address.labPhone)
  const email = text(address.labEmail)
  const labId = text(address.labId)

  if (!addressLines.length || !phone || !email || !labId) {
    return undefined
  }

  return {
    labId,
    name: text(address.labName),
    addressLines,
    phone,
    phoneHref: `tel:${phone.replaceAll(/[^\d+]/g, '')}`,
    email,
    savedAddress: {
      labId,
      address1: text(address.address1),
      address2: text(address.address2),
      address3: text(address.address3),
      labPhone: phone,
      labEmail: email
    }
  }
}

const renderPage = async (request, h, submissionFormState, {
  deliveryAddress,
  deliveryAddressError,
  saveError
} = {}) => {
  const clientSummaryResult = await loadClientSummary(
    submissionFormState,
    request,
    'Error loading client summary:'
  )
  const view = h.view('submission-delivery-address.njk', {
    submissionFormState,
    ...clientSummaryResult,
    deliveryAddress,
    deliveryAddressError,
    deliveryAddressErrorMessage: deliveryAddressError
      ? DELIVERY_ADDRESS_INVALID
      : undefined,
    saveError
  })

  if (clientSummaryResult.clientSummaryError || deliveryAddressError || saveError) {
    return view.code(BAD_GATEWAY_STATUS)
  }

  return view
}

const loadDeliveryAddress = async (request, submissionFormState) => {
  const draftId = submissionFormState.draftId
  if (typeof draftId !== 'string' || !draftId.trim()) {
    return { error: new Error('A saved draft is required to retrieve delivery addresses') }
  }

  const result = await safeLoad(
    () => getDeliveryAddresses(draftId, request),
    'Error loading delivery address:'
  )
  if (result.error) {
    return result
  }

  const deliveryAddress = getSingleAddress(result.data)
  if (!deliveryAddress) {
    console.error('Error loading delivery address: LIMS returned an invalid single-lab address')
    return { error: new TypeError('LIMS returned an invalid single-lab address') }
  }

  return { data: deliveryAddress }
}

const getDeliveryAddressPage = async (request, h, submissionFormStateKey) => {
  const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
  request.yar.clear(deliveryAddressSessionKey)
  const deliveryAddressResult = await loadDeliveryAddress(request, submissionFormState)
  if (!deliveryAddressResult.error) {
    request.yar.set(deliveryAddressSessionKey, {
      draftId: submissionFormState.draftId,
      deliveryAddress: deliveryAddressResult.data
    })
  }

  return renderPage(request, h, submissionFormState, {
    deliveryAddress: deliveryAddressResult.data,
    deliveryAddressError: Boolean(deliveryAddressResult.error)
  })
}

const continueFromDeliveryAddress = async (request, h, submissionFormStateKey) => {
  const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
  const confirmedAddress = request.yar.get(deliveryAddressSessionKey)
  if (!confirmedAddress || confirmedAddress.draftId !== submissionFormState.draftId) {
    console.error('Error continuing from delivery address: no confirmed address in the session')
    return renderPage(request, h, submissionFormState, { deliveryAddressError: true })
  }

  const formData = {
    ...(submissionFormState.formData || {}),
    deliveryAddress: confirmedAddress.deliveryAddress.savedAddress
  }
  const saved = await persistSubmissionDraft(
    request,
    submissionFormStateKey,
    'deliveryAddress',
    formData
  )
  if (!saved) {
    return renderPage(request, h, { ...submissionFormState, formData }, {
      deliveryAddress: confirmedAddress.deliveryAddress,
      saveError: DRAFT_SAVE_ERROR
    })
  }

  request.yar.clear(deliveryAddressSessionKey)
  return h.redirect(`/${nextPageName}`)
}

const submissionDeliveryAddress = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: `/${pageName}`,
      handler: (request, h) =>
        getDeliveryAddressPage(request, h, submissionFormStateKey)
    },
    {
      method: 'POST',
      path: `/${pageName}`,
      handler: (request, h) =>
        continueFromDeliveryAddress(request, h, submissionFormStateKey)
    }
  ])
}

export default submissionDeliveryAddress
