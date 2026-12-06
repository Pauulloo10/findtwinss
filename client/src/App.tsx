import { useEffect, useRef, useState } from 'react'
import {
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
} from 'react-router'
import { BoardPage } from './BoardPage'
import { AccountPage, AuthPage } from './AccountPages'
import {
  loadCurrentUser,
  loadPreferences,
  savePreferences,
  sessionChangedEvent,
} from './authApi'
import type { User } from './authApi'
import { defaultGamePreferences } from './gameConfiguration'
import type { GamePreferences } from './gameConfiguration'
import { SettingsPage } from './SettingsPage'
import { ConfigurationPage } from './ConfigurationPage'
import { MemoryCard } from './MemoryCard'
import { difficulties } from './gameBoard'
import { LeaderboardPage } from './LeaderboardPage'

function Home() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">
          Retrouve <span>les paires</span>
        </h1>
        <p>Un jeu de mémoire en solo ou en duel local.</p>
        <Link className="button" to="/configuration">
          Jouer
        </Link>
      </div>

      <div className="hero-art" aria-hidden="true">
        <div className="hero-art__orbit" />
        <div className="hero-art__card hero-art__card--far">
          <MemoryCard state="revealed" face="lune" />
        </div>
        <div className="hero-art__card hero-art__card--near">
          <MemoryCard state="revealed" face="lune" />
        </div>
        <div className="hero-art__card hero-art__card--back">
          <MemoryCard state="hidden" />
        </div>
      </div>
    </section>
  )
}

function Rules() {
  return (
    <section className="document-page" aria-labelledby="rules-title">
      <h1 id="rules-title">Règles du jeu</h1>
      <p>
        Retourne deux cartes. Une paire identique reste visible. Si les cartes
        sont différentes, elles se retournent après une seconde. Attends la fin
        de la comparaison pour choisir une autre carte.
      </p>

      <h2>Solo chronométré</h2>
      <p>Trouve toutes les paires avant la fin du compte à rebours.</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Difficulté</th>
            <th scope="col">Paires</th>
            <th scope="col">Temps</th>
          </tr>
        </thead>
        <tbody>
          {Object.values(difficulties).map(
            ({ label, columns, rows, seconds }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{(columns * rows) / 2}</td>
                <td>{seconds} s</td>
              </tr>
            ),
          )}
        </tbody>
      </table>

      <h3>Calcul du score</h3>
      <ul>
        <li>Chaque paire trouvée rapporte 100 points.</li>
        <li>
          Une série ajoute 50 × (longueur de la série − 1) points pour la paire
          trouvée.
        </li>
        <li>
          Une erreur retire 10 points, sans descendre sous zéro, et remet la
          série à zéro.
        </li>
        <li>
          En cas de victoire, chaque seconde entière restante rapporte 5 points.
        </li>
        <li>
          Le total final est multiplié une seule fois selon la difficulté :{' '}
          {Object.values(difficulties)
            .map(
              ({ label, multiplier }) =>
                `${label} × ${multiplier.toLocaleString('fr-CA')}`,
            )
            .join(', ')}
          .
        </li>
      </ul>

      <h2>Duel local</h2>
      <p>
        Jouez à deux sur le même appareil. Une paire rapporte un point et permet
        de rejouer. Une erreur passe la main. La partie s’arrête quand toutes
        les paires ont été trouvées. Le joueur ayant le plus de paires gagne,
        avec une égalité si les deux joueurs ont le même total.
      </p>

      <Link className="text-link" to="/configuration">
        Jouer
      </Link>
    </section>
  )
}

