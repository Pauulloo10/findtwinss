import { expect, test } from 'vitest'
import type { Difficulty } from '../src/gameBoard'
import { createSession, sessionReducer } from '../src/gameSession'

type Session = ReturnType<typeof createSession>

function solo(difficulty: Difficulty = 'moyen', now = 0) {
  return createSession({ mode: 'solo', difficulty }, now, () => 0)
}

function select(session: Session, id: number, now: number) {
  return sessionReducer(session, { type: 'select', id, now })
}

function pairsOf(session: Session) {
  return [...Map.groupBy(session.board.cards, (card) => card.face).values()]
}

function match(
  session: Session,
  pair: ReturnType<typeof pairsOf>[number],
  now: number,
) {
  return select(select(session, pair[0].id, now), pair[1].id, now)
}

test.each([
  ['facile', 90],
  ['moyen', 120],
  ['difficile', 180],
] as const)(
  'utilise la durée de %s et mesure le temps depuis le départ',
  (difficulty, seconds) => {
    const session = solo(difficulty, 4000)

    expect(session.solo?.secondsLeft).toBe(seconds)
    expect(
      sessionReducer(session, { type: 'tick', now: 9999 }).solo?.secondsLeft,
    ).toBe(seconds - 5)
  },
)

test('compte les séries, retire des points en cas d’erreur et réinitialise la série', () => {
  const session = solo()
  const [first, second, third, fourth] = pairsOf(session)
  const firstMatch = match(session, first, 1000)
  const secondMatch = match(firstMatch, second, 2000)
  const mismatch = select(
    select(secondMatch, third[0].id, 3000),
    fourth[0].id,
    3100,
  )

  expect(firstMatch.solo).toMatchObject({ score: 100, streak: 1 })
  expect(secondMatch.solo).toMatchObject({ score: 250, streak: 2 })
  expect(mismatch.solo).toMatchObject({ score: 240, streak: 0 })

  const cleared = sessionReducer(mismatch, {
    type: 'tick',
    now: 4100,
  })
  expect(match(cleared, third, 4500).solo).toMatchObject({
    score: 340,
    streak: 1,
  })
})

test('garde le score à zéro en cas d’erreur initiale et ignore une troisième sélection', () => {
  const session = solo()
  const [first, second, third] = pairsOf(session)
  const mismatch = select(
    select(session, first[0].id, 1000),
    second[0].id,
    1200,
  )

  expect(mismatch.solo).toMatchObject({ score: 0, streak: 0 })
  expect(select(mismatch, third[0].id, 1400)).toBe(mismatch)
})

test('termine sur la dernière paire et applique le bonus en secondes entières puis le multiplicateur', () => {
  const initial = solo()
  const won = pairsOf(initial).reduce(
    (session, pair) => match(session, pair, 1500),
    initial,
  )

  expect(won.solo).toMatchObject({
    secondsLeft: 119,
    victoryDurationMs: 1500,
    score: 4185,
    result: 'won',
  })
  expect(sessionReducer(won, { type: 'tick', now: 120000 })).toBe(won)
})

test('mesure la durée de la victoire hors pause à la milliseconde près', () => {
  const initial = solo('facile', 1000)
  const paused = sessionReducer(initial, { type: 'pause', now: 2000 })
  const resumed = sessionReducer(paused, { type: 'resume', now: 12000 })
  const won = pairsOf(resumed).reduce(
    (session, pair) => match(session, pair, 12500.2),
    resumed,
  )

  expect(won.solo).toMatchObject({
    result: 'won',
    victoryDurationMs: 1501,
    score: 1790,
  })
})

test('valide la dernière paire avant l’expiration et donne la priorité au temps à zéro', () => {
  const initial = solo()
  const pairs = pairsOf(initial)
  const almostWon = pairs
    .slice(0, -1)
    .reduce((session, pair) => match(session, pair, 1000), initial)
  const lastPair = pairs.at(-1)!
  const selection = select(almostWon, lastPair[0].id, 119999)
  const won = select(selection, lastPair[1].id, 119999)
  const lost = select(selection, lastPair[1].id, 120000)

  expect(won.solo).toMatchObject({ score: 3300, result: 'won' })
  expect(lost.solo).toMatchObject({
    secondsLeft: 0,
    score: 2625,
    result: 'lost',
  })
  expect(lost.board.matched).toHaveLength(14)
  expect(lost.board.selected).toEqual([])
  expect(select(lost, lastPair[1].id, 121000)).toBe(lost)
})

