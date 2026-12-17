import { constants } from 'node:http2'
import { ADMIN_USER } from '../adminAccess.js'
import { fetchFromBackend } from './auth.js'

const NOT_FOUND = 404
const CATEGORY_BY_STATUS = {
  400: 'validation_error',
  404: 'not_found',
  409: 'conflict',
  503: 'dependency_unavailable'
}

const url = () => `${process.env.BACKEND_SERVICE_URL}/admin/information-message`

const readBody = async (response) => {
  try {
    return (await response.json()) || {}
  } catch {
    return {}
  }
}

const send = async ({ method = 'GET', body } = {}) => {
  const headers = { 'x-admin-user': ADMIN_USER }
  if (body !== undefined) {
    headers['content-type'] = 'application/json'
  }

  const response = await fetch(url(), {
    method,
    headers,
    ...(body !== undefined && { body: JSON.stringify(body) })
  })
  const data = await readBody(response)

  if (response.ok) {
    return { ok: true, status: response.status, data }
  }

  return {
    ok: false,
    status: response.status,
    notFound: response.status === NOT_FOUND,
    category: data.category || CATEGORY_BY_STATUS[response.status] || 'unexpected',
    errors: data.errors || []
  }
}

export const getInformationMessage = () => send()

export const saveInformationMessage = (values) => send({ method: 'PUT', body: values })

// The message shown on the home page, or null when none is enabled. Failures never block the page.
export const getHomePageMessage = async (request) => {
  try {
    const response = await fetchFromBackend(`${process.env.BACKEND_SERVICE_URL}/information-message`, request)
    if (response.status !== constants.HTTP_STATUS_OK) {
      return null
    }

    const { title, content, messageType } = await response.json()
    return title && content && ['Information', 'Error'].includes(messageType) ? { title, content, messageType } : null
  } catch (error) {
    console.error('Unable to load the information message: %s', error.message)
    return null
  }
}
