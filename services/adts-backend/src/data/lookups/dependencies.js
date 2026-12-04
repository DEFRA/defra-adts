import { QueryCommand } from '@aws-sdk/lib-dynamodb'
import { referenceDataTable } from '../dynamo.js'
import { getLookupType } from './definitions.js'

const dependantTypes = ['species_animal_breeds', 'species_animal_purposes']

const countForSpecies = async (docClient, type, speciesCode, startKey) => {
  const result = await docClient.send(new QueryCommand({
    TableName: referenceDataTable(),
    KeyConditionExpression: 'PK = :pk',
    FilterExpression: 'speciesCode = :speciesCode',
    ExpressionAttributeValues: { ':pk': type.partition, ':speciesCode': speciesCode },
    Select: 'COUNT',
    ExclusiveStartKey: startKey
  }))
  const count = result.Count ?? 0

  return result.LastEvaluatedKey
    ? count + await countForSpecies(docClient, type, speciesCode, result.LastEvaluatedKey)
    : count
}

export const countSpeciesDependants = async (docClient, speciesCode) => {
  const counts = await Promise.all(dependantTypes.map((code) =>
    countForSpecies(docClient, getLookupType(code), speciesCode)))

  return Object.fromEntries(dependantTypes.map((code, position) => [code, counts[position]]))
}

export const hasDependants = (dependants) => Object.values(dependants).some((count) => count > 0)
