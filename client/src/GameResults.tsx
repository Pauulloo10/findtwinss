import type { FormEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { GameConfiguration } from './gameConfiguration'
import { AccountSessionError, loginAccount } from './authApi'
import type { User } from './authApi'
import { saveSoloVictory } from './leaderboardApi'
import type { SoloVictory } from './leaderboardApi'

export function GameResults({
  title,
  stats,
  breakdown,
  configuration,
  victory,
  user,
  roundOwner,
  onLogin,
}: {
  title: string
  breakdown?: { cardPoints: number; timeBonus: number; multiplier: number }
  stats: readonly { label: string; value: string }[]
  configuration: GameConfiguration
  victory?: SoloVictory
  user?: User | null
  roundOwner?: User | null
  onLogin?: (user: User) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => heading.current?.focus(), [])

  return (
    <section className="results-page" aria-labelledby="results-title">
      <div className="results-panel">
        <h1 ref={heading} id="results-title" tabIndex={-1}>
          {title}
        </h1>
        <dl className="results-stats">
          {stats.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {breakdown && (
          <p className="score-calculation">
            <strong>Calcul du score</strong>
            <br />({breakdown.cardPoints.toLocaleString('fr-CA')} pts de jeu +{' '}
            {breakdown.timeBonus.toLocaleString('fr-CA')} pts de temps) ×{' '}
            {breakdown.multiplier.toLocaleString('fr-CA')}
          </p>
        )}
        {victory && onLogin && (
          <SaveVictory
            victory={victory}
            user={user}
            roundOwner={roundOwner}
            onLogin={onLogin}
          />
        )}
        <div className="results-actions">
          <Link className="button" to="/configuration" state={configuration}>
            Rejouer
          </Link>
          {victory && (
            <Link
              className="text-link"
              to={`/classement?difficulte=${victory.difficulty}`}
            >
              Voir le classement
            </Link>
          )}
          <Link className="text-link" to="/">
            Retour à l’accueil
          </Link>
        </div>
      </div>
    </section>
  )
}

type VictorySaveState =
  | { status: 'ready' | 'saving' | 'saved' }
  | { status: 'retry'; message: string }
  | {
      status: 'session'
      message: string
      sessionVersion: User['sessionVersion']
    }

function SaveVictory({
  victory,
  user,
  roundOwner: owner,
  onLogin,
}: {
  victory: SoloVictory
  user: User | null | undefined
  roundOwner: User | null | undefined
  onLogin: (user: User) => void
}) {
  const gameId = useRef<string>(null)
  const saveInProgress = useRef(false)
  const [saveState, setSaveState] = useState<VictorySaveState>({
    status: 'ready',
  })
  const [reconnecting, setReconnecting] = useState(false)
  const [loginError, setLoginError] = useState('')

  useEffect(() => {
    if (!owner || user?.id !== owner.id || saveInProgress.current) return
    const sessionRenewed =
      saveState.status === 'session' &&
      saveState.sessionVersion !== user.sessionVersion
    if (saveState.status !== 'ready' && !sessionRenewed) return

    saveInProgress.current = true
    setSaveState({ status: 'saving' })

    async function save(account: User) {
      try {
        gameId.current ??= crypto.randomUUID()
        await saveSoloVictory(account, victory, gameId.current)
        setSaveState({ status: 'saved' })
      } catch (reason) {
        const message =
          reason instanceof Error ? reason.message : 'Réessaie dans un instant.'
        setSaveState(
          reason instanceof AccountSessionError
            ? {
                status: 'session',
                message,
                sessionVersion: account.sessionVersion,
              }
            : { status: 'retry', message },
        )
      } finally {
        saveInProgress.current = false
      }
    }

    void save(user)
  }, [owner, user, victory, saveState])

  async function reconnect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!owner || reconnecting || saveInProgress.current) return
    const password = String(
      new FormData(event.currentTarget).get('password') ?? '',
    )
    setReconnecting(true)
    setLoginError('')
    try {
      const account = await loginAccount(owner.email, password)
      if (account.id !== owner.id)
        throw new Error('Reconnecte-toi avec le compte de cette partie.')
      onLogin(account)
      setSaveState({ status: 'ready' })
    } catch (reason) {
      setLoginError(
        reason instanceof Error ? reason.message : 'Réessaie dans un instant.',
      )
    } finally {
      setReconnecting(false)
    }
  }

  if (owner === undefined) return null
  if (owner === null)
    return (
      <p>
        Connecte-toi avant ta prochaine partie pour que ta victoire soit
        enregistrée automatiquement.
      </p>
    )
  if (saveState.status === 'saved')
    return (
      <div className="results-save">
        <p role="status">Résultat enregistré.</p>
      </div>
    )

  const reconnectRequired =
    saveState.status !== 'saving' &&
    (user?.id !== owner.id ||
      (saveState.status === 'session' &&
        saveState.sessionVersion === user.sessionVersion))
  const error =
    (reconnectRequired ? loginError : '') ||
    ('message' in saveState ? saveState.message : '')

  return (
    <div className="results-save">
      {reconnectRequired ? (
        <form className="account-form" onSubmit={reconnect}>
          <p>Reconnecte-toi avec ton compte pour enregistrer cette victoire.</p>
          <label>
            Courriel
            <input
              type="email"
              value={owner.email}
              autoComplete="username"
              readOnly
            />
          </label>
          <label>
            Mot de passe
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button
            className="button-secondary"
            type="submit"
            disabled={reconnecting}
          >
            {reconnecting ? 'Connexion…' : 'Se reconnecter'}
          </button>
        </form>
      ) : saveState.status === 'retry' ? (
        <button
          className="button-secondary"
          type="button"
          onClick={() => setSaveState({ status: 'ready' })}
        >
          Réessayer
        </button>
      ) : (
        <p role="status">Enregistrement…</p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
