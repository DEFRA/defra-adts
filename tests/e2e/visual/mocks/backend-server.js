import { createServer } from 'node:http'
import {
  visualAnimalDetails,
  visualClients,
  visualCounties,
  visualDeliveryAddresses,
  visualDraft,
  visualProducts,
  visualSpecies,
  visualSubmissions
} from '../fixtures/submissions.js'

const port = Number(process.env.PORT ?? 3201)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new RangeError(`PORT must be a valid TCP port (received: ${process.env.PORT})`)
}

const server = createServer((request, response) => {
  const requestUrl = new URL(request.url || '/', 'http://127.0.0.1')

  if (request.method === 'POST' && requestUrl.pathname === '/drafts') {
    request.resume()
    request.on('end', () => {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ draftId: visualDraft.draftId }))
    })
    return
  }

  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' })
    response.end()
    return
  }

  if (requestUrl.pathname === '/health') {
    response.writeHead(200, { 'Content-Type': 'text/plain' })
    response.end('ok')
    return
  }

  if (requestUrl.pathname === `/drafts/${visualDraft.draftId}`) {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(visualDraft))
    return
  }

  if (requestUrl.pathname === '/GetClients' || requestUrl.pathname === '/GetCounties') {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(requestUrl.pathname === '/GetClients' ? visualClients : visualCounties))
    return
  }

  if (requestUrl.pathname === '/GetAnimalDetails') {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(visualAnimalDetails))
    return
  }

  if (requestUrl.pathname === '/GetSpecies') {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(visualSpecies))
    return
  }

  if (requestUrl.pathname === `/v1/drafts/${visualDraft.draftId}/delivery-addresses`) {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(visualDeliveryAddresses))
    return
  }

  if (requestUrl.pathname === '/v1/products') {
    const filter = requestUrl.searchParams.get('filter')?.trim().toLowerCase() || ''
    const products = visualProducts.filter((product) =>
      !filter ||
      product.productId.toLowerCase().includes(filter) ||
      product.name.toLowerCase().includes(filter) ||
      product.searchTerms.some((term) => term.toLowerCase().includes(filter))
    )
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(products))
    return
  }

  if (requestUrl.pathname !== '/submissions') {
    response.writeHead(404)
    response.end()
    return
  }

  const client = requestUrl.searchParams.get('client')?.trim().toLowerCase() || ''
  const clinician = requestUrl.searchParams.get('clinician')?.trim().toLowerCase() || ''
  const status = requestUrl.searchParams.get('status')?.toLowerCase() || ''
  const results = visualSubmissions.filter((item) => {
    const matchesClient = item.client.toLowerCase().includes(client)
    const matchesClinician = item.clinician.toLowerCase().includes(clinician)
    const matchesStatus = !status ||
      status === 'show_all' ||
      (status === 'samples_overdue'
        ? item.samplesOverdue
        : item.statuses.some((itemStatus) =>
            itemStatus.toLowerCase().replaceAll(' ', '_') === status ||
            (status === 'tests_complete' && itemStatus.toLowerCase() === 'all tests complete'))
      )

    return matchesClient && matchesClinician && matchesStatus
  })

  response.writeHead(200, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify({ results, totalCount: results.length }))
})

server.listen(port, '127.0.0.1')
