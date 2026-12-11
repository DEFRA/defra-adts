import { DeleteCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb'
import { referenceDataTable } from '../dynamo.js'

export class ConflictError extends Error {
  constructor (codes = []) {
    super('Write condition failed')
    this.name = 'ConflictError'
    this.codes = codes
  }
}

const pad = (index) => String(index).padStart(4, '0')

export const partitionKey = (type) => type.partition

export const sortKey = (type, { index, code, speciesCode }) => {
  const speciesPart = type.speciesScoped ? `${speciesCode}#` : ''
  return `ORDER#${pad(index)}#${speciesPart}${code}`
}

export const indexKeys = (type, item) => ({
  GSI1PK: `CODE#${type.key}`,
  GSI1SK: item.code,
  ...(type.nameIndex && {
    GSI2PK: `NAME#${type.key}`,
    GSI2SK: String(item[type.nameField]).toLowerCase()
  })
})

export const buildKeys = (type, item) => ({
  PK: partitionKey(type),
  SK: sortKey(type, item),
  ...indexKeys(type, item)
})

const queryAll = async (docClient, params, startKey) => {
  const result = await docClient.send(new QueryCommand({ ...params, ExclusiveStartKey: startKey }))
  const items = result.Items ?? []
  if (!result.LastEvaluatedKey) {
    return items
  }

  return [...items, ...await queryAll(docClient, params, result.LastEvaluatedKey)]
}

export const listAll = (docClient, type) => queryAll(docClient, {
  TableName: referenceDataTable(),
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': partitionKey(type) }
})

export const findByCode = async (docClient, type, code, speciesCode) => {
  const items = await queryAll(docClient, {
    TableName: referenceDataTable(),
    IndexName: 'ByCode',
    KeyConditionExpression: 'GSI1PK = :pk AND GSI1SK = :sk',
    ExpressionAttributeValues: { ':pk': `CODE#${type.key}`, ':sk': code }
  })

  return items.find((item) => !type.speciesScoped || item.speciesCode === speciesCode)
}

const versionOf = (item) => item.version ?? 0

export const nextIndexes = (existing, count) => {
  const indexes = existing.map((item) => item.index).filter(Number.isInteger)
  const first = indexes.length === 0 ? 0 : Math.max(...indexes) + 1

  return Array.from({ length: count }, (_, offset) => first + offset)
}

// Records written before this feature have no version, which counts as 0.
const conditionFor = (version) => ({
  ConditionExpression: version === 0
    ? 'attribute_not_exists(#version) OR #version = :version'
    : '#version = :version',
  ExpressionAttributeNames: { '#version': 'version' },
  ExpressionAttributeValues: { ':version': version }
})

const sendTransaction = async (docClient, operations) => {
  if (operations.length === 0) {
    return
  }

  try {
    await docClient.send(new TransactWriteCommand({
      TransactItems: operations.map((operation) => Object.fromEntries(Object.entries(operation).filter(([key]) => key !== 'code')))
    }))
  } catch (error) {
    if (error.name !== 'TransactionCanceledException') {
      throw error
    }

    const codes = [...new Set((error.CancellationReasons ?? [])
      .map((reason, position) => reason?.Code === 'ConditionalCheckFailed' ? operations[position]?.code : undefined)
      .filter(Boolean))]
    throw new ConflictError(codes)
  }
}

const auditFields = ({ user, now }) => ({ updatedAt: now, updatedBy: user })

// `rows` are validated: { code, speciesCode?, values }. A blank index is placed after the highest existing one.
export const createItems = async (docClient, type, rows, { user, now, existing }) => {
  const current = existing ?? await listAll(docClient, type)
  const blanks = rows.filter((row) => row.values.index === undefined)
  const generated = nextIndexes(current, blanks.length)
  const table = referenceDataTable()

  const operations = rows.map((row) => {
    const index = row.values.index ?? generated[blanks.indexOf(row)]
    const item = {
      ...row.values,
      type: type.key,
      code: row.code,
      ...(type.speciesScoped && { speciesCode: row.speciesCode }),
      index,
      version: 1,
      ...auditFields({ user, now })
    }

    return {
      code: row.code,
      Put: {
        TableName: table,
        Item: { ...buildKeys(type, item), ...item },
        ConditionExpression: 'attribute_not_exists(PK) AND attribute_not_exists(SK)'
      }
    }
  })

  await sendTransaction(docClient, operations)
  return rows.length
}

const definedValues = (values) => Object.fromEntries(
  Object.entries(values).filter(([, value]) => value !== undefined)
)

const sameValues = (type, existing, values) => type.fields
  .filter(({ name }) => name !== 'speciesCode')
  .every(({ name }) => values[name] === undefined || existing[name] === values[name])

// `changes` are { existing, values }; unchanged rows are skipped. Returns the changed items.
export const updateItems = async (docClient, type, changes, { user, now }) => {
  const table = referenceDataTable()
  const changed = changes.filter(({ existing, values }) => !sameValues(type, existing, values))
  const updated = []

  const operations = changed.flatMap(({ existing, values }) => {
    const item = {
      ...existing,
      ...definedValues(values),
      version: versionOf(existing) + 1,
      ...auditFields({ user, now })
    }
    const condition = conditionFor(versionOf(existing))
    updated.push(item)

    if (item.index !== existing.index) {
      const keys = buildKeys(type, item)
      return [
        { code: item.code, Delete: { TableName: table, Key: { PK: existing.PK, SK: existing.SK }, ...condition } },
        {
          code: item.code,
          Put: {
            TableName: table,
            Item: { ...item, ...keys },
            ConditionExpression: 'attribute_not_exists(PK) AND attribute_not_exists(SK)'
          }
        }
      ]
    }

    return [{
      code: item.code,
      Put: { TableName: table, Item: { ...item, PK: existing.PK, SK: existing.SK, ...indexKeys(type, item) }, ...condition }
    }]
  })

  await sendTransaction(docClient, operations)
  return updated
}

export const deleteItem = async (docClient, existing) => {
  try {
    await docClient.send(new DeleteCommand({
      TableName: referenceDataTable(),
      Key: { PK: existing.PK, SK: existing.SK },
      ...conditionFor(versionOf(existing))
    }))
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') {
      throw new ConflictError([existing.code])
    }
    throw error
  }
}
