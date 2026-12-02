export const getBackendHeaders = (request) => {
  const session = request.server.app.getAuthSession(request)

  if (!session.token && request.server.app.authMode === 'live') {
    throw new Error('Authenticated access token is missing')
  }

  return session.token ? { Authorization: `Bearer ${session.token}` } : {}
}

export const fetchFromBackend = (url, request, additionalHeaders = {}, options = {}) => {
  const headers = {
    ...options.headers,
    ...getBackendHeaders(request),
    ...additionalHeaders
  }
  const fetchOptions = { ...options }
  if (Object.keys(headers).length) {
    fetchOptions.headers = headers
  }
  return Object.keys(fetchOptions).length
    ? fetch(url, fetchOptions)
    : fetch(url)
}
