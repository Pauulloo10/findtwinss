import { describe, expect, test } from 'vitest'
import {
  getPlayerNames,
  nicknameLimit,
  readGameConfiguration,
} from '../src/gameConfiguration'

describe('configuration de partie', () => {
  test('accepte une difficulté valide en solo', () => {
    const solo = { mode: 'solo', difficulty: 'facile' }
    expect(readGameConfiguration(solo)).toEqual(solo)
  })

  test('conserve les pseudonymes du duel après suppression des espaces superflus', () => {
    const duel = readGameConfiguration({
      mode: 'duel',
      difficulty: 'difficile',
      players: ['  Lune ', 'Étoile'],
    })

    expect(duel).toEqual({
      mode: 'duel',
      difficulty: 'difficile',
      players: ['Lune', 'Étoile'],
    })
  })

  test('rejette les pseudonymes vides, trop longs ou identiques', () => {
    expect(getPlayerNames('   ', 'Étoile')).toBeNull()
    expect(getPlayerNames(' Lune', 'lune ')).toBeNull()
    expect(getPlayerNames('L'.repeat(nicknameLimit + 1), 'Étoile')).toBeNull()
  })

  test.each([
    undefined,
    { mode: 'duel', difficulty: 'moyen' },
    { mode: 'duel', difficulty: 'moyen', players: ['Lune', 2] },
    { mode: 'duel', difficulty: 'moyen', players: ['Lune', 'Mars', 'Étoile'] },
    { mode: 'solo', difficulty: 'constructor' },
    { mode: 'autre', difficulty: 'moyen' },
  ])('écarte un état de navigation invalide', (state) => {
    expect(readGameConfiguration(state)).toBeNull()
  })
})
