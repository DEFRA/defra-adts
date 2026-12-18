import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { ciLimsMappingTable } from './dynamo.js'

export const getLimsMappingForCiId = async (docClient, ciId) => {
  if (typeof ciId !== 'string' || !ciId.trim()) {
    throw new TypeError('Authenticated CI ID is required to resolve the LIMS ID')
  }

  const { Item } = await docClient.send(new GetCommand({
    TableName: ciLimsMappingTable(),
    Key: { PK: ciId }
  }))
  const limsId = Item?.limsId

  return {
    recordFound: Boolean(Item),
    limsId: typeof limsId === 'string' && limsId.trim() ? limsId : undefined
  }
}

export const getLimsIdForCiId = async (docClient, ciId) =>
  (await getLimsMappingForCiId(docClient, ciId)).limsId

export const createLimsMappingRecord = async (docClient, { ciId, organisationId, firstName, lastName }) => {
  try {
    await docClient.send(new PutCommand({
      TableName: ciLimsMappingTable(),
      Item: {
        PK: ciId,
        ciID: ciId,
        organisationId,
        firstName,
        lastName,
        limsId: ''
      },
      ConditionExpression: 'attribute_not_exists(PK)'
    }))
  } catch (error) {
    // Another request created the record first
    if (error.name !== 'ConditionalCheckFailedException') {
      throw error
    }
  }
}
