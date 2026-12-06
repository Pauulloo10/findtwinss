import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { difficulties } from './gameBoard'
import type { Difficulty } from './gameBoard'
import {
  getPlayerNames,
  nicknameLimit,
  readGameConfiguration,
} from './gameConfiguration'
import type {
  GameConfiguration,
  GameMode,
  GamePreferences,
} from './gameConfiguration'

const modes = [
  { value: 'solo', label: 'Solo', description: 'Contre le chrono' },
  {
    value: 'duel',
    label: 'Duel local',
    description: 'Deux joueurs sur le même appareil',
  },
] as const

export function ConfigurationPage({
  preferences,
}: {
  preferences: GamePreferences
}) {
  const initial = readGameConfiguration(useLocation().state)
  const navigate = useNavigate()
  const [chosenMode, setMode] = useState<GameMode>()
  const [chosenDifficulty, setDifficulty] = useState<Difficulty>()
  const mode = chosenMode ?? initial?.mode ?? preferences.mode
  const difficulty =
    chosenDifficulty ?? initial?.difficulty ?? preferences.difficulty
  const [firstName, setFirstName] = useState(
    initial?.mode === 'duel' ? initial.players[0] : '',
  )
  const [secondName, setSecondName] = useState(
    initial?.mode === 'duel' ? initial.players[1] : '',
  )
  const [invalidNames, setInvalidNames] = useState(false)

  function startGame(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (mode === 'solo') {
      const configuration: GameConfiguration = { mode, difficulty }
      navigate('/jouer', { state: configuration })
      return
    }

    const players = getPlayerNames(firstName, secondName)
    if (!players) {
      setInvalidNames(true)
      return
    }

    const configuration: GameConfiguration = { mode, difficulty, players }
    navigate('/jouer', { state: configuration })
  }

  return (
    <section
      className="document-page configuration-page"
      aria-labelledby="configuration-title"
    >
      <h1 id="configuration-title">Configurer la partie</h1>

      <form className="configuration-form" onSubmit={startGame}>
        <fieldset>
          <legend>Mode de jeu</legend>
          <div className="configuration-options configuration-options--modes">
            {modes.map(({ value, label, description }) => (
              <label className="configuration-option" key={value}>
                <input
                  type="radio"
                  name="mode"
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  aria-describedby={`mode-${value}-description`}
                />
                <span>
                  <strong>{label}</strong>
                  <small id={`mode-${value}-description`} aria-hidden="true">
                    {description}
                  </small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Difficulté</legend>
          <div className="configuration-options configuration-options--levels">
            {Object.entries(difficulties).map(
              ([id, { label, columns, rows, seconds }]) => (
                <label className="configuration-option" key={id}>
                  <input
                    type="radio"
                    name="difficulty"
                    checked={difficulty === id}
                    onChange={() => setDifficulty(id as Difficulty)}
                    aria-describedby={`level-${id}-description`}
                  />
                  <span>
                    <strong>{label}</strong>
                    <small id={`level-${id}-description`} aria-hidden="true">
                      {(columns * rows) / 2} paires
                      {mode === 'solo' && ` · ${seconds} s`}
                    </small>
                  </span>
                </label>
              ),
            )}
          </div>
        </fieldset>

        {mode === 'duel' && (
          <fieldset>
            <legend>Pseudonymes</legend>
            <div className="configuration-options configuration-options--modes">
              <label className="configuration-name">
                Joueur 1
                <input
                  type="text"
                  name="firstPlayer"
                  value={firstName}
                  required
                  maxLength={nicknameLimit}
                  aria-invalid={invalidNames || undefined}
                  aria-describedby={invalidNames ? 'names-error' : undefined}
                  onChange={(event) => {
                    setFirstName(event.target.value)
                    setInvalidNames(false)
                  }}
                />
              </label>
              <label className="configuration-name">
                Joueur 2
                <input
                  type="text"
                  name="secondPlayer"
                  value={secondName}
                  required
                  maxLength={nicknameLimit}
                  aria-invalid={invalidNames || undefined}
                  aria-describedby={invalidNames ? 'names-error' : undefined}
                  onChange={(event) => {
                    setSecondName(event.target.value)
                    setInvalidNames(false)
                  }}
                />
              </label>
            </div>
            {invalidNames && (
              <p id="names-error" className="form-error" role="alert">
                Entre deux pseudonymes différents, de {nicknameLimit} caractères
                au maximum chacun.
              </p>
            )}
          </fieldset>
        )}

        <div className="configuration-actions">
          <button className="button" type="submit">
            Commencer
          </button>
          <Link className="text-link" to="/">
            Retour à l’accueil
          </Link>
        </div>
      </form>
    </section>
  )
}
