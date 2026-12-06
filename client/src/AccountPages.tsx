import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import {
  loginAccount,
  logoutAccount,
  registerAccount,
  updateNickname,
} from './authApi'
import type { User } from './authApi'

export function AuthPage({
  registration = false,
  onLogin,
}: {
  registration?: boolean
  onLogin: (user: User) => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { state } = useLocation()
  const title = registration ? 'Créer un compte' : 'Connexion'
  const action = registration ? 'S’inscrire' : 'Se connecter'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '')
    const password = String(form.get('password') ?? '')

    setError('')
    setPending(true)
    try {
      if (registration) {
        await registerAccount(
          email,
          password,
          String(form.get('nickname') ?? ''),
        )
        navigate('/connexion', { replace: true, state: { registered: true } })
      } else {
        onLogin(await loginAccount(email, password))
        navigate('/profil', { replace: true })
      }
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Réessaie dans un instant.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <section
      className="document-page account-page"
      aria-labelledby="account-title"
    >
      <h1 id="account-title">{title}</h1>
      {!registration && state?.registered === true && (
        <p role="status">Compte créé. Tu peux te connecter.</p>
      )}
      <form className="account-form" onSubmit={submit}>
        {registration && (
          <label>
            Pseudonyme
            <input
              name="nickname"
              autoComplete="nickname"
              minLength={2}
              maxLength={24}
              required
            />
          </label>
        )}
        <label>
          Courriel
          <input
            name="email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
          />
        </label>
        <label>
          Mot de passe
          <input
            name="password"
            type="password"
            autoComplete={registration ? 'new-password' : 'current-password'}
            minLength={registration ? 12 : undefined}
            maxLength={128}
            required
          />
          {registration && <small>12 caractères ou plus</small>}
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <button className="button" type="submit" disabled={pending}>
          {pending ? (registration ? 'Inscription…' : 'Connexion…') : action}
        </button>
      </form>
      <div className="account-links">
        <Link
          className="text-link"
          to={registration ? '/connexion' : '/inscription'}
        >
          {registration ? 'J’ai déjà un compte' : 'Créer un compte'}
        </Link>
        <Link className="text-link" to="/configuration">
          Jouer en invité
        </Link>
      </div>
    </section>
  )
}

export function AccountPage({
  user,
  onUpdate,
  onLogout,
}: {
  user: User | null | undefined
  onUpdate: (user: User) => void
  onLogout: () => void
}) {
  const [pending, setPending] = useState<'nickname' | 'logout' | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [nickname, setNickname] = useState<string>()

  if (user === null) return <Navigate to="/connexion" replace />

  async function logout() {
    if (pending || !user) return
    setError('')
    setSaved(false)
    setPending('logout')
    try {
      await logoutAccount(user)
      onLogout()
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Réessaie dans un instant.',
      )
    } finally {
      setPending(null)
    }
  }

  async function saveNickname(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !user) return

    setPending('nickname')
    setError('')
    setSaved(false)
    try {
      onUpdate(await updateNickname(user, nickname ?? user.nickname))
      setNickname(undefined)
      setSaved(true)
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Réessaie dans un instant.',
      )
    } finally {
      setPending(null)
    }
  }

  return (
    <section
      className="document-page account-page"
      aria-labelledby="account-title"
    >
      <h1 id="account-title">Mon profil</h1>
      {user ? (
        <>
          <dl className="account-details">
            <div>
              <dt>Courriel</dt>
              <dd>{user.email}</dd>
            </div>
          </dl>
          <form className="account-form" onSubmit={saveNickname}>
            <label>
              Pseudonyme
              <input
                name="nickname"
                autoComplete="nickname"
                value={nickname ?? user.nickname}
                minLength={2}
                maxLength={24}
                required
                disabled={Boolean(pending)}
                onChange={(event) => {
                  setNickname(event.target.value)
                  setSaved(false)
                }}
              />
            </label>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            {saved && <p role="status">Pseudonyme enregistré.</p>}
            <button
              className="button"
              type="submit"
              disabled={Boolean(pending)}
            >
              {pending === 'nickname'
                ? 'Enregistrement…'
                : 'Enregistrer le pseudonyme'}
            </button>
          </form>
          <div className="account-links">
            <Link className="text-link" to="/parametres">
              Paramètres
            </Link>
            <button
              className="button-secondary"
              type="button"
              disabled={Boolean(pending)}
              onClick={logout}
            >
              {pending === 'logout' ? 'Déconnexion…' : 'Se déconnecter'}
            </button>
          </div>
        </>
      ) : (
        <p role="status">Chargement du profil…</p>
      )}
    </section>
  )
}
