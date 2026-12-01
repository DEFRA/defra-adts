export const getProducts = async ({ filter, species }) => {
  const query = new URLSearchParams({ filter })
  if (species) {
    query.set('species', species)
  }

  const backendBaseUrl = process.env.BACKEND_SERVICE_URL
  const response = await fetch(`${backendBaseUrl}/v1/products?${query}`)

  if (!response.ok) {
    throw new Error(`Product search failed with status ${response.status}`)
  }

  const products = await response.json()
  if (!Array.isArray(products) || products.some((product) =>
    !product || typeof product.productId !== 'string' || !product.productId)) {
    throw new TypeError('Product search returned an invalid response')
  }

  return products
}
