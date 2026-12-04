import menu from './menu.js'
import edit from './edit.js'
import create from './create.js'
import remove from './delete.js'

export default function registerLookupRoutes (server) {
  menu(server)
  edit(server)
  create(server)
  remove(server)
}
