import express from 'express'
import type { RequestHandler, Router } from 'express'
import type { Pool } from 'pg'

const levels = {
  facile: { pairs: 6, seconds: 90, multiplier: 1 },
  moyen: { pairs: 8, seconds: 120, multiplier: 1.5 },
  difficile: { pairs: 12, seconds: 180, multiplier: 2 },
}

function readDifficulty(value: unknown) {
  return typeof value === 'string' && Object.hasOwn(levels, value)
    ? (value as keyof typeof levels)
    : null
}

function readSoloResult(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null

  const { gameId, difficulty, score, durationMs } = body as Record<
    string,
    unknown
  >
  const level = readDifficulty(difficulty)
  if (
    !level ||
    typeof gameId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      gameId,
    ) ||
    typeof durationMs !== 'number' ||
    !Number.isInteger(durationMs) ||
    typeof score !== 'number'
  )
    return null

  const { pairs, seconds, multiplier } = levels[level]
  if (durationMs < 0 || durationMs > seconds * 1000) return null
  const timeBonus = 5 * (seconds - Math.ceil(durationMs / 1000))
  const maximumPairScore = 100 * pairs + 25 * pairs * (pairs - 1)
  const baseScore = score / multiplier - timeBonus
  if (
    !Number.isInteger(baseScore / 10) ||
    baseScore < 100 ||
    baseScore > maximumPairScore
  )
    return null

  return { gameId, difficulty: level, score, durationMs }
}

export function addSoloResultRoutes(
  router: Router,
  database: Pool,
  requireOrigin: RequestHandler,
) {
  router.get('/leaderboard', async (request, response) => {
    const difficulty = readDifficulty(request.query.difficulty)
    if (!difficulty) {
      response.status(400).json({ error: 'Choisis une difficulté valide.' })
      return
    }

    const { rows } = await database.query(
      `SELECT u.nickname, r.score::float8 AS score, r.duration_ms AS "durationMs",
         r.recorded_at AS "recordedAt"
       FROM solo_results r JOIN users u ON u.id = r.user_id
       WHERE r.difficulty = $1
       ORDER BY r.score DESC, r.duration_ms, r.recorded_at, r.game_id, r.user_id
       LIMIT 10`,
      [difficulty],
    )
    response.json(rows)
  })

  router.post(
    '/me/solo-results',
    requireOrigin,
    express.json({ limit: '8kb' }),
    async (request, response) => {
      const result = readSoloResult(request.body)
      if (!result) {
        response.status(400).json({ error: 'Ce résultat solo est invalide.' })
        return
      }

      await database.query(
        `INSERT INTO solo_results (user_id, game_id, difficulty, score, duration_ms)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, game_id) DO NOTHING`,
        [
          response.locals.user.id,
          result.gameId,
          result.difficulty,
          result.score,
          result.durationMs,
        ],
      )
      response.sendStatus(204)
    },
  )

  router.delete(
    '/me/solo-results',
    requireOrigin,
    async (_request, response) => {
      await database.query('DELETE FROM solo_results WHERE user_id = $1', [
        response.locals.user.id,
      ])
      response.sendStatus(204)
    },
  )
}
