import { afterEach, describe, expect, jest, test } from '@jest/globals'
import { getLimsMappingForCiId } from '../../src/data/ciLimsMapping.js'

describe('CI-to-LIMS mapping', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('looks up the authenticated CI ID in the mapping table', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({ Item: { limsId: 'PVS001' } }) }

    await expect(getLimsMappingForCiId(docClient, {
      subject: 'ci-user-123',
      customerId: 'customer-456',
      organisationId: 'organisation-789',
      firstName: 'Alex',
      lastName: 'Morgan'
    })).resolves.toEqual({ status: 'found', limsId: 'PVS001' })
    expect(docClient.send.mock.calls[0][0].input).toEqual({
      TableName: 'adts-ci-lims-mapping',
      Key: { PK: 'ci-user-123' }
    })
  })

  test('creates an empty-LIMS mapping record when none exists', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({}) }
    const identity = {
      subject: 'ci-user-unknown',
      customerId: 'customer-456',
      organisationId: 'organisation-789',
      firstName: 'Alex',
      lastName: 'Morgan'
    }

    await expect(getLimsMappingForCiId(docClient, identity)).resolves.toEqual({
      status: 'created'
    })
    expect(docClient.send.mock.calls[1][0].input).toEqual({
      TableName: 'adts-ci-lims-mapping',
      Item: {
        PK: 'ci-user-unknown',
        ciID: 'customer-456',
        organisationId: 'organisation-789',
        firstName: 'Alex',
        lastName: 'Morgan',
        limsId: ''
      },
      ConditionExpression: 'attribute_not_exists(PK)'
    })
  })

  test('distinguishes a mapping record without a LIMS ID', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({ Item: { PK: 'ci-user-123' } }) }

    await expect(getLimsMappingForCiId(docClient, { subject: 'ci-user-123' })).resolves.toEqual({
      status: 'missing-lims-id'
    })
    expect(docClient.send).toHaveBeenCalledTimes(1)
  })

  test('uses the mapping created by a concurrent lookup instead of overwriting it', async () => {
    const docClient = {
      send: jest.fn()
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(Object.assign(new Error('Conditional check failed'), {
          name: 'ConditionalCheckFailedException'
        }))
        .mockResolvedValueOnce({ Item: { PK: 'ci-user-123', limsId: 'PVS001' } })
    }

    await expect(getLimsMappingForCiId(docClient, {
      subject: 'ci-user-123',
      customerId: 'customer-456',
      organisationId: 'organisation-789',
      firstName: 'Alex',
      lastName: 'Morgan'
    })).resolves.toEqual({ status: 'found', limsId: 'PVS001' })
    expect(docClient.send).toHaveBeenCalledTimes(3)
  })

  test('fails if a concurrent mapping disappears before it can be read', async () => {
    const conditionalError = Object.assign(new Error('Conditional check failed'), {
      name: 'ConditionalCheckFailedException'
    })
    const docClient = {
      send: jest.fn()
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(conditionalError)
        .mockResolvedValueOnce({})
    }

    await expect(getLimsMappingForCiId(docClient, {
      subject: 'ci-user-123',
      customerId: 'customer-456',
      organisationId: 'organisation-789',
      firstName: 'Alex',
      lastName: 'Morgan'
    })).rejects.toBe(conditionalError)
  })

  test('propagates unexpected failures when creating the mapping', async () => {
    const failure = new Error('DynamoDB unavailable')
    const docClient = {
      send: jest.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(failure)
    }

    await expect(getLimsMappingForCiId(docClient, {
      subject: 'ci-user-123',
      customerId: 'customer-456',
      organisationId: 'organisation-789',
      firstName: 'Alex',
      lastName: 'Morgan'
    })).rejects.toBe(failure)
  })

  test('rejects missing CI IDs instead of querying a shared mapping', async () => {
    const docClient = { send: jest.fn() }

    await expect(getLimsMappingForCiId(docClient, { subject: '' })).rejects.toThrow(
      'Authenticated CI ID is required to resolve the LIMS ID'
    )
    expect(docClient.send).not.toHaveBeenCalled()
  })

  test('does not create an incomplete mapping when identity details are missing', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({}) }

    await expect(getLimsMappingForCiId(docClient, { subject: 'ci-user-123' }))
      .rejects.toThrow('Authenticated customer ID is required to create a LIMS mapping')
    expect(docClient.send).toHaveBeenCalledTimes(1)
  })

  test('ignores any limsId supplied on the identity when creating a new mapping record', async () => {
    const docClient = { send: jest.fn().mockResolvedValue({}) }
    const identity = {
      subject: 'ci-user-unknown',
      customerId: 'customer-456',
      organisationId: 'organisation-789',
      firstName: 'Alex',
      lastName: 'Morgan',
      limsId: 'INJECTED-LIMS-ID'
    }

    await expect(getLimsMappingForCiId(docClient, identity)).resolves.toEqual({
      status: 'created'
    })
    expect(docClient.send.mock.calls[1][0].input.Item.limsId).toBe('')
  })
})
