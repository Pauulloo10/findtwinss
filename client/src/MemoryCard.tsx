import { cardFaces } from './cardFaces'
import type { CardFaceId } from './cardFaces'

type MemoryCardProps =
  | { state: 'hidden' }
  | { state: 'hidden' | 'revealed' | 'matched'; face: CardFaceId }

export function MemoryCard(props: MemoryCardProps) {
  const { state } = props
  const face = 'face' in props ? cardFaces[props.face] : undefined

  return (
    <span className={`memory-card memory-card--${state}`}>
      <span className="visually-hidden">
        {state === 'hidden' || !face
          ? 'face cachée'
          : `${state === 'matched' ? 'paire trouvée' : 'retournée'}, ${face.name}`}
      </span>
      <span className="memory-card__surface" aria-hidden="true">
        <span className="memory-card__back">
          <span className="memory-card__mark">✦ ✦</span>
        </span>
        {face && (
          <span className="memory-card__front">
            <img
              className="memory-card__image"
              src={face.image}
              alt=""
              width={720}
              height={720}
            />
            {state === 'matched' && (
              <span className="memory-card__match">✓</span>
            )}
          </span>
        )}
      </span>
    </span>
  )
}
