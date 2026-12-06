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
  configuration,
  victory,
  user,
  roundOwner,
  onLogin,
}: {
  title: string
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
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [mustReconnect, setMustReconnect] = useState(false)

  async function save() {
    if (pending || saved || !owner || user?.id !== owner.id) return
    setPending(true)
    setError('')
    try {
      gameId.current ??= crypto.randomUUID()
      await saveSoloVictory(user, victory, gameId.current)
      setSaved(true)
    } catch (reason) {
      setMustReconnect(reason instanceof AccountSessionError)
      setError(
        reason instanceof Error ? reason.message : 'Réessaie dans un instant.',
      )
    } finally {
      setPending(false)
    }
  }

  async function reconnect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!owner || pending) return
    const password = String(
      new FormData(event.currentTarget).get('password') ?? '',
    )
    setPending(true)
    setError('')
    try {
      const account = await loginAccount(owner.email, password)
      if (account.id !== owner.id)
        throw new Error('Reconnecte-toi avec le compte de cette partie.')
      onLogin(account)
      setMustReconnect(false)
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Réessaie dans un instant.',
      )
    } finally {
      setPending(false)
    }
  }

  if (owner === undefined) return null
  if (owner === null)
    return (
      <p>
        Connecte-toi avant ta prochaine partie pour pouvoir enregistrer ton
        résultat.
      </p>
    )
  const reconnectRequired = !saved && (mustReconnect || user?.id !== owner.id)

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
          <button className="button-secondary" type="submit" disabled={pending}>
            {pending ? 'Connexion…' : 'Se reconnecter'}
          </button>
        </form>
      ) : (
        <button
          className="button-secondary"
          type="button"
          onClick={save}
          disabled={pending || saved}
        >
          {pending ? 'Enregistrement…' : 'Enregistrer mon résultat'}
        </button>
      )}
      {saved && <p role="status">Résultat enregistré.</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
