import { describe, expect, jest, test } from '@jest/globals'
import { createPvsIdHandler } from '../../src/handlers/pvs-id.js'

describe('GET /GetPvsId handler', () => {
  test('creates a mapping from authenticated user claims when none exists', async () => {
    const docClient = {
      send: jest.fn()
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
    }
    const getDynamoClient = jest.fn(() => docClient)
    const response = { code: jest.fn().mockReturnThis() }
    const h = { response: jest.fn(() => response) }
    const handler = createPvsIdHandler(getDynamoClient)

    await handler({
      auth: {
        credentials: {
          subject: 'ci-user-123',
          organisationId: 'org-1',
          firstName: 'Ada',
          lastName: 'Lovelace'
        }
      }
    }, h)

    expect(docClient.send).toHaveBeenCalledTimes(2)
    expect(docClient.send.mock.calls[0][0].input).toEqual({
      TableName: 'adts-ci-lims-mapping',
      Key: { PK: 'ci-user-123' }
    })
    expect(docClient.send.mock.calls[1][0].input).toEqual({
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
    expect(h.response).toHaveBeenCalledWith({
      error: 'No LIMS practice is associated with this account'
    })
    expect(response.code).toHaveBeenCalledWith(403)
  })
})
