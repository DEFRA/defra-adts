import { constants } from 'node:http2'
import { createLimsMappingRecord, getLimsMappingForCiId } from '../data/ciLimsMapping.js'

export const createPvsIdHandler = (getDynamoClient) => async (request, h) => {
  let mapping
  try {
    mapping = await getLimsMappingForCiId(getDynamoClient(), request.auth.credentials.subject)
  } catch (error) {
    console.error('Error retrieving CI-to-LIMS mapping:', error.message)
    return h.response({ error: 'Unable to retrieve LIMS ID mapping' })
      .code(constants.HTTP_STATUS_BAD_GATEWAY)
  }

  if (!mapping.recordFound) {
    const { subject, organisationId, firstName, lastName } = request.auth.credentials
    try {
      await createLimsMappingRecord(getDynamoClient(), {
        ciId: subject,
        organisationId,
        firstName,
        lastName
      })
    } catch (error) {
      console.error('Error creating CI-to-LIMS mapping record:', error.message)
      return h.response({ error: 'Unable to create LIMS ID mapping' })
        .code(constants.HTTP_STATUS_BAD_GATEWAY)
    }
  }

  if (!mapping.limsId) {
    return h.response({ error: 'No LIMS practice is associated with this account' })
      .code(constants.HTTP_STATUS_FORBIDDEN)
  }

  return h.response({ pvsId: mapping.limsId })
}
