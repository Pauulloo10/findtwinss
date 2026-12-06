import { difficulties } from './gameBoard'
import type { Difficulty } from './gameBoard'

export const nicknameLimit = 24

export type GameMode = 'solo' | 'duel'

export type GamePreferences = {
  mode: GameMode
  difficulty: Difficulty
  soundsEnabled: boolean
}

export const defaultGamePreferences: GamePreferences = {
  mode: 'solo',
  difficulty: 'moyen',
  soundsEnabled: true,
}

type PlayerNames = readonly [string, string]

export type GameConfiguration =
  | { mode: 'solo'; difficulty: Difficulty }
  | { mode: 'duel'; difficulty: Difficulty; players: PlayerNames }

export function getPlayerNames(
  first: string,
  second: string,
): PlayerNames | null {
  const players = [first.trim(), second.trim()] as const

  if (players.some((name) => name.length === 0 || name.length > nicknameLimit))
    return null
  if (players[0].toLowerCase() === players[1].toLowerCase()) return null

  return players
}

export function readGameConfiguration(
  value: unknown,
): GameConfiguration | null {
  if (
    !value ||
    typeof value !== 'object' ||
    !('mode' in value) ||
    !('difficulty' in value)
  ) {
    return null
  }

  if (
    typeof value.difficulty !== 'string' ||
    !Object.hasOwn(difficulties, value.difficulty)
  ) {
    return null
  }

  const difficulty = value.difficulty as Difficulty
  if (value.mode === 'solo') return { mode: 'solo', difficulty }

  if (
    value.mode !== 'duel' ||
    !('players' in value) ||
    !Array.isArray(value.players)
  )
    return null

  const [first, second] = value.players
  if (
    value.players.length !== 2 ||
    typeof first !== 'string' ||
    typeof second !== 'string'
  ) {
    return null
  }

  const players = getPlayerNames(first, second)
  return players ? { mode: 'duel', difficulty, players } : null
}
