import Joi from 'joi'
import { constants } from 'node:http2'
import { resolvePvsId } from '../handlers/pvs-id.js'

const draftIdSchema = Joi.object({
  draftId: Joi.string().trim().min(1).required()
})

const saveDraftSchema = Joi.object().unknown(true)

const forwardDraftRequest = async (h, path, options = {}) => {
  let response
  try {
    response = await fetch(`${process.env.SUBMISSIONS_SERVICE_URL}/${path}`, options)
  } catch (error) {
    console.error('Error contacting submissions service:', error.message)
    return h.response({ error: 'Unable to reach submissions service' })
      .code(constants.HTTP_STATUS_BAD_GATEWAY)
  }

  if (response.status === constants.HTTP_STATUS_NO_CONTENT) {
    return h.response().code(response.status)
  }

  let payload
  try {
    payload = await response.json()
  } catch (error) {
    console.error('Invalid submissions service response:', error.message)
    return h.response({ error: 'Invalid response from submissions service' })
      .code(constants.HTTP_STATUS_BAD_GATEWAY)
  }

  return h.response(payload).code(response.status)
}

const createDraftHandler = (getDynamoClient) => async (request, h) => {
  const mapping = await resolvePvsId(request, h, getDynamoClient)
  if ('response' in mapping) {
    return mapping.response
  }

  const query = new URLSearchParams({ pvsId: mapping.pvsId })
  return forwardDraftRequest(
    h,
    `v1/drafts/${encodeURIComponent(request.params.draftId)}?${query}`
  )
}

const deliveryAddressesHandler = (getDynamoClient) => async (request, h) => {
  const mapping = await resolvePvsId(request, h, getDynamoClient)
  if ('response' in mapping) {
    return mapping.response
  }

  const query = new URLSearchParams({ pvsId: mapping.pvsId })
  return forwardDraftRequest(
    h,
    `v1/drafts/${encodeURIComponent(request.params.draftId)}/delivery-addresses?${query}`
  )
}

const saveDraftHandler = (getDynamoClient) => async (request, h) => {
  const mapping = await resolvePvsId(request, h, getDynamoClient)
  if ('response' in mapping) {
    return mapping.response
  }

  const draftId = typeof request.payload.draftSubmissionId === 'string'
    ? request.payload.draftSubmissionId.trim()
    : ''
  const method = draftId ? 'PUT' : 'POST'
  const path = draftId
    ? `v1/drafts/${encodeURIComponent(draftId)}`
    : 'v1/drafts'
  const payload = { ...request.payload, pvsId: mapping.pvsId }

  return forwardDraftRequest(h, path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
}

const cancelDraftHandler = (getDynamoClient) => async (request, h) => {
  const mapping = await resolvePvsId(request, h, getDynamoClient)
  if ('response' in mapping) {
    return mapping.response
  }

  const clinician = request.auth.credentials.name || request.auth.credentials.subject
  return forwardDraftRequest(h, 'v1/cancellation-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pvsId: mapping.pvsId,
      draftId: request.params.draftId,
      clinician
    })
  })
}

const registerDraftRoutes = (server, getDynamoClient) => {
  server.route([
    {
      method: 'GET',
      path: '/drafts/{draftId}',
      options: { validate: { params: draftIdSchema } },
      handler: createDraftHandler(getDynamoClient)
    },
    {
      method: 'GET',
      path: '/v1/drafts/{draftId}/delivery-addresses',
      options: {
        validate: {
          params: draftIdSchema,
          query: Joi.object({}).unknown(false)
        }
      },
      handler: deliveryAddressesHandler(getDynamoClient)
    },
    {
      method: 'POST',
      path: '/drafts',
      options: { validate: { payload: saveDraftSchema } },
      handler: saveDraftHandler(getDynamoClient)
    },
    {
      method: 'DELETE',
      path: '/drafts/{draftId}',
      options: { validate: { params: draftIdSchema } },
      handler: cancelDraftHandler(getDynamoClient)
    }
  ])
}

export default registerDraftRoutes
