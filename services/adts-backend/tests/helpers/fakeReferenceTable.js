const keyOf = (item) => `${item.PK}|${item.SK}`

const conditionHolds = (current, operation) => {
  const expression = operation.ConditionExpression
  if (!expression) {
    return true
  }
  if (expression.startsWith('attribute_not_exists(PK)')) {
    return current === undefined
  }
  if (current === undefined) {
    return false
  }

  const expected = operation.ExpressionAttributeValues[':version']
  const actual = current.version
  return actual === undefined ? expected === 0 : actual === expected
}

const cancelled = (reasons) => Object.assign(new Error('Transaction cancelled'), {
  name: 'TransactionCanceledException',
  CancellationReasons: reasons
})

// In-memory stand-in for the reference data table covering the commands the admin lookup code uses.
export const createFakeTable = (seed = []) => {
  const rows = new Map(seed.map((item) => [keyOf(item), structuredClone(item)]))
  const sent = []
  const state = { failure: undefined }

  const query = ({ input }) => {
    let items = [...rows.values()]
    if (input.IndexName === 'ByCode') {
      items = items.filter((item) => item.GSI1PK === input.ExpressionAttributeValues[':pk'] &&
        item.GSI1SK === input.ExpressionAttributeValues[':sk'])
    } else {
      items = items.filter((item) => item.PK === input.ExpressionAttributeValues[':pk'])
        .sort((a, b) => a.SK.localeCompare(b.SK))
    }
    if (input.FilterExpression) {
      items = items.filter((item) => item.speciesCode === input.ExpressionAttributeValues[':speciesCode'])
    }
    return input.Select === 'COUNT' ? { Count: items.length } : { Items: structuredClone(items) }
  }

  const transact = ({ input }) => {
    const operations = input.TransactItems
    const reasons = operations.map((operation) => {
      const body = operation.Put ?? operation.Delete
      const key = operation.Put ? keyOf(body.Item) : keyOf(body.Key)
      return conditionHolds(rows.get(key), body) ? { Code: 'None' } : { Code: 'ConditionalCheckFailed' }
    })
    if (reasons.some(({ Code }) => Code !== 'None')) {
      throw cancelled(reasons)
    }
    operations.forEach((operation) => {
      if (operation.Put) {
        rows.set(keyOf(operation.Put.Item), structuredClone(operation.Put.Item))
      } else {
        rows.delete(keyOf(operation.Delete.Key))
      }
    })
    return {}
  }

  const remove = ({ input }) => {
    if (!conditionHolds(rows.get(keyOf(input.Key)), input)) {
      throw Object.assign(new Error('condition failed'), { name: 'ConditionalCheckFailedException' })
    }
    rows.delete(keyOf(input.Key))
    return {}
  }

  const handlers = { QueryCommand: query, TransactWriteCommand: transact, DeleteCommand: remove }

  return {
    rows,
    sent,
    state,
    docClient: {
      send: async (command) => {
        sent.push(command)
        if (state.failure) {
          throw state.failure
        }
        return handlers[command.constructor.name](command)
      }
    }
  }
}

export const referenceItem = (type, { code, index, speciesCode, version, ...rest }) => {
  const speciesPart = speciesCode ? `${speciesCode}#` : ''
  return {
    PK: `REF#${type}`,
    SK: `ORDER#${String(index).padStart(4, '0')}#${speciesPart}${code}`,
    type,
    code,
    ...(speciesCode && { speciesCode }),
    index,
    ...(version !== undefined && { version }),
    GSI1PK: `CODE#${type}`,
    GSI1SK: code,
    ...rest
  }
}
