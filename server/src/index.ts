import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { createAuthRouter } from './auth.js'
import { connectDatabase } from './database.js'

const port = Number(process.env.PORT ?? '3000')

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT doit être un entier entre 1 et 65535.')
}

const database = connectDatabase()
const isProduction = process.env.NODE_ENV === 'production'
const clientDirectory = isProduction
  ? fileURLToPath(new URL('../../client/dist/', import.meta.url))
  : undefined
const auth = createAuthRouter(database, {
  secure: isProduction,
  origin: process.env.APP_ORIGIN ?? process.env.RENDER_EXTERNAL_URL,
})
const app = createApp(() => database.query('SELECT 1'), clientDirectory, auth)

if (process.env.RENDER === 'true') app.set('trust proxy', 1)

app
  .listen({ port, host: isProduction ? '0.0.0.0' : undefined })
  .on('listening', () => {
    console.log(`Serveur FindTwins en écoute sur le port ${port}.`)
  })