export function App() {
  const { pathname } = useLocation()
  const [roundActive, setRoundActive] = useState(false)
  const [sessionError, setSessionError] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const [user, setUser] = useState<User | null>()
  const initialSessionRequest = useRef<AbortController | null>(null)
  const [guestPreferences, setGuestPreferences] = useState(
    defaultGamePreferences,
  )
  const [storedPreferences, setStoredPreferences] = useState<{
    sessionVersion: string
    value: GamePreferences | null
  }>()
  const sessionVersion = user?.sessionVersion
  const preferences =
    user === null
      ? guestPreferences
      : storedPreferences && storedPreferences.sessionVersion === sessionVersion
        ? storedPreferences.value
        : undefined

  function refreshSession() {
    initialSessionRequest.current?.abort()
    const controller = new AbortController()
    initialSessionRequest.current = controller
    setSessionError(false)
    void loadCurrentUser(controller.signal).then(
      (account) => {
        if (!controller.signal.aborted) setUser(account)
      },
      () => {
        if (!controller.signal.aborted) setSessionError(true)
      },
    )
  }

  useEffect(() => {
    function syncOtherTab(event: StorageEvent) {
      if (event.key === sessionChangedEvent) refreshSession()
    }
    refreshSession()
    window.addEventListener('storage', syncOtherTab)
    window.addEventListener(sessionChangedEvent, refreshSession)
    return () => {
      initialSessionRequest.current?.abort()
      window.removeEventListener('storage', syncOtherTab)
      window.removeEventListener(sessionChangedEvent, refreshSession)
    }
  }, [])

  useEffect(() => {
    if (!user) return
    const { sessionVersion } = user
    const controller = new AbortController()
    void loadPreferences(user, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted)
          setStoredPreferences({ sessionVersion, value })
      },
      () => {
        if (!controller.signal.aborted)
          setStoredPreferences({ sessionVersion, value: null })
      },
    )
    return () => controller.abort()
  }, [user])

  function updateUser(account: User | null) {
    initialSessionRequest.current?.abort()
    if (account?.sessionVersion !== sessionVersion)
      setStoredPreferences(undefined)
    setSessionError(false)
    setUser(account)
  }

  async function saveGamePreferences(value: GamePreferences) {
    if (user) {
      const saved = await savePreferences(user, value)
      setStoredPreferences((current) =>
        current?.sessionVersion === user.sessionVersion
          ? { sessionVersion: user.sessionVersion, value: saved }
          : current,
      )
    } else {
      setGuestPreferences(value)
    }
  }

  function confirmLeave(event: React.MouseEvent<HTMLAnchorElement>) {
    if (
      pathname === '/jouer' &&
      roundActive &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      !window.confirm('Quitter cette partie ? Ta progression sera perdue.')
    ) {
      event.preventDefault()
    }
  }

  useEffect(() => {
    if (previousPath.current !== pathname) {
      mainRef.current?.focus()
      previousPath.current = pathname
    }
  }, [pathname])

  return (
    <div className="site-shell">
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>

      <header className="site-header">
        <Link
          onClick={confirmLeave}
          className="wordmark"
          to="/"
          aria-label="FindTwins, accueil"
        >
          FindTwins
        </Link>
        <nav aria-label="Navigation principale">
          <NavLink onClick={confirmLeave} to="/regles">
            Règles
          </NavLink>
          <NavLink onClick={confirmLeave} to="/classement">
            Classement
          </NavLink>
          <NavLink onClick={confirmLeave} to="/parametres">
            Paramètres
          </NavLink>
          {user ? (
            <NavLink onClick={confirmLeave} to="/profil">
              Mon profil
            </NavLink>
          ) : (
            <NavLink onClick={confirmLeave} to="/connexion">
              Connexion
            </NavLink>
          )}
        </nav>
      </header>

      <main id="contenu" ref={mainRef} tabIndex={-1}>
        {sessionError && (
          <div className="document-page" role="alert">
            <p>Impossible de vérifier ta connexion.</p>
            <button
              className="button-secondary"
              type="button"
              onClick={refreshSession}
            >
              Réessayer
            </button>
            {user === undefined && (
              <button
                className="button-secondary"
                type="button"
                onClick={() => updateUser(null)}
              >
                Continuer en invité
              </button>
            )}
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/configuration"
            element={
              preferences === undefined ? (
                <p className="document-page" role="status">
                  Chargement des paramètres…
                </p>
              ) : (
                <ConfigurationPage
                  preferences={preferences ?? defaultGamePreferences}
                />
              )
            }
          />
          <Route
            path="/jouer"
            element={
              <BoardPage
                soundsEnabled={preferences?.soundsEnabled ?? false}
                user={user}
                onLogin={updateUser}
                onActiveChange={setRoundActive}
              />
            }
          />
          <Route
            path="/apercu"
            element={<Navigate to="/configuration" replace />}
          />
          <Route path="/regles" element={<Rules />} />
          <Route path="/classement" element={<LeaderboardPage />} />
          <Route
            path="/parametres"
            element={
              <SettingsPage
                key={sessionVersion ?? 'guest'}
                preferences={preferences}
                user={user}
                onSave={saveGamePreferences}
              />
            }
          />
          <Route
            path="/connexion"
            element={
              user ? (
                <Navigate to="/profil" replace />
              ) : (
                <AuthPage key="connexion" onLogin={updateUser} />
              )
            }
          />
          <Route
            path="/inscription"
            element={
              user ? (
                <Navigate to="/profil" replace />
              ) : (
                <AuthPage key="inscription" registration onLogin={updateUser} />
              )
            }
          />
          <Route
            path="/profil"
            element={
              <AccountPage
                key={sessionVersion ?? 'guest'}
                user={user}
                onUpdate={(updated) =>
                  setUser((current) =>
                    current?.sessionVersion === updated.sessionVersion
                      ? updated
                      : current,
                  )
                }
                onLogout={() => updateUser(null)}
              />
            }
          />
          <Route
            path="*"
            element={
              <section className="document-page">
                <h1>Page introuvable</h1>
                <Link className="text-link" to="/">
                  Retour à l’accueil
                </Link>
              </section>
            }
          />
        </Routes>
      </main>
    </div>
  )
}
