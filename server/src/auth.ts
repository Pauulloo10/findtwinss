import { createHash, randomBytes } from 'node:crypto'
import { hash, verify } from '@node-rs/argon2'
import { parse } from 'cookie'
import express from 'express'
import type { Request, RequestHandler, ErrorRequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { Pool } from 'pg'
import { addSoloResultRoutes } from './soloResults.js'

type User = { id: string; email: string; nickname: string }
type Account = User & { passwordHash: string }
const defaultPreferences = {
  mode: 'solo',
  difficulty: 'moyen',
  soundsEnabled: true,
}

const sessionCookie = 'findtwins_session'
const sessionLifetime = 7 * 24 * 60 * 60 * 1000
const passwordOptions = { memoryCost: 19456, timeCost: 2, parallelism: 1 }
const invalidCredentials = { error: 'Courriel ou mot de passe incorrect.' }

function credentials(body: unknown) {
  if (
    !body ||
    typeof body !== 'object' ||
    !('email' in body) ||
    !('password' in body)
  )
    return null
  if (typeof body.email !== 'string' || typeof body.password !== 'string')
    return null

  const email = body.email.trim().toLowerCase()
  const { password } = body
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return null
  if (password.length === 0 || password.length > 128) return null

  return { email, password }
}

function nicknameFrom(body: unknown) {
  if (
    !body ||
    typeof body !== 'object' ||
    !('nickname' in body) ||
    typeof body.nickname !== 'string'
  )
    return ''
  return body.nickname.trim()
}

function readPreferencePatch(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null

  const { mode, difficulty, soundsEnabled } = body as Record<string, unknown>
  if (mode !== undefined && mode !== 'solo' && mode !== 'duel') return null
  if (
    difficulty !== undefined &&
    difficulty !== 'facile' &&
    difficulty !== 'moyen' &&
    difficulty !== 'difficile'
  )
    return null
  if (soundsEnabled !== undefined && typeof soundsEnabled !== 'boolean')
    return null
  if (
    mode === undefined &&
    difficulty === undefined &&
    soundsEnabled === undefined
  )
    return null

  return { mode, difficulty, soundsEnabled }
}

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function readSessionHash(request: Request) {
  const token = parse(request.headers.cookie ?? '')[sessionCookie]
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? tokenHash(token) : null
}

export function createAuthRouter(
  database: Pool,
  { secure, origin }: { secure: boolean; origin?: string },
) {
  const auth = express.Router()
  const publicOrigin = origin ? new URL(origin).origin : undefined
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
  } as const
  const requireOrigin: RequestHandler = (request, response, next) => {
    const expected =
      publicOrigin ?? `${request.protocol}://${request.get('host')}`
    if (request.get('origin') !== expected) {
      response
        .status(403)
        .json({ error: 'Cette requête doit provenir de FindTwins.' })
      return
    }
    next()
  }
  const limitAttempts = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Trop de tentatives. Réessaie dans quelques minutes.' },
  })

  auth.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store')
    next()
  })

  auth.post(
    '/auth/register',
    requireOrigin,
    limitAttempts,
    express.json({ limit: '8kb' }),
    async (request, response) => {
      const input = credentials(request.body)
      const nickname = nicknameFrom(request.body)
      if (
        !input ||
        input.password.length < 12 ||
        nickname.length < 2 ||
        nickname.length > 24
      ) {
        response.status(400).json({
          error:
            'Entre un courriel valide, un pseudonyme de 2 à 24 caractères et un mot de passe de 12 à 128 caractères.',
        })
        return
      }

      const {
        rows: [user],
      } = await database.query<User>(
        `INSERT INTO users (email, nickname, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING RETURNING id::text, email, nickname`,
        [input.email, nickname, await hash(input.password, passwordOptions)],
      )
      if (!user) {
        response
          .status(409)
          .json({ error: 'Ce courriel est déjà associé à un compte.' })
        return
      }
      response.status(201).json(user)
    },
  )

  auth.post(
    '/auth/login',
    requireOrigin,
    limitAttempts,
    express.json({ limit: '8kb' }),
    async (request, response) => {
      const input = credentials(request.body)
      if (!input) {
        response.status(401).json(invalidCredentials)
        return
      }

      const {
        rows: [account],
      } = await database.query<Account>(
        'SELECT id::text, email, nickname, password_hash AS "passwordHash" FROM users WHERE email = $1',
        [input.email],
      )
      if (!account) await hash(input.password, passwordOptions)
      if (!account || !(await verify(account.passwordHash, input.password))) {
        response.status(401).json(invalidCredentials)
        return
      }

      const token = randomBytes(32).toString('base64url')
      await database.query(
        `WITH removed AS (DELETE FROM sessions WHERE expires_at <= now() OR token_hash = $4)
       INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
        [
          tokenHash(token),
          account.id,
          new Date(Date.now() + sessionLifetime),
          readSessionHash(request),
        ],
      )
      response.cookie(sessionCookie, token, {
        ...cookieOptions,
        maxAge: sessionLifetime,
      })
      response.json({
        id: account.id,
        email: account.email,
        nickname: account.nickname,
        sessionVersion: tokenHash(tokenHash(token)),
      })
    },
  )

  auth.use('/me', async (request, response, next) => {
    const session = readSessionHash(request)
    if (!session) {
      response
        .status(401)
        .json({ error: 'Connecte-toi pour accéder à ton compte.' })
      return
    }

    const {
      rows: [user],
    } = await database.query<User>(
      `SELECT u.id::text, u.email, u.nickname FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [session],
    )
    if (!user) {
      response
        .clearCookie(sessionCookie, cookieOptions)
        .status(401)
        .json({ error: 'Ta session a expiré.' })
      return
    }
    const sessionVersion = tokenHash(session)
    if (
      ((request.method !== 'GET' && request.method !== 'HEAD') ||
        request.get('X-FindTwins-Session') !== undefined) &&
      request.get('X-FindTwins-Session') !== sessionVersion
    ) {
      response.status(409).json({
        error: 'La session a changé. Réessaie depuis le compte affiché.',
      })
      return
    }
    response.locals.user = { ...user, sessionVersion }
    next()
  })

  auth.get('/me', (_request, response) => {
    response.json(response.locals.user as User)
  })

  auth.patch(
    '/me',
    requireOrigin,
    express.json({ limit: '8kb' }),
    async (request, response) => {
      const nickname = nicknameFrom(request.body)
      if (nickname.length < 2 || nickname.length > 24) {
        response
          .status(400)
          .json({ error: 'Entre un pseudonyme de 2 à 24 caractères.' })
        return
      }

      const { id } = response.locals.user as User
      const {
        rows: [user],
      } = await database.query<User>(
        'UPDATE users SET nickname = $2 WHERE id = $1 RETURNING id::text, email, nickname',
        [id, nickname],
      )
      if (!user) {
        response
          .status(401)
          .json({ error: 'Connecte-toi pour accéder à ton compte.' })
        return
      }
      response.json({
        ...user,
        sessionVersion: response.locals.user.sessionVersion,
      })
    },
  )

  auth.get('/me/preferences', async (_request, response) => {
    const { id } = response.locals.user as User
    const {
      rows: [preferences],
    } = await database.query<typeof defaultPreferences>(
      'SELECT mode, difficulty, sounds_enabled AS "soundsEnabled" FROM preferences WHERE user_id = $1',
      [id],
    )
    response.json(preferences ?? defaultPreferences)
  })

  auth.patch(
    '/me/preferences',
    requireOrigin,
    express.json({ limit: '8kb' }),
    async (request, response) => {
      const patch = readPreferencePatch(request.body)
      if (!patch) {
        response
          .status(400)
          .json({ error: 'Ces préférences de jeu sont invalides.' })
        return
      }

      const { id } = response.locals.user as User
      const {
        rows: [preferences],
      } = await database.query<typeof defaultPreferences>(
        `INSERT INTO preferences (user_id, mode, difficulty, sounds_enabled)
       VALUES ($1, COALESCE($2::text, $5), COALESCE($3::text, $6), COALESCE($4::boolean, $7))
       ON CONFLICT (user_id) DO UPDATE SET
         mode = COALESCE($2, preferences.mode),
         difficulty = COALESCE($3, preferences.difficulty),
         sounds_enabled = COALESCE($4, preferences.sounds_enabled)
       RETURNING mode, difficulty, sounds_enabled AS "soundsEnabled"`,
        [
          id,
          patch.mode ?? null,
          patch.difficulty ?? null,
          patch.soundsEnabled ?? null,
          defaultPreferences.mode,
          defaultPreferences.difficulty,
          defaultPreferences.soundsEnabled,
        ],
      )
      response.json(preferences)
    },
  )

  auth.post('/auth/logout', requireOrigin, async (request, response) => {
    const session = readSessionHash(request)
    if (session && request.get('X-FindTwins-Session') !== tokenHash(session)) {
      response.status(409).json({
        error: 'La session a changé. Réessaie depuis le compte affiché.',
      })
      return
    }
    if (session)
      await database.query('DELETE FROM sessions WHERE token_hash = $1', [
        session,
      ])

    response.clearCookie(sessionCookie, cookieOptions).sendStatus(204)
  })

  addSoloResultRoutes(auth, database, requireOrigin)

  const handleError: ErrorRequestHandler = (
    error: unknown,
    _request,
    response,
    next,
  ) => {
    if (response.headersSent) {
      next(error)
      return
    }

    if (error instanceof SyntaxError) {
      response.status(400).json({ error: 'Le formulaire envoyé est invalide.' })
      return
    }
    if (
      error &&
      typeof error === 'object' &&
      'status' in error &&
      error.status === 413
    ) {
      response
        .status(413)
        .json({ error: 'Le formulaire envoyé est trop volumineux.' })
      return
    }
    console.error(
      'Erreur dans l’API FindTwins :',
      error instanceof Error ? error.message : error,
    )
    response
      .status(503)
      .json({ error: 'Le serveur est momentanément indisponible.' })
  }
  auth.use(handleError)

  return auth
}
