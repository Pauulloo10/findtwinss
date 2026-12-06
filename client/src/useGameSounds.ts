import { useEffect, useRef } from 'react'
import type { createSession } from './gameSession'

export function useGameSounds(
  session: ReturnType<typeof createSession>,
  enabled: boolean,
) {
  const { round, matched, selected } = session.board
  const result = session.solo?.result ?? session.duel?.result ?? null
  const matches = matched.length
  const revealed = selected.length
  const previous = useRef({ round, result, matches, revealed })
  const playing = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    const before = previous.current
    previous.current = { round, result, matches, revealed }

    if (!enabled) {
      playing.current?.pause()
      return
    }
    if (before.round !== round) return

    let sound: string | undefined
    if (before.result === null && result !== null && result !== 'tie') {
      sound = result === 'lost' ? 'defaite' : 'victoire'
    } else if (matches > before.matches || revealed > before.revealed) {
      sound = 'retournement'
    }
    if (!sound) return

    playing.current?.pause()
    playing.current = new Audio(`${import.meta.env.BASE_URL}audio/${sound}.mp3`)
    void playing.current.play().catch(() => {})
  }, [round, result, matches, revealed, enabled])

  useEffect(() => () => playing.current?.pause(), [])
}
