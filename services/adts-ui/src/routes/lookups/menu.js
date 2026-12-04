import { lookupDefinitions } from '../../lookups/definitions.js'

export default function registerMenuRoutes (server) {
  server.route([
    {
      method: 'GET',
      path: '/crud',
      handler: (_request, h) => h.redirect('/crud/')
    },
    {
      method: 'GET',
      path: '/crud/',
      handler: (_request, h) => h.view('lookups/menu.njk', {
        pageTitle: 'Lookups Management',
        lookups: lookupDefinitions
      })
    }
  ])
}
