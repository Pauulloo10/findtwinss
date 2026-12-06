import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createApp } from '../src/app.js'
import { createAuthRouter } from '../src/auth.js'
import { applyMigrations } from '../src/migrations.js'

const connectionString = process.env.TEST_DATABASE_URL

describe.skipIf(!connectionString)('authentification avec PostgreSQL', () => {
  const schema = `test_auth_${randomUUID().replaceAll('-', '')}`
  const account = {
    email: 'Lune@example.test',
    password: 'Une-phrase-secrete!',
    nickname: 'Lune',
  }
  const admin = new Pool({ connectionString })
  const database = new Pool({
    connectionString,
    options: `-c search_path=${schema}`,
  })
  let server: Server
  let base: string

  beforeAll(async () => {
    await admin.query(`CREATE SCHEMA ${schema}`)
    await applyMigrations(database)
    await applyMigrations(database)
    server = createApp(
      async () => {},
      undefined,
      createAuthRouter(database, { secure: true }),
    ).listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    if (server)
      await new Promise<void>((resolve) => server.close(() => resolve()))
    await database.end()
    try {
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
    } finally {
      await admin.end()
    }
  })

  function sessionHeaders(cookie: string) {
    const hash = (value: string) =>
      createHash('sha256').update(value).digest('hex')
    return {
      Cookie: cookie,
      'X-FindTwins-Session': hash(hash(cookie.split('=')[1])),
    }
  }

  function post(path: string, body?: object, cookie?: string, origin = base) {
    return fetch(`${base}/api${path}`, {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        ...(cookie && sessionHeaders(cookie)),
      },
      body: JSON.stringify(body),
    })
  }

  function me(cookie?: string) {
    return fetch(`${base}/api/me`, {
      headers: cookie ? { Cookie: cookie } : undefined,
    })
  }

  test('refuse une autre origine et les formulaires invalides', async () => {
    expect(
      (
        await post(
          '/auth/register',
          account,
          undefined,
          'https://autre.example',
        )
      ).status,
    ).toBe(403)
    expect(
      (await post('/auth/register', { ...account, password: 'court' })).status,
    ).toBe(400)
    expect((await me()).status).toBe(401)
  })

  test('inscrit un compte unique et hache son mot de passe', async () => {
    const responses = await Promise.all([
      post('/auth/register', account),
      post('/auth/register', { ...account, email: 'LUNE@EXAMPLE.TEST' }),
    ])
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409])
    const created = responses.find(({ status }) => status === 201)!
    const user = await created.json()
    expect(user).toEqual({
      id: expect.any(String),
      email: 'lune@example.test',
      nickname: 'Lune',
    })
    expect(created.headers.get('Set-Cookie')).toBeNull()
    const stored = await database.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE email = $1',
      ['lune@example.test'],
    )
    expect(stored.rows).toHaveLength(1)
    expect(stored.rows[0].password_hash).toMatch(/^\$argon2id\$/)
  })

  test('retrouve la session et la détruit à la déconnexion', async () => {
    const secondAccount = {
      ...account,
      email: 'mars@example.test',
      nickname: 'Mars',
    }
    expect((await post('/auth/register', secondAccount)).status).toBe(201)
    expect(
      (
        await post('/auth/login', {
          ...secondAccount,
          password: 'mot-de-passe-incorrect',
        })
      ).status,
    ).toBe(401)
    const loggedIn = await post('/auth/login', secondAccount)
    expect(loggedIn.status).toBe(200)
    const cookie = loggedIn.headers.get('Set-Cookie')!
    expect(cookie).toMatch(/HttpOnly/)
    expect(cookie).toMatch(/SameSite=Lax/)
    expect(cookie).toMatch(/Secure/)
    const [token] = cookie.split(';')

    const session = await database.query<{ token_hash: string }>(
      'SELECT token_hash FROM sessions',
    )
    expect(session.rows[0].token_hash).toMatch(/^[a-f0-9]{64}$/)
    expect(token).not.toContain(session.rows[0].token_hash)
    const profile = await me(token)
    expect(profile.status).toBe(200)
    expect(profile.headers.get('Cache-Control')).toBe('no-store')
    expect(await profile.json()).toMatchObject({
      email: secondAccount.email,
      nickname: secondAccount.nickname,
    })

    const loggedOut = await post('/auth/logout', undefined, token)
    expect(loggedOut.status).toBe(204)
    expect(loggedOut.headers.get('Set-Cookie')).toMatch(/findtwins_session=;/)
    expect((await me(token)).status).toBe(401)
    expect((await database.query('SELECT 1 FROM sessions')).rowCount).toBe(0)
  })

  test('retrouve le profil et les préférences propres au compte après reconnexion', async () => {
    function preferences(cookie?: string) {
      return fetch(`${base}/api/me/preferences`, {
        headers: cookie ? { Cookie: cookie } : undefined,
      })
    }

    function patch(path: string, body: object, cookie?: string, origin = base) {
      return fetch(`${base}/api/me${path}`, {
        method: 'PATCH',
        headers: {
          Origin: origin,
          'Content-Type': 'application/json',
          ...(cookie && sessionHeaders(cookie)),
        },
        body: JSON.stringify(body),
      })
    }

    async function login(email: string) {
      const response = await post('/auth/login', { ...account, email })
      expect(response.status).toBe(200)
      return response.headers.get('Set-Cookie')!.split(';')[0]
    }

    const defaults = { mode: 'solo', difficulty: 'moyen', soundsEnabled: true }
    const firstEmail = 'lune-preferences@example.test'
    const secondEmail = 'mars-preferences@example.test'
    for (const email of [firstEmail, secondEmail]) {
      expect((await post('/auth/register', { ...account, email })).status).toBe(
        201,
      )
    }
    const token = await login(firstEmail)
    const otherToken = await login(secondEmail)
    expect((await preferences()).status).toBe(401)
    expect((await patch('/preferences', { mode: 'duel' })).status).toBe(401)
    expect(await (await preferences(token)).json()).toEqual(defaults)
    expect((await patch('', { nickname: 'x' }, token)).status).toBe(400)
    expect(
      (await patch('/preferences', { soundsEnabled: 'false' }, token)).status,
    ).toBe(400)
    expect(
      (
        await patch(
          '/preferences',
          { mode: 'duel' },
          token,
          'https://autre.example',
        )
      ).status,
    ).toBe(403)

    const profile = await patch('', { nickname: '  Nouvelle Lune  ' }, token)
    expect(profile.status).toBe(200)
    expect(await profile.json()).toMatchObject({ nickname: 'Nouvelle Lune' })

    const saved = await patch(
      '/preferences',
      { mode: 'duel', difficulty: 'facile' },
      token,
    )
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual({
      ...defaults,
      mode: 'duel',
      difficulty: 'facile',
    })
    const muted = await patch('/preferences', { soundsEnabled: false }, token)
    expect(await muted.json()).toEqual({
      mode: 'duel',
      difficulty: 'facile',
      soundsEnabled: false,
    })
    expect(await (await preferences(otherToken)).json()).toEqual(defaults)

    expect((await post('/auth/logout', undefined, token)).status).toBe(204)
    const nextToken = await login(firstEmail)
    expect(await (await me(nextToken)).json()).toMatchObject({
      nickname: 'Nouvelle Lune',
    })
    expect(await (await preferences(nextToken)).json()).toEqual({
      mode: 'duel',
      difficulty: 'facile',
      soundsEnabled: false,
    })
  })

  test('classe les victoires par niveau et retire uniquement les résultats de la session', async () => {
    async function connect(nickname: string) {
      const player = { ...account, nickname, email: `${nickname}@example.test` }
      expect((await post('/auth/register', player)).status).toBe(201)
      const login = await post('/auth/login', player)
      expect(login.status).toBe(200)
      return login.headers.get('Set-Cookie')!.split(';')[0]
    }

    function remove(cookie?: string) {
      return fetch(`${base}/api/me/solo-results`, {
        method: 'DELETE',
        headers: { Origin: base, ...(cookie && sessionHeaders(cookie)) },
      })
    }

    async function leaderboard(level: string) {
      const response = await fetch(
        `${base}/api/leaderboard?difficulty=${level}`,
      )
      expect(response.status).toBe(200)
      return response.json()
    }

    const moon = await connect('Satellite')
    const sun = await connect('Etoile')
    const game = {
      gameId: randomUUID(),
      difficulty: 'facile',
      score: 1000,
      durationMs: 30000,
    }
    const submit = (result: object, cookie?: string, origin = base) =>
      post('/me/solo-results', result, cookie, origin)

    expect((await submit(game)).status).toBe(401)
    expect((await remove()).status).toBe(401)
    expect((await submit(game, moon, 'https://autre.example')).status).toBe(403)
    expect(
      (await fetch(`${base}/api/leaderboard?difficulty=inconnu`)).status,
    ).toBe(400)
    for (const invalid of [
      { ...game, gameId: 'invalide' },
      { ...game, score: 4000 },
      { ...game, score: 1000.5 },
      { ...game, durationMs: 90001 },
      { ...game, durationMs: -1 },
    ]) {
      expect((await submit(invalid, moon)).status).toBe(400)
    }
    const duplicates = await Promise.all([
      submit(game, moon),
      submit(game, moon),
    ])
    expect(duplicates.map((response) => response.status)).toEqual([204, 204])
    expect((await submit({ ...game, score: 1100 }, moon)).status).toBe(204)
    expect(await leaderboard('facile')).toEqual([
      {
        nickname: 'Satellite',
        score: 1000,
        durationMs: 30000,
        recordedAt: expect.any(String),
      },
    ])

    const faster = { ...game, gameId: randomUUID(), durationMs: 20000 }
    expect((await submit(faster, sun)).status).toBe(204)
    expect((await submit(game, sun)).status).toBe(204)
    await database.query(
      `UPDATE solo_results SET recorded_at = '2000-01-01T00:00:00Z'
      WHERE game_id = $1 AND user_id = (SELECT id FROM users WHERE nickname = $2)`,
      [game.gameId, 'Etoile'],
    )

    const best = {
      ...game,
      gameId: randomUUID(),
      score: 1200,
      durationMs: 40000,
    }
    expect((await submit(best, moon)).status).toBe(204)
    for (let index = 0; index < 10; index++) {
      expect(
        (await submit({ ...game, gameId: randomUUID(), score: 900 }, sun))
          .status,
      ).toBe(204)
    }
    const rename = await fetch(`${base}/api/me`, {
      method: 'PATCH',
      headers: {
        ...sessionHeaders(moon),
        Origin: base,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ nickname: 'Nouvelle Lune' }),
    })
    expect(rename.status).toBe(200)

    const results = await leaderboard('facile')
    expect(results).toHaveLength(10)
    expect(results.slice(0, 4)).toMatchObject([
      { nickname: 'Nouvelle Lune', score: 1200, durationMs: 40000 },
      { nickname: 'Etoile', score: 1000, durationMs: 20000 },
      {
        nickname: 'Etoile',
        score: 1000,
        durationMs: 30000,
        recordedAt: '2000-01-01T00:00:00.000Z',
      },
      { nickname: 'Nouvelle Lune', score: 1000, durationMs: 30000 },
    ])

    const medium = {
      gameId: randomUUID(),
      difficulty: 'moyen',
      score: 4177.5,
      durationMs: 2500,
    }
    expect((await submit(medium, moon)).status).toBe(204)
    expect(await leaderboard('moyen')).toMatchObject([{ score: 4177.5 }])
    const switchedSession = await fetch(`${base}/api/me/solo-results`, {
      method: 'DELETE',
      headers: { ...sessionHeaders(moon), Cookie: sun, Origin: base },
    })
    expect(switchedSession.status).toBe(409)
    expect(await leaderboard('facile')).toEqual(results)
    expect(await leaderboard('moyen')).toHaveLength(1)
    expect((await remove(moon)).status).toBe(204)
    expect(await leaderboard('moyen')).toEqual([])
    expect(await leaderboard('facile')).toEqual(
      Array.from({ length: 10 }, () =>
        expect.objectContaining({ nickname: 'Etoile' }),
      ),
    )
  })
})
