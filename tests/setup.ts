import { api, serveClient } from '../server/app.js'
import { Store } from '../server/store.js'
import { once } from 'node:events'

export default async function setup() {
  const store = new Store(':memory:', '2027-01-11')
  const app = api(store)
  serveClient(app)
  const server = app.listen(4317, '127.0.0.1')
  await once(server, 'listening')
  return () => {
    server.close()
    store.db.close()
  }
}
