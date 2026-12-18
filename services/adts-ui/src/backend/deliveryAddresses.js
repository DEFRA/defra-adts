import { fetchFromBackend } from './auth.js'

export const getDeliveryAddresses = async (draftId, request) => {
  const backendBaseUrl = process.env.BACKEND_SERVICE_URL
  const response = await fetchFromBackend(
    `${backendBaseUrl}/v1/drafts/${encodeURIComponent(draftId)}/delivery-addresses`,
    request
  )

  if (!response.ok) {
    throw new Error(`Delivery address lookup failed with status ${response.status}`)
  }

  return response.json()
}
