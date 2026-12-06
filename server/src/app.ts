import { extname } from 'node:path'
import express from 'express'
import type { Router } from 'express'

export function createApp(
  checkDatabase: () => Promise<unknown>,
  clientDirectory?: string,
  auth?: Router,
) {
  const app = express()

  app.get('/health', async (_request, response) => {
    response.set('Cache-Control', 'no-store')

    try {
      await checkDatabase()
    } catch {
      response
        .status(503)
        .json({ status: 'unavailable', database: 'disconnected' })
      return
    }

    response.json({ status: 'ok', database: 'connected' })
  })

  if (auth) app.use('/api', auth)

  if (clientDirectory) {
    app.use(express.static(clientDirectory, { index: false }))

    app.get('/{*path}', (request, response, next) => {
      const path = request.path
      const isReservedPath = /^\/(api|assets)(\/|$)/i.test(path)

      if (isReservedPath || extname(path) || !request.accepts('html')) {
        next()
        return
      }

      response.sendFile('index.html', { root: clientDirectory })
    })
  }

  return app
}
