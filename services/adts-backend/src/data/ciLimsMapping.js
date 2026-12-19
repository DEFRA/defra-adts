import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { ciLimsMappingTable } from './dynamo.js'

const mappingResult = (Item) => {
  const limsId = Item?.limsId

  return typeof limsId === 'string' && limsId.trim()
    ? { status: 'found', limsId }
    : { status: 'missing-lims-id' }
}

const requireIdentityValue = (value, name) => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`Authenticated ${name} is required to create a LIMS mapping`)
  }

  return value.trim()
}

const getMappingItem = async (docClient, tableName, ciId) => {
  const { Item } = await docClient.send(new GetCommand({
    TableName: tableName,
    Key: { PK: ciId }
  }))

  return Item
}

export const getLimsMappingForCiId = async (docClient, identity) => {
  const ciId = identity?.subject
  if (typeof ciId !== 'string' || !ciId.trim()) {
    throw new TypeError('Authenticated CI ID is required to resolve the LIMS ID')
  }

  const tableName = ciLimsMappingTable()
  const Item = await getMappingItem(docClient, tableName, ciId)

  if (!Item) {
    const newItem = {
      PK: ciId,
      ciID: requireIdentityValue(identity.customerId, 'customer ID'),
      organisationId: requireIdentityValue(identity.organisationId, 'organisation ID'),
      firstName: requireIdentityValue(identity.firstName, 'first name'),
      lastName: requireIdentityValue(identity.lastName, 'last name'),
      limsId: ''
    }

    try {
      await docClient.send(new PutCommand({
        TableName: tableName,
        Item: newItem,
        ConditionExpression: 'attribute_not_exists(PK)'
      }))
      return { status: 'created' }
    } catch (error) {
      if (error.name !== 'ConditionalCheckFailedException') {
        throw error
      }

      const existingItem = await getMappingItem(docClient, tableName, ciId)
      if (!existingItem) {
        throw error
      }

      return mappingResult(existingItem)
    }
  }

  return mappingResult(Item)
}