test('fait repartir la manche avec une nouvelle horloge et un score nul', () => {
  const initial = solo('difficile')
  const [first] = pairsOf(initial)
  const started = match(initial, first, 1000)
  const next = solo('difficile', 3500)
  const restarted = sessionReducer(started, { type: 'restart', session: next })

  expect(restarted.solo).toEqual(next.solo)
  expect(restarted.solo).toMatchObject({
    deadline: 183500,
    secondsLeft: 180,
    score: 0,
    streak: 0,
  })
  expect(restarted.board).toMatchObject({ round: 1, selected: [], matched: [] })
})

test('laisse le plateau du duel fonctionner sans chrono', () => {
  const session = createSession(
    { mode: 'duel', difficulty: 'facile', players: ['Lune', 'Mars'] },
    0,
    () => 0,
  )
  const [first] = pairsOf(session)
  const matched = match(session, first, 100000)

  expect(matched.solo).toBeNull()
  expect(matched.board.matched).toHaveLength(2)
})

function duel() {
  return createSession(
    { mode: 'duel', difficulty: 'facile', players: ['Lune', 'Mars'] },
    0,
    () => 0,
  )
}

function passTurn(session: Session, first: number, second: number, now = 100) {
  const mismatch = select(select(session, first, now), second, now)
  return sessionReducer(mismatch, { type: 'tick', now: now + 1000 })
}

test('donne le premier tour au joueur 1 et lui conserve la main après une paire', () => {
  const initial = duel()
  const [first] = pairsOf(initial)

  expect(initial.duel).toEqual({
    activePlayer: 0,
    points: [0, 0],
    result: null,
  })
  expect(match(initial, first, 100).duel).toEqual({
    activePlayer: 0,
    points: [1, 0],
    result: null,
  })
})

test('passe la main après le masquage, sans changer les points', () => {
  const initial = duel()
  const [first, second] = pairsOf(initial)
  const mismatch = select(select(initial, first[0].id, 100), second[0].id, 100)

  expect(mismatch.duel).toMatchObject({ activePlayer: 0, points: [0, 0] })

  const nextTurn = sessionReducer(mismatch, {
    type: 'tick',
    now: 1100,
  })

  expect(nextTurn.duel).toMatchObject({ activePlayer: 1, points: [0, 0] })
  expect(nextTurn.board.selected).toEqual([])
  expect(match(nextTurn, first, 1200).duel).toMatchObject({
    activePlayer: 1,
    points: [0, 1],
  })
})

test.each([0, 1] as const)(
  'désigne le joueur %s même si son adversaire trouve la dernière paire',
  (winner) => {
    const initial = duel()
    const pairs = pairsOf(initial)
    const [first, second] = pairs
    const winningTurn =
      winner === 0 ? initial : passTurn(initial, first[0].id, second[0].id)
    const leading = pairs
      .slice(0, 4)
      .reduce((session, pair) => match(session, pair, 1200), winningTurn)
    const remaining = pairs.slice(4)
    const otherTurn = passTurn(
      leading,
      remaining[0][0].id,
      remaining[1][0].id,
      1400,
    )
    const finished = remaining.reduce(
      (session, pair) => match(session, pair, 2500),
      otherTurn,
    )

    expect(finished.duel).toMatchObject({
      activePlayer: winner === 0 ? 1 : 0,
      result: winner,
    })
    expect(finished.duel?.points).toEqual(winner === 0 ? [4, 2] : [2, 4])
    expect(select(finished, first[0].id, 2600)).toBe(finished)
  },
)

test('affiche une égalité quand les deux joueurs ont le même total final', () => {
  const initial = duel()
  const pairs = pairsOf(initial)
  const firstHalf = pairs
    .slice(0, 3)
    .reduce((session, pair) => match(session, pair, 100), initial)
  const remaining = pairs.slice(3)
  const secondTurn = passTurn(
    firstHalf,
    remaining[0][0].id,
    remaining[1][0].id,
    200,
  )
  const finished = remaining.reduce(
    (session, pair) => match(session, pair, 1300),
    secondTurn,
  )

  expect(finished.duel?.points).toEqual([3, 3])
  expect(finished.duel?.result).toBe('tie')
})

test('repart à zéro et ignore le passage de tour d’une manche précédente', () => {
  const initial = duel()
  const [first, second, third] = pairsOf(initial)
  const secondTurn = passTurn(initial, first[0].id, second[0].id)
  const scored = match(secondTurn, first, 1200)
  const mismatch = select(select(scored, second[0].id, 1300), third[0].id, 1300)
  const restarted = sessionReducer(mismatch, {
    type: 'restart',
    session: duel(),
  })

  expect(restarted.duel).toEqual({
    activePlayer: 0,
    points: [0, 0],
    result: null,
  })
  expect(restarted.board.matched).toEqual([])
  expect(
    sessionReducer(restarted, {
      type: 'tick',
      now: 2300,
    }),
  ).toBe(restarted)
})

