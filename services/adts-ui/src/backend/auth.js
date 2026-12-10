export const getBackendHeaders = (request) => {
  const session = request.server.app.getAuthSession(request)

  if (!session.token && request.server.app.authMode === 'live') {
    throw new Error('Authenticated access token is missing')
  }

  return session.token ? { Authorization: `Bearer ${session.token}` } : {}
}

export const fetchFromBackend = (
  url,
  request,
  additionalHeaders = {},
  requestOptions = {}
) => {
  const headers = {
    ...getBackendHeaders(request),
    ...additionalHeaders,
    ...requestOptions.headers
  }
  if (Object.keys(headers).length || Object.keys(requestOptions).length) {
    return fetch(url, { ...requestOptions, headers })
  }

  return fetch(url)
}
