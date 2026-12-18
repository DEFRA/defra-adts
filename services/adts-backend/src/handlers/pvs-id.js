import { constants } from 'node:http2'
import { getLimsMappingForCiId } from '../data/ciLimsMapping.js'

export const resolvePvsId = async (request, h, getDynamoClient) => {
  try {
    const mapping = await getLimsMappingForCiId(
      getDynamoClient(),
      request.auth.credentials
    )
    if (mapping.status === 'found') {
      return { pvsId: mapping.limsId }
    }

    return {
      response: h.response({
        code: 'LIMS_ID_NOT_CONFIGURED',
        error: 'The organisation is not associated with a LIMS practice'
      })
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
