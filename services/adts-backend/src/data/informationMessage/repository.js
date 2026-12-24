import { GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb'
import { referenceDataTable } from '../dynamo.js'
import { MESSAGE_TYPES } from './validation.js'

export class ConflictError extends Error {
  constructor () {
    super('Write condition failed')
    this.name = 'ConflictError'
  }
}

const KEY = { PK: 'REF#INFORMATION_MESSAGE', SK: 'ID#1' }
const INITIAL_INDEX = 1

const toMessage = (item) => ({
  title: item.title ?? '',
  content: item.description ?? '',
  messageType: MESSAGE_TYPES.includes(item.type) ? item.type : null,
  displayOnLoginPage: typeof item.isDisabled === 'boolean' ? !item.isDisabled : true,
  isDisabledStored: typeof item.isDisabled === 'boolean'
})

export const getMessage = async (docClient) => {
  const { Item } = await docClient.send(new GetCommand({ TableName: referenceDataTable(), Key: KEY }))
  return Item ? toMessage(Item) : undefined
}

const isConditionFailure = (error) => error?.name === 'ConditionalCheckFailedException'

export const createMessage = async (docClient, { title, content, messageType, displayOnLoginPage }, now) => {
  try {
    await docClient.send(new PutCommand({
      TableName: referenceDataTable(),
      Item: {
        ...KEY,
        type: messageType,
        title,
        description: content,
        isDisabled: !displayOnLoginPage,
        index: INITIAL_INDEX,
        created_at: now,
        updated_at: now
      },
      ConditionExpression: 'attribute_not_exists(PK)'
    }))
  } catch (error) {
    throw isConditionFailure(error) ? new ConflictError() : error
  }
}

// Only the edited attributes are written, so index and created_at are preserved.
export const updateMessage = async (docClient, { title, content, messageType, displayOnLoginPage }, now) => {
  try {
    await docClient.send(new UpdateCommand({
      TableName: referenceDataTable(),
      Key: KEY,
      UpdateExpression: 'SET #title = :title, description = :description, #type = :type, isDisabled = :isDisabled, updated_at = :updatedAt',
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeNames: { '#title': 'title', '#type': 'type' },
      ExpressionAttributeValues: {
        ':title': title,
        ':description': content,
        ':type': messageType,
        ':isDisabled': !displayOnLoginPage,
        ':updatedAt': now
      }
    }))
  } catch (error) {
    throw isConditionFailure(error) ? new ConflictError() : error
  }
}
