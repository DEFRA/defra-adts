import { ADMIN_USER } from '../adminAccess.js'

const NO_CONTENT = 204
const CATEGORY_BY_STATUS = {
  400: 'validation_error',
  404: 'not_found',
  409: 'conflict',
  503: 'dependency_unavailable'
}

const baseUrl = () => `${process.env.BACKEND_SERVICE_URL}/admin/lookups`

const readBody = async (response) => {
  if (response.status === NO_CONTENT) {
    return {}
  }
  try {
    return (await response.json()) || {}
  } catch {
    return {}
  }
}

const send = async (url, { method = 'GET', body } = {}) => {
  const headers = { 'x-admin-user': ADMIN_USER }
  if (body !== undefined) {
    headers['content-type'] = 'application/json'
  }

  const response = await fetch(url, {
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
    category: data.category || CATEGORY_BY_STATUS[response.status] || 'unexpected',
    errors: data.errors || [],
    dependants: data.dependants
  }
}

export const getLookupPage = (type, { page = 1, search = '', pageSize = 50 } = {}) => {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (search) {
    query.set('search', search)
  }
  return send(`${baseUrl()}/${encodeURIComponent(type)}?${query}`)
}

export const getAllSpecies = () => getLookupPage('species', { pageSize: 'all' })

export const createLookupItems = (type, items) =>
  send(`${baseUrl()}/${encodeURIComponent(type)}/items`, { method: 'POST', body: { items } })

export const updateLookupItems = (type, items) =>
  send(`${baseUrl()}/${encodeURIComponent(type)}/items`, { method: 'PUT', body: { items } })

export const deleteLookupItem = (type, { code, speciesCode, version }) => {
  const query = new URLSearchParams({ code, version: String(version) })
  if (speciesCode) {
    query.set('speciesCode', speciesCode)
  }
  return send(`${baseUrl()}/${encodeURIComponent(type)}/items?${query}`, { method: 'DELETE' })
}
