import { accountRequest, request } from './authApi'
import type { User } from './authApi'
import type { Difficulty } from './gameBoard'

const numberFormat = new Intl.NumberFormat('fr-CA')

export const soloResultSavedEvent = 'findtwins-solo-result-saved'

export function formatVictoryDuration(durationMs: number) {
  return `${numberFormat.format(durationMs / 1000)}\u00a0s`
}

export type SoloVictory = {
  difficulty: Difficulty
  score: number
  durationMs: number
}

export type LeaderboardEntry = {
  nickname: string
  score: number
  durationMs: number
  recordedAt: string
}

export async function loadLeaderboard(
  difficulty: Difficulty,
  signal: AbortSignal,
): Promise<LeaderboardEntry[]> {
  const response = await request(
    `/leaderboard?difficulty=${difficulty}`,
    { signal },
    'Impossible de charger le classement.',
  )
  const entries: unknown = await response.json()
  if (
    !Array.isArray(entries) ||
    !entries.every(
      (entry) =>
        entry &&
        typeof entry.nickname === 'string' &&
        Number.isFinite(entry.score) &&
        Number.isInteger(entry.durationMs) &&
        typeof entry.recordedAt === 'string' &&
        Number.isFinite(Date.parse(entry.recordedAt)),
    )
  )
    throw new Error('Le classement reçu est invalide.')
  return entries
}

export async function saveSoloVictory(
  user: User,
  result: SoloVictory,
  gameId: string,
) {
  await accountRequest(
    '/me/solo-results',
    user,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...result, gameId }),
    },
    'Impossible d’enregistrer le résultat.',
  )
  window.dispatchEvent(new Event(soloResultSavedEvent))
}

export async function deleteSoloResults(user: User) {
  await accountRequest(
    '/me/solo-results',
    user,
    { method: 'DELETE' },
    'Impossible de retirer les résultats.',
  )
}
