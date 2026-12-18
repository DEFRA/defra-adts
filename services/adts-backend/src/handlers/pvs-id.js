import { constants } from 'node:http2'
import { getLimsIdForCiId } from '../data/ciLimsMapping.js'

export const resolvePvsId = async (request, h, getDynamoClient) => {
  try {
    const pvsId = await getLimsIdForCiId(
      getDynamoClient(),
      request.auth.credentials.subject
    )
    if (pvsId) {
      return { pvsId }
    }

    return {
      response: h.response({ error: 'No LIMS practice is associated with this account' })
        .code(constants.HTTP_STATUS_FORBIDDEN)
    }
  } catch (error) {
    console.error('Error retrieving CI-to-LIMS mapping:', error.message)
    return {
      response: h.response({ error: 'Unable to retrieve LIMS ID mapping' })
        .code(constants.HTTP_STATUS_BAD_GATEWAY)
    }
  }
}

export const createPvsIdHandler = (getDynamoClient) => async (request, h) => {
  const mapping = await resolvePvsId(request, h, getDynamoClient)
  if ('response' in mapping) {
    return mapping.response
  }
  return h.response({ pvsId: mapping.pvsId })
}
