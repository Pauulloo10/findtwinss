import { useEffect, useReducer, useRef, useState } from 'react'
import { confirmLeave } from './confirmLeave'
import { Link, Navigate, useLocation } from 'react-router'
import { GameResults } from './GameResults'
import { MemoryCard } from './MemoryCard'
import { PauseDialog } from './PauseDialog'
import { difficulties } from './gameBoard'
import { readGameConfiguration } from './gameConfiguration'
import type { GameConfiguration } from './gameConfiguration'
import { createSession, sessionReducer } from './gameSession'
import type { User } from './authApi'
import { formatVictoryDuration } from './leaderboardApi'
import { useGameSounds } from './useGameSounds'

const scoreFormat = new Intl.NumberFormat('fr-CA')

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

export function BoardPage({
  soundsEnabled,
  user,
  onLogin,
  onActiveChange,
}: {
  soundsEnabled: boolean
  user: User | null | undefined
  onLogin: (user: User) => void
  onActiveChange: (active: boolean) => void
}) {
  const location = useLocation()
  const configuration = readGameConfiguration(location.state)

  if (!configuration) return <Navigate to="/configuration" replace />

  return (
    <GameBoard
      key={location.key}
      configuration={configuration}
      soundsEnabled={soundsEnabled}
      user={user}
      onLogin={onLogin}
      onActiveChange={onActiveChange}
    />
  )
}

