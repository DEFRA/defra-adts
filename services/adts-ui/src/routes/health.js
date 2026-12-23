import Joi from 'joi'
import { constants } from 'node:http2'

const health = (server) => {
  server.route([
    {
      method: 'GET',
      path: '/health',
      handler: (_request, h) => {
        return h.response({ status: 'UP' })
      }
    },
    {
      method: 'GET',
      path: '/connection_health/lims',
      handler: async (_request, h) => {
        try {
          const response = await fetch(`${process.env.BACKEND_SERVICE_URL}/connection_health/lims`)
          const body = await response.json().catch(() => ({ status: 'DOWN' }))
          return h.response({ service: 'backend', ...body }).code(response.ok ? constants.HTTP_STATUS_OK : constants.HTTP_STATUS_SERVICE_UNAVAILABLE)
        } catch (error) {
          console.error('Error contacting backend: %s', error.message)
          return h.response({ service: 'backend', status: 'DOWN' }).code(constants.HTTP_STATUS_SERVICE_UNAVAILABLE)
        }
      }
    },
    {
      method: 'GET',
      path: '/connection_health',
      options: {
        validate: {
          query: Joi.object({
            protocol: Joi.string().trim().required(),
            host: Joi.string().trim().required(),
            path: Joi.string().trim().required(),
            port: Joi.string().trim().required()
          }).required()
        }
      },
      handler: async (request, h) => {
        const { protocol, host, path, port } = request.query
        const connectionUrl = `${encodeURIComponent(protocol)}://${encodeURIComponent(host)}:${encodeURIComponent(port)}/${encodeURIComponent(path)}`

        try {
          const response = await fetch(connectionUrl)

          if (!response.ok) {
            throw new Error(`${host} responded with status: ${response.status}`)
          }

          return h.response(await response.json())
        } catch (error) {
          console.error('Error contacting %s server: %s', host, error.message)
          return h.response({ message: `Unable to reach ${host} at this time.` })
        }
      }
    }
  ])
}

export default health
