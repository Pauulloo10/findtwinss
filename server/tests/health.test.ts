import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { createApp } from '../src/app.js'

const checkDatabase = vi.fn<() => Promise<unknown>>()
const app = createApp(checkDatabase)
let server: ReturnType<typeof app.listen>
let healthUrl: string

beforeAll(async () => {
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  healthUrl = `http://127.0.0.1:${port}/health`
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
})

test('renvoie 200 quand la base répond', async () => {
  checkDatabase.mockResolvedValueOnce(undefined)

  const response = await fetch(healthUrl)

  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  await expect(response.json()).resolves.toEqual({
    status: 'ok',
    database: 'connected',
  })
})

test('renvoie 503 quand la base est indisponible', async () => {
  checkDatabase.mockRejectedValueOnce(
    new Error('Connexion PostgreSQL indisponible'),
  )

  const response = await fetch(healthUrl)

  expect(response.status).toBe(503)
  await expect(response.json()).resolves.toEqual({
    status: 'unavailable',
    database: 'disconnected',
  })
})