function GameBoard({
  configuration,
  soundsEnabled,
  user,
  onLogin,
  onActiveChange,
}: {
  configuration: GameConfiguration
  soundsEnabled: boolean
  user: User | null | undefined
  onLogin: (user: User) => void
  onActiveChange: (active: boolean) => void
}) {
  const { columns, rows, label, seconds } =
    difficulties[configuration.difficulty]
  const [session, dispatch] = useReducer(
    sessionReducer,
    configuration,
    (settings) => createSession(settings, performance.now()),
  )
  const [roundOwner, setRoundOwner] = useState(user)
  const { board, solo, duel, pausedAt, mismatchEndsAt } = session
  const { cards, matched, selected } = board
  const comparing = selected.length === 2
  const soloResult = solo?.result
  const paused = pausedAt !== null
  const active = !soloResult && (duel === null || duel.result === null)
  useEffect(() => {
    onActiveChange(active)
    return () => onActiveChange(false)
  }, [active, onActiveChange])
  useGameSounds(session, soundsEnabled && !paused)
  const deadline = solo?.deadline
  const pairs = `${matched.length / 2}/${cards.length / 2}`
  const pauseButton = useRef<HTMLButtonElement>(null)
  const wasPaused = useRef(false)

  useEffect(() => {
    if (!paused && wasPaused.current) pauseButton.current?.focus()
    wasPaused.current = paused
  }, [paused])

  useEffect(() => {
    if (deadline === undefined || soloResult || paused) return

    const refresh = () => dispatch({ type: 'tick', now: performance.now() })
    const interval = window.setInterval(refresh, 100)
    const expiration = window.setTimeout(
      refresh,
      Math.max(0, Math.ceil(deadline - performance.now())),
    )

    return () => {
      window.clearInterval(interval)
      window.clearTimeout(expiration)
    }
  }, [deadline, soloResult, paused])

  useEffect(() => {
    if (mismatchEndsAt === null || paused) return

    const timeout = window.setTimeout(
      () => {
        dispatch({ type: 'tick', now: performance.now() })
      },
      Math.max(0, Math.ceil(mismatchEndsAt - performance.now())),
    )

    return () => window.clearTimeout(timeout)
  }, [mismatchEndsAt, paused])

  if (solo?.result) {
    return (
      <GameResults
        configuration={configuration}
        user={user}
        roundOwner={roundOwner === undefined ? user : roundOwner}
        onLogin={onLogin}
        victory={
          solo.victoryDurationMs === undefined
            ? undefined
            : {
                difficulty: configuration.difficulty,
                score: solo.score,
                durationMs: solo.victoryDurationMs,
              }
        }
        title={solo.result === 'won' ? 'Victoire !' : 'Temps écoulé'}
        breakdown={solo.breakdown}
        stats={[
          { label: 'Score final', value: scoreFormat.format(solo.score) },
          { label: 'Paires trouvées', value: pairs },
          {
            label: 'Durée',
            value:
              solo.victoryDurationMs === undefined
                ? formatTime(seconds - solo.secondsLeft)
                : formatVictoryDuration(solo.victoryDurationMs),
          },
        ]}
      />
    )
  }

  if (duel && duel.result !== null && configuration.mode === 'duel') {
    return (
      <GameResults
        configuration={configuration}
        title={
          duel.result === 'tie'
            ? 'Égalité !'
            : `Victoire de ${configuration.players[duel.result]} !`
        }
        stats={configuration.players.map((player, index) => ({
          label: player,
          value: `${duel.points[index]} ${duel.points[index] === 1 ? 'point' : 'points'}`,
        }))}
      />
    )
  }

  return (
    <section className="play-page" aria-labelledby="play-title">
      <h1 id="play-title">Trouve les paires</h1>
      <div className="play-controls">
        <p className="play-mode">
          {configuration.mode === 'solo' ? 'Solo' : 'Duel local'} · {label}
        </p>
        <button
          ref={pauseButton}
          className="button-secondary"
          type="button"
          onClick={() => dispatch({ type: 'pause', now: performance.now() })}
        >
          Pause
        </button>
      </div>
      {solo && (
        <dl className="solo-stats" aria-label="Indicateurs du solo">
          <div>
            <dt>Temps</dt>
            <dd>{formatTime(solo.secondsLeft)}</dd>
          </div>
          <div>
            <dt>Score</dt>
            <dd>{scoreFormat.format(solo.score)}</dd>
          </div>
          <div>
            <dt>Paires</dt>
            <dd>
              <span role="status">{pairs}</span>
            </dd>
          </div>
        </dl>
      )}

      {duel && configuration.mode === 'duel' && (
        <div className="duel-scoreboard">
          <dl className="duel-scores" aria-label="Points du duel">
            {configuration.players.map((player, index) => (
              <div
                key={player}
                className={
                  index === duel.activePlayer ? 'duel-active' : undefined
                }
              >
                <dt>{player}</dt>
                <dd>
                  {duel.points[index]}{' '}
                  {duel.points[index] === 1 ? 'point' : 'points'}
                </dd>
              </div>
            ))}
          </dl>
          <div role="status">
            <p className="duel-turn">
              Au tour de {configuration.players[duel.activePlayer]}
            </p>
          </div>
        </div>
      )}

      <ul
        key={board.round}
        className={paused ? 'card-board card-board--paused' : 'card-board'}
        role="list"
        aria-label={`Plateau de ${columns} colonnes et ${rows} rangées`}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {cards.map(({ id, face }) => {
          const state = matched.includes(id)
            ? 'matched'
            : selected.includes(id)
              ? 'revealed'
              : 'hidden'

          return (
            <li key={id}>
              <button
                type="button"
                className="card-button"
                aria-disabled={paused || comparing || state !== 'hidden'}
                onClick={() =>
                  dispatch({ type: 'select', id, now: performance.now() })
                }
              >
                <span className="visually-hidden">Carte {id + 1}, </span>
                <MemoryCard state={state} face={face} />
              </button>
            </li>
          )
        })}
      </ul>

      <Link
        onClick={confirmLeave}
        className="text-link play-configure"
        to="/configuration"
        state={configuration}
      >
        Modifier la configuration
      </Link>

      {paused && (
        <PauseDialog
          onResume={() => dispatch({ type: 'resume', now: performance.now() })}
          onRestart={() => {
            setRoundOwner(user)
            dispatch({
              type: 'restart',
              session: createSession(configuration, performance.now()),
            })
          }}
        />
      )}
    </section>
  )
}
