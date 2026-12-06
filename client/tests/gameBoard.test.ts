import { describe, expect, test } from 'vitest'
import { boardReducer, createBoard, difficulties } from '../src/gameBoard'

describe('création du plateau', () => {
  test.each([
    ['facile', 4, 3],
    ['moyen', 4, 4],
    ['difficile', 6, 4],
  ] as const)(
    'crée les paires pour la grille %s',
    (difficulty, columns, rows) => {
      const { cards } = createBoard(difficulty, () => 0.4)
      const faces = Map.groupBy(cards, (card) => card.face)

      expect(difficulties[difficulty]).toMatchObject({ columns, rows })
      expect(cards).toHaveLength(columns * rows)
      expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length)
      expect(faces.size).toBe(cards.length / 2)
      expect([...faces.values()].every((pair) => pair.length === 2)).toBe(true)
    },
  )

  test('peut produire un ordre différent lors du mélange', () => {
    const first = createBoard('difficile', () => 0)
    const second = createBoard('difficile', () => 0.9)

    expect(first.cards.map((card) => card.face)).not.toEqual(
      second.cards.map((card) => card.face),
    )
  })
})

describe('sélection de cartes', () => {
  const initial = createBoard('moyen', () => 0)
  const [first] = initial.cards
  const different = initial.cards.find((card) => card.face !== first.face)!
  const identical = initial.cards.find(
    (card) => card.id !== first.id && card.face === first.face,
  )!

  test('ignore un identifiant inconnu et une deuxième sélection de la même carte', () => {
    expect(boardReducer(initial, { type: 'select', id: -1 })).toBe(initial)

    const firstSelection = boardReducer(initial, {
      type: 'select',
      id: first.id,
    })

    expect(firstSelection.selected).toEqual([first.id])
    expect(boardReducer(firstSelection, { type: 'select', id: first.id })).toBe(
      firstSelection,
    )
  })

  test('laisse une paire visible et bloque ses cartes', () => {
    const firstSelection = boardReducer(initial, {
      type: 'select',
      id: first.id,
    })
    const matched = boardReducer(firstSelection, {
      type: 'select',
      id: identical.id,
    })

    expect(matched.selected).toEqual([])
    expect(matched.matched).toEqual([first.id, identical.id])
    expect(boardReducer(matched, { type: 'select', id: identical.id })).toBe(
      matched,
    )
  })

  test('bloque la troisième carte avant de masquer une sélection sans paire', () => {
    const firstSelection = boardReducer(initial, {
      type: 'select',
      id: first.id,
    })
    const mismatch = boardReducer(firstSelection, {
      type: 'select',
      id: different.id,
    })

    expect(mismatch.selected).toEqual([first.id, different.id])
    expect(boardReducer(mismatch, { type: 'select', id: identical.id })).toBe(
      mismatch,
    )

    const cleared = boardReducer(mismatch, {
      type: 'hide-mismatch',
      selection: mismatch.selected,
    })

    expect(cleared.selected).toEqual([])
    expect(cleared.matched).toEqual([])
  })

  test('ignore le délai d’une manche précédente après un redémarrage', () => {
    const firstSelection = boardReducer(initial, {
      type: 'select',
      id: first.id,
    })
    const mismatch = boardReducer(firstSelection, {
      type: 'select',
      id: different.id,
    })
    const restarted = boardReducer(mismatch, {
      type: 'restart',
      board: createBoard('moyen', () => 0),
    })
    const newSelection = boardReducer(restarted, {
      type: 'select',
      id: first.id,
    })
    const newMismatch = boardReducer(newSelection, {
      type: 'select',
      id: different.id,
    })

    expect(restarted.round).toBe(1)
    expect(newMismatch.selected).toEqual(mismatch.selected)
    expect(
      boardReducer(newMismatch, {
        type: 'hide-mismatch',
        selection: mismatch.selected,
      }),
    ).toBe(newMismatch)
  })
})
