import { createServer } from 'node:http'
import { visualSubmissions } from '../fixtures/submissions.js'

const port = Number(process.env.PORT)

const server = createServer((request, response) => {
  const requestUrl = new URL(request.url || '/', 'http://127.0.0.1')

  if (request.method !== 'GET') {
    response.writeHead(405)
    response.end()
    return
  }

  if (requestUrl.pathname === '/health') {
    response.writeHead(200, { 'Content-Type': 'text/plain' })
    response.end('ok')
    return
  }

  if (requestUrl.pathname !== '/submissions') {
    response.writeHead(404)
    response.end()
    return
  }

  const clientFilter = requestUrl.searchParams.get('client')?.trim().toLowerCase() || ''
  const results = visualSubmissions.filter((submission) =>
    submission.client.toLowerCase().includes(clientFilter)
  )

  response.writeHead(200, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify({ results, totalCount: results.length }))
})

server.listen(port, '127.0.0.1')
