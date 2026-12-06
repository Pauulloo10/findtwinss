import { useEffect, useRef } from 'react'
import { Link } from 'react-router'

export function PauseDialog({
  onResume,
  onRestart,
}: {
  onResume: () => void
  onRestart: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      className="pause-dialog"
      ref={dialogRef}
      aria-labelledby="pause-title"
      onCancel={(event) => {
        event.preventDefault()
        onResume()
      }}
    >
      <h2 id="pause-title">Partie en pause</h2>
      <div className="pause-actions">
        <button className="button" type="button" onClick={onResume}>
          Reprendre
        </button>
        <button className="button-secondary" type="button" onClick={onRestart}>
          Recommencer
        </button>
        <Link className="text-link" to="/">
          Quitter
        </Link>
      </div>
    </dialog>
  )
}
