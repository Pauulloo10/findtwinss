import { boardReducer, createBoard, difficulties } from './gameBoard'
import type { Difficulty } from './gameBoard'
import type { GameConfiguration } from './gameConfiguration'

type SoloState = {
  deadline: number
  secondsLeft: number
  score: number
  streak: number
  result: 'won' | 'lost' | null
  breakdown?: { cardPoints: number; timeBonus: number; multiplier: number }
  victoryDurationMs?: number
}

type PlayerIndex = 0 | 1

type DuelState = {
  activePlayer: PlayerIndex
  points: readonly [number, number]
  result: PlayerIndex | 'tie' | null
}

type Session = {
  difficulty: Difficulty
  board: ReturnType<typeof createBoard>
  solo: SoloState | null
  duel: DuelState | null
  pausedAt: number | null
  mismatchEndsAt: number | null
}

type SessionAction =
  | { type: 'tick'; now: number }
  | { type: 'select'; id: number; now: number }
  | { type: 'pause'; now: number }
  | { type: 'resume'; now: number }
  | { type: 'restart'; session: Session }

export function createSession(
  configuration: GameConfiguration,
  now: number,
  random = Math.random,
): Session {
  const { difficulty, mode } = configuration
  const { seconds } = difficulties[difficulty]

  return {
    difficulty,
    board: createBoard(difficulty, random),
    solo:
      mode === 'solo'
        ? {
            deadline: now + seconds * 1000,
            secondsLeft: seconds,
            score: 0,
            streak: 0,
            result: null,
          }
        : null,
    duel:
      mode === 'duel'
        ? { activePlayer: 0, points: [0, 0], result: null }
        : null,
    pausedAt: null,
    mismatchEndsAt: null,
  }
}

function finalScore(
  cardPoints: number,
  timeBonus: number,
  difficulty: Difficulty,
) {
  const { multiplier } = difficulties[difficulty]
  return {
    score: (cardPoints + timeBonus) * multiplier,
    breakdown: { cardPoints, timeBonus, multiplier },
  }
}

function updateClock(session: Session, now: number): Session {
  const { solo, difficulty, board } = session
  if (!solo || solo.result) return session

  const secondsLeft = Math.ceil(Math.max(0, solo.deadline - now) / 1000)
  if (secondsLeft === 0) {
    return {
      ...session,
      board: { ...board, selected: [] },
      mismatchEndsAt: null,
      solo: {
        ...solo,
        secondsLeft: 0,
        result: 'lost',
        ...finalScore(solo.score, 0, difficulty),
      },
    }
  }

  if (secondsLeft === solo.secondsLeft) return session
  return { ...session, solo: { ...solo, secondsLeft } }
}

function advanceSession(session: Session, now: number): Session {
  const current = updateClock(session, now)
  if (current.mismatchEndsAt === null || now < current.mismatchEndsAt)
    return current

  const board = boardReducer(current.board, {
    type: 'hide-mismatch',
    selection: current.board.selected,
  })
  const { duel } = current

  return {
    ...current,
    board,
    mismatchEndsAt: null,
    duel: duel
      ? { ...duel, activePlayer: duel.activePlayer === 0 ? 1 : 0 }
      : null,
  }
}

export function sessionReducer(
  session: Session,
  action: SessionAction,
): Session {
  if (action.type === 'restart') {
    return {
      ...action.session,
      board: boardReducer(session.board, {
        type: 'restart',
        board: action.session.board,
      }),
    }
  }

  if (action.type === 'resume') {
    const { pausedAt, solo, mismatchEndsAt } = session
    if (pausedAt === null) return session

    const pauseDuration = action.now - pausedAt
    return {
      ...session,
      pausedAt: null,
      solo: solo ? { ...solo, deadline: solo.deadline + pauseDuration } : null,
      mismatchEndsAt:
        mismatchEndsAt === null ? null : mismatchEndsAt + pauseDuration,
    }
  }

  if (session.pausedAt !== null) return session

  const current = advanceSession(session, action.now)
  if (action.type === 'tick' || current.solo?.result) return current
  if (current.duel && current.duel.result !== null) return current
  if (action.type === 'pause') return { ...current, pausedAt: action.now }

  const board = boardReducer(current.board, action)
  if (board === current.board) return current

  const { solo, duel, difficulty } = current
  const foundPair = board.matched.length > current.board.matched.length

  if (duel && foundPair) {
    const points: [number, number] = [...duel.points]
    points[duel.activePlayer] += 1

    let result: DuelState['result'] = null
    if (board.matched.length === board.cards.length) {
      const [first, second] = points
      result = first === second ? 'tie' : first > second ? 0 : 1
    }

    return { ...current, board, duel: { ...duel, points, result } }
  }

  if (board.selected.length === 2) {
    return {
      ...current,
      board,
      mismatchEndsAt: action.now + 1000,
      solo: solo
        ? { ...solo, score: Math.max(0, solo.score - 10), streak: 0 }
        : null,
    }
  }

  if (!solo || !foundPair) return { ...current, board }

  const streak = solo.streak + 1
  const score = solo.score + 100 + 50 * (streak - 1)

  if (board.matched.length === board.cards.length) {
    const remainingMs = solo.deadline - action.now
    const timeBonus = 5 * Math.floor(remainingMs / 1000)
    return {
      ...current,
      board,
      solo: {
        ...solo,
        streak,
        result: 'won',
        victoryDurationMs:
          difficulties[difficulty].seconds * 1000 - Math.floor(remainingMs),
        ...finalScore(score, timeBonus, difficulty),
      },
    }
  }

  return { ...current, board, solo: { ...solo, score, streak } }
}
