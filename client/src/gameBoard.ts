import { cardFaces } from './cardFaces'
import type { CardFaceId } from './cardFaces'

export const difficulties = {
  facile: { label: 'Facile', columns: 4, rows: 3, seconds: 90, multiplier: 1 },
  moyen: { label: 'Moyen', columns: 4, rows: 4, seconds: 120, multiplier: 1.5 },
  difficile: {
    label: 'Difficile',
    columns: 6,
    rows: 4,
    seconds: 180,
    multiplier: 2,
  },
} as const

export type Difficulty = keyof typeof difficulties

type Card = { id: number; face: CardFaceId }

type Board = {
  round: number
  cards: readonly Card[]
  selected: readonly number[]
  matched: readonly number[]
}

type BoardAction =
  | { type: 'select'; id: number }
  | { type: 'hide-mismatch'; selection: readonly number[] }
  | { type: 'restart'; board: Board }

function shuffle<T>(values: readonly T[], random: () => number) {
  const shuffled = [...values]

  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const current = shuffled[i]
    shuffled[i] = shuffled[j]
    shuffled[j] = current
  }

  return shuffled
}

export function createBoard(
  difficulty: Difficulty,
  random = Math.random,
): Board {
  const { columns, rows } = difficulties[difficulty]
  const pairCount = (columns * rows) / 2
  const faces = shuffle(Object.keys(cardFaces) as CardFaceId[], random).slice(
    0,
    pairCount,
  )
  const cards = shuffle([...faces, ...faces], random).map((face, id) => ({
    id,
    face,
  }))

  return { round: 0, cards, selected: [], matched: [] }
}

export function boardReducer(board: Board, action: BoardAction): Board {
  switch (action.type) {
    case 'restart':
      return { ...action.board, round: board.round + 1 }

    case 'hide-mismatch':
      if (board.selected === action.selection && board.selected.length === 2) {
        return { ...board, selected: [] }
      }
      return board

    case 'select': {
      const { id } = action
      const { cards, selected, matched } = board

      if (
        selected.length === 2 ||
        selected.includes(id) ||
        matched.includes(id) ||
        !cards[id]
      ) {
        return board
      }

      const [first] = selected

      if (first !== undefined && cards[first].face === cards[id].face) {
        return { ...board, selected: [], matched: [...matched, first, id] }
      }

      return { ...board, selected: [...selected, id] }
    }
  }
}
