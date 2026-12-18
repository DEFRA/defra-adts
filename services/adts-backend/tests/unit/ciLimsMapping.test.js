import { afterEach, describe, expect, jest, test } from '@jest/globals'
import { createLimsMappingRecord, getLimsIdForCiId, getLimsMappingForCiId } from '../../src/data/ciLimsMapping.js'

describe('CI-to-LIMS mapping', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('looks up the authenticated CI ID in the mapping table', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({ Item: { limsId: 'PVS001' } }) }

    await expect(getLimsIdForCiId(docClient, 'ci-user-123')).resolves.toBe('PVS001')
    expect(docClient.send.mock.calls[0][0].input).toEqual({
      TableName: 'adts-ci-lims-mapping',
      Key: { PK: 'ci-user-123' }
    })
  })

  test('returns undefined when the authenticated CI ID has no mapping', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({}) }

    await expect(getLimsIdForCiId(docClient, 'ci-user-unknown')).resolves.toBeUndefined()
  })

  test('distinguishes a missing record from a record without a LIMS ID', async () => {
    const missing = { send: jest.fn().mockResolvedValue({}) }
    const noLimsId = { send: jest.fn().mockResolvedValue({ Item: { PK: 'ci-user-123' } }) }

    await expect(getLimsMappingForCiId(missing, 'ci-user-123')).resolves.toEqual({
      recordFound: false,
      limsId: undefined
    })
    await expect(getLimsMappingForCiId(noLimsId, 'ci-user-123')).resolves.toEqual({
      recordFound: true,
      limsId: undefined
    })
  })

  test('rejects missing CI IDs instead of querying a shared mapping', async () => {
    const docClient = { send: jest.fn() }

    await expect(getLimsIdForCiId(docClient, '')).rejects.toThrow(
      'Authenticated CI ID is required to resolve the LIMS ID'
    )
    expect(docClient.send).not.toHaveBeenCalled()
  })

  test('creates a mapping record with an empty LIMS ID only if none exists', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({}) }

    await createLimsMappingRecord(docClient, {
      ciId: 'ci-user-123',
      organisationId: 'org-1',
      firstName: 'Ada',
      lastName: 'Lovelace'
    })

    expect(docClient.send.mock.calls[0][0].input).toEqual({
      TableName: 'adts-ci-lims-mapping',
      Item: {
        PK: 'ci-user-123',
        ciID: 'ci-user-123',
        organisationId: 'org-1',
        firstName: 'Ada',
        lastName: 'Lovelace',
        limsId: ''
      },
      ConditionExpression: 'attribute_not_exists(PK)'
    })
  })

  test('ignores a concurrent create but rethrows other errors', async () => {
    const conflict = Object.assign(new Error('exists'), { name: 'ConditionalCheckFailedException' })
    const record = { ciId: 'a', organisationId: 'o', firstName: 'f', lastName: 'l' }

    await expect(createLimsMappingRecord({ send: jest.fn().mockRejectedValue(conflict) }, record))
      .resolves.toBeUndefined()
    await expect(createLimsMappingRecord({ send: jest.fn().mockRejectedValue(new Error('boom')) }, record))
      .rejects.toThrow('boom')
  })
})
