import type { MouseEvent } from 'react'

export function confirmLeave(event: MouseEvent<HTMLAnchorElement>) {
  if (
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    !window.confirm('Quitter cette partie ? Ta progression sera perdue.')
  ) {
    event.preventDefault()
  }
}
