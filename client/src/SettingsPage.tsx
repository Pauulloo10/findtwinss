import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { difficulties } from './gameBoard'
import type { Difficulty } from './gameBoard'
import type { GameMode, GamePreferences } from './gameConfiguration'
import type { User } from './authApi'
import { deleteSoloResults } from './leaderboardApi'

export function SettingsPage({
  preferences,
  user,
  onSave,
}: {
  preferences: GamePreferences | null | undefined
  user: User | null | undefined
  onSave: (preferences: GamePreferences) => Promise<void>
}) {
  const [draft, setDraft] = useState<GamePreferences>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const settings = draft ?? preferences

  function change(next: GamePreferences) {
    setDraft(next)
    setSaved(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings || pending) return

    setPending(true)
    setError('')
    setSaved(false)
    try {
      await onSave(settings)
      setDraft(undefined)
      setSaved(true)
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
      aria-labelledby="settings-title"
    >
      <h1 id="settings-title">Paramètres</h1>
      {settings ? (
        <form className="account-form" onSubmit={submit}>
          <fieldset className="settings-fields" disabled={pending}>
            <label>
              Mode préféré
              <select
                value={settings.mode}
                onChange={(event) =>
                  change({ ...settings, mode: event.target.value as GameMode })
                }
              >
                <option value="solo">Solo</option>
                <option value="duel">Duel local</option>
              </select>
            </label>
            <label>
              Difficulté préférée
              <select
                value={settings.difficulty}
                onChange={(event) =>
                  change({
                    ...settings,
                    difficulty: event.target.value as Difficulty,
                  })
                }
              >
                {Object.entries(difficulties).map(([id, { label }]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={settings.soundsEnabled}
                onChange={(event) =>
                  change({ ...settings, soundsEnabled: event.target.checked })
                }
              />
              Effets sonores
            </label>
          </fieldset>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          {saved && (
            <p role="status">
              {user
                ? 'Paramètres enregistrés dans ton compte.'
                : 'Paramètres appliqués pour cette visite.'}
            </p>
          )}
          <button className="button" type="submit" disabled={pending}>
            {pending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </form>
      ) : preferences === null ? (
        <p role="alert">
          Impossible de charger tes paramètres. Actualise la page pour
          réessayer.
        </p>
      ) : (
        <p role="status">Chargement des paramètres…</p>
      )}
      {user && <RemoveResults user={user} />}
      <Link className="text-link" to="/">
        Retour à l’accueil
      </Link>
    </section>
  )
}

function RemoveResults({ user }: { user: User }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await deleteSoloResults(user)
      dialog.current?.close()
      setRemoved(true)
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
      className="settings-results"
      aria-labelledby="settings-results-title"
    >
      <h2 id="settings-results-title">Mes résultats solo</h2>
      <button
        className="button-secondary"
        type="button"
        onClick={() => {
          setRemoved(false)
          setError('')
          dialog.current?.showModal()
        }}
      >
        Retirer mes résultats du classement
      </button>
      {removed && (
        <p role="status">Tes résultats ont été retirés du classement.</p>
      )}
      <dialog
        className="pause-dialog"
        ref={dialog}
        aria-labelledby="remove-results-title"
        aria-describedby="remove-results-description"
        onCancel={(event) => {
          if (pending) event.preventDefault()
        }}
      >
        <h2 id="remove-results-title">Retirer tes résultats solo ?</h2>
        <p id="remove-results-description">
          Toutes tes victoires enregistrées seront retirées du classement. Cette
          action est définitive.
        </p>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="pause-actions">
          <button
            className="button-secondary"
            type="button"
            disabled={pending}
            onClick={() => dialog.current?.close()}
          >
            Annuler
          </button>
          <button
            className="button"
            type="button"
            disabled={pending}
            onClick={remove}
          >
            {pending ? 'Suppression…' : 'Retirer les résultats'}
          </button>
        </div>
      </dialog>
    </section>
  )
}
