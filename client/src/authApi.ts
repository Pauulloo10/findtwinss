import { difficulties } from './gameBoard'
import type { Difficulty } from './gameBoard'
import type { GamePreferences } from './gameConfiguration'

export type User = {
  id: string
  email: string
  nickname: string
  sessionVersion: string
}

export const sessionChangedEvent = 'findtwins-session-changed'

export class AccountSessionError extends Error {}

function announceSessionChange() {
  try {
    localStorage.setItem(sessionChangedEvent, crypto.randomUUID())
  } catch {
    // The server checks session ownership even without cross-tab storage.
  }
}

export async function accountRequest(
  path: string,
  user: User,
  options: RequestInit = {},
  unavailable?: string,
) {
  const headers = new Headers(options.headers)
  headers.set('X-FindTwins-Session', user.sessionVersion)
  return request(path, { ...options, headers }, unavailable)
}

export async function request(
  path: string,
  options?: RequestInit,
  unavailable = 'Le service de compte est momentanément indisponible.',
) {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'same-origin',
  }).catch(() => {
    throw new Error(unavailable)
  })
  if (response.ok) return response

  const payload: unknown = await response.json().catch(() => null)
  const message =
    payload &&
    typeof payload === 'object' &&
    'error' in payload &&
    typeof payload.error === 'string'
      ? payload.error
      : unavailable
  if (
    options?.headers instanceof Headers &&
    options.headers.has('X-FindTwins-Session') &&
    [401, 409].includes(response.status)
  ) {
    window.dispatchEvent(new Event(sessionChangedEvent))
    throw new AccountSessionError(message)
  }
  throw new Error(message)
}

function write(
  method: 'POST' | 'PATCH',
  body?: Record<string, string | boolean>,
): RequestInit {
  return body
    ? {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    : { method }
}

async function readUser(response: Response): Promise<User> {
  const user: unknown = await response.json()
  if (
    user &&
    typeof user === 'object' &&
    'id' in user &&
    'email' in user &&
    'nickname' in user &&
    'sessionVersion' in user &&
    typeof user.sessionVersion === 'string' &&
    typeof user.id === 'string' &&
    typeof user.email === 'string' &&
    typeof user.nickname === 'string'
  ) {
    return {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      sessionVersion: user.sessionVersion,
    }
  }
  throw new Error('Le serveur a renvoyé un compte invalide.')
}

export async function loadCurrentUser(
  signal: AbortSignal,
): Promise<User | null> {
  const response = await fetch('/api/me', {
    signal,
    credentials: 'same-origin',
  })
  if (response.status === 401) return null
  if (!response.ok) throw new Error('Impossible de charger le compte.')
  return readUser(response)
}

export async function registerAccount(
  email: string,
  password: string,
  nickname: string,
) {
  await request('/auth/register', write('POST', { email, password, nickname }))
}

export async function loginAccount(email: string, password: string) {
  const user = await readUser(
    await request('/auth/login', write('POST', { email, password })),
  )
  announceSessionChange()
  return user
}

export async function logoutAccount(user: User) {
  await accountRequest('/auth/logout', user, write('POST'))
  announceSessionChange()
}

export async function updateNickname(user: User, nickname: string) {
  return readUser(
    await accountRequest('/me', user, write('PATCH', { nickname })),
  )
}

async function readPreferences(response: Response): Promise<GamePreferences> {
  const preferences: unknown = await response.json()
  if (
    preferences &&
    typeof preferences === 'object' &&
    'mode' in preferences &&
    'difficulty' in preferences &&
    'soundsEnabled' in preferences &&
    (preferences.mode === 'solo' || preferences.mode === 'duel') &&
    typeof preferences.difficulty === 'string' &&
    Object.hasOwn(difficulties, preferences.difficulty) &&
    typeof preferences.soundsEnabled === 'boolean'
  ) {
    return {
      mode: preferences.mode,
      difficulty: preferences.difficulty as Difficulty,
      soundsEnabled: preferences.soundsEnabled,
    }
  }
  throw new Error('Le serveur a renvoyé des paramètres invalides.')
}

export async function loadPreferences(user: User, signal: AbortSignal) {
  return readPreferences(
    await accountRequest('/me/preferences', user, { signal }),
  )
}

export async function savePreferences(
  user: User,
  preferences: GamePreferences,
) {
  return readPreferences(
    await accountRequest('/me/preferences', user, write('PATCH', preferences)),
  )
}