test('suspend ensemble le chrono et le masquage des cartes en solo', () => {
  const initial = solo('facile')
  const [first, second, third] = pairsOf(initial)
  const scored = match(initial, third, 500)
  const mismatch = select(select(scored, first[0].id, 1000), second[0].id, 1300)
  const paused = sessionReducer(mismatch, { type: 'pause', now: 1600 })

  expect(paused.solo).toMatchObject({ secondsLeft: 89, score: 90 })
  expect(paused.board).toBe(mismatch.board)
  expect(sessionReducer(paused, { type: 'tick', now: 11600 })).toBe(paused)
  expect(select(paused, first[1].id, 11600)).toBe(paused)

  const resumed = sessionReducer(paused, { type: 'resume', now: 11600 })
  expect(resumed.pausedAt).toBeNull()
  expect(resumed.solo).toMatchObject({
    deadline: 100000,
    secondsLeft: 89,
    score: 90,
  })
  expect(resumed.mismatchEndsAt).toBe(12300)
  expect(
    sessionReducer(resumed, { type: 'tick', now: 12299 }).board.selected,
  ).toEqual(paused.board.selected)
  const cleared = sessionReducer(resumed, { type: 'tick', now: 12300 })
  expect(cleared.board.selected).toEqual([])
  expect(cleared.board.matched).toEqual(paused.board.matched)
})

test('conserve le tour et les points durant la pause, puis passe la main au bon moment', () => {
  const initial = duel()
  const [first, second, third] = pairsOf(initial)
  const scored = match(initial, third, 50)
  const mismatch = select(select(scored, first[0].id, 100), second[0].id, 100)
  const paused = sessionReducer(mismatch, { type: 'pause', now: 400 })
  const resumed = sessionReducer(paused, { type: 'resume', now: 5400 })

  expect(sessionReducer(paused, { type: 'tick', now: 5400 })).toBe(paused)
  expect(resumed.duel).toMatchObject({ activePlayer: 0, points: [1, 0] })
  expect(sessionReducer(resumed, { type: 'tick', now: 6099 })).toBe(resumed)
  const after = sessionReducer(resumed, { type: 'tick', now: 6100 })
  expect(after.duel).toMatchObject({ activePlayer: 1, points: [1, 0] })
  expect(after.board.selected).toEqual([])
})

test('prend en compte le temps restant hors pause pour le bonus de victoire', () => {
  const initial = solo('facile')
  const paused = sessionReducer(initial, { type: 'pause', now: 1000 })
  const resumed = sessionReducer(paused, { type: 'resume', now: 21000 })
  const won = pairsOf(initial).reduce(
    (session, pair) => match(session, pair, 21500),
    resumed,
  )

  expect(won.solo).toMatchObject({
    result: 'won',
    secondsLeft: 89,
    score: 1790,
  })
})

test('termine la partie si la pause est demandée à zéro et repart sans pause', () => {
  const initial = solo('facile')
  const expired = sessionReducer(initial, { type: 'pause', now: 90000 })

  expect(expired.pausedAt).toBeNull()
  expect(expired.solo?.result).toBe('lost')
  const paused = sessionReducer(initial, { type: 'pause', now: 2000 })
  const restarted = sessionReducer(paused, {
    type: 'restart',
    session: solo('facile', 2500),
  })
  expect(restarted.pausedAt).toBeNull()
  expect(restarted.mismatchEndsAt).toBeNull()
  expect(restarted.solo).toMatchObject({
    secondsLeft: 90,
    score: 0,
    result: null,
  })
})

test('explique le total moyen avec les secondes entières et le multiplicateur', () => {
  const initial = solo('moyen')
  const won = pairsOf(initial).reduce(
    (s, pair) => match(s, pair, 1500),
    initial,
  )
  expect(won.solo?.breakdown).toEqual({
    cardPoints: 2200,
    timeBonus: 590,
    multiplier: 1.5,
  })
  expect(won.solo?.score).toBe((2200 + 590) * 1.5)
})

test('affiche le total après expiration sans bonus de temps', () => {
  const initial = solo('difficile')
  const onePair = match(initial, pairsOf(initial)[0], 1000)
  const lost = sessionReducer(onePair, { type: 'tick', now: 180000 })
  expect(lost.solo?.breakdown).toEqual({
    cardPoints: 100,
    timeBonus: 0,
    multiplier: 2,
  })
  expect(lost.solo?.score).toBe(200)
})
