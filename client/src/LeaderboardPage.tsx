import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { difficulties } from './gameBoard'
import type { Difficulty } from './gameBoard'
import {
  formatVictoryDuration,
  loadLeaderboard,
  soloResultSavedEvent,
} from './leaderboardApi'
import type { LeaderboardEntry } from './leaderboardApi'

const dateFormat = new Intl.DateTimeFormat('fr-CA', { dateStyle: 'short' })
const numberFormat = new Intl.NumberFormat('fr-CA')

export function LeaderboardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const level = searchParams.get('difficulte')
  const difficulty =
    level && Object.hasOwn(difficulties, level)
      ? (level as Difficulty)
      : 'facile'

  return (
    <section
      className="document-page leaderboard-page"
      aria-labelledby="leaderboard-title"
    >
      <h1 id="leaderboard-title">Classement solo</h1>
      <p>Les dix meilleures victoires par difficulté.</p>
      <div className="account-form leaderboard-filter">
        <label>
          Difficulté
          <select
            value={difficulty}
            onChange={(event) =>
              setSearchParams({ difficulte: event.target.value })
            }
          >
            {Object.entries(difficulties).map(([id, config]) => (
              <option key={id} value={id}>
                {config.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <LeaderboardTable key={difficulty} difficulty={difficulty} />
    </section>
  )
}

function LeaderboardTable({ difficulty }: { difficulty: Difficulty }) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void loadLeaderboard(difficulty, controller.signal).then(
      (results) => {
        if (!controller.signal.aborted) setEntries(results)
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : 'Impossible de charger le classement.',
          )
        }
      },
    )
    return () => controller.abort()
  }, [difficulty, attempt])

  useEffect(() => {
    const refresh = () => {
      setError('')
      setAttempt((previous) => previous + 1)
    }
    window.addEventListener(soloResultSavedEvent, refresh)
    return () => window.removeEventListener(soloResultSavedEvent, refresh)
  }, [])

  if (error)
    return (
      <>
        <p role="alert">{error}</p>
        <button
          className="button-secondary"
          type="button"
          onClick={() => {
            setError('')
            setAttempt((previous) => previous + 1)
          }}
        >
          Réessayer
        </button>
      </>
    )
  if (!entries) return <p role="status">Chargement du classement…</p>
  if (entries.length === 0)
    return <p role="status">Aucun résultat pour cette difficulté.</p>

  return (
    <table>
      <caption className="visually-hidden">
        Difficulté {difficulties[difficulty].label}
      </caption>
      <thead>
        <tr>
          <th scope="col">Rang</th>
          <th scope="col">Pseudonyme</th>
          <th scope="col">Score</th>
          <th scope="col">Durée</th>
          <th scope="col">Date</th>
        </tr>
      </thead>
      <tbody>
        {entries.map(({ nickname, score, durationMs, recordedAt }, index) => (
          <tr key={index}>
            <td>{index + 1}</td>
            <th scope="row">{nickname}</th>
            <td>{numberFormat.format(score)}</td>
            <td>{formatVictoryDuration(durationMs)}</td>
            <td>
              <time dateTime={recordedAt}>
                {dateFormat.format(new Date(recordedAt))}
              </time>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
