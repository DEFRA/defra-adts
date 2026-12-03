import { afterEach, describe, expect, jest, test } from '@jest/globals'
import { getProducts } from '../../src/backend/products.js'

const originalBackendUrl = process.env.BACKEND_SERVICE_URL
const request = {
  server: {
    app: {
      authMode: 'mock',
      getAuthSession: () => ({ token: undefined })
    }
  }
}

afterEach(() => {
  if (originalBackendUrl === undefined) {
    delete process.env.BACKEND_SERVICE_URL
  } else {
    process.env.BACKEND_SERVICE_URL = originalBackendUrl
  }
  jest.restoreAllMocks()
})

describe('product backend requests', () => {
  test('sends filters and species and returns valid products', async () => {
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    const products = [{ productId: 'TC0033MZN', name: 'Smear test' }]
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(products)))

    await expect(getProducts({ filter: 'smear', species: 'CATTLE' }, request))
      .resolves.toEqual(products)

    expect(globalThis.fetch).toHaveBeenCalledWith(
      'http://localhost:3200/v1/products?filter=smear&species=CATTLE'
    )
  })

  test('reports backend errors and rejects malformed product responses', async () => {
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    const fetch = jest.spyOn(globalThis, 'fetch')

    fetch.mockResolvedValueOnce(new Response('{}', { status: 502 }))
    await expect(getProducts({ filter: 'smear' }, request))
      .rejects.toThrow('Product search failed with status 502')

    fetch.mockResolvedValueOnce(new Response('{}'))
    await expect(getProducts({ filter: 'smear' }, request))
      .rejects.toThrow('Product search returned an invalid response')

    fetch.mockResolvedValueOnce(new Response(JSON.stringify([{ productId: '' }])))
    await expect(getProducts({ filter: 'smear' }, request))
      .rejects.toThrow('Product search returned an invalid response')
  })
})
