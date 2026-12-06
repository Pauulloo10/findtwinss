import asteroide from './assets/cartes/asteroide.webp'
import comete from './assets/cartes/comete.webp'
import constellation from './assets/cartes/constellation.webp'
import fusee from './assets/cartes/fusee.webp'
import galaxie from './assets/cartes/galaxie.webp'
import lune from './assets/cartes/lune.webp'
import mars from './assets/cartes/mars.webp'
import nebuleuse from './assets/cartes/nebuleuse.webp'
import satellite from './assets/cartes/satellite.webp'
import saturne from './assets/cartes/saturne.webp'
import soleil from './assets/cartes/soleil.webp'
import telescope from './assets/cartes/telescope.webp'

export const cardFaces = {
  lune: { name: 'Lune', image: lune },
  saturne: { name: 'Saturne', image: saturne },
  comete: { name: 'Comète', image: comete },
  galaxie: { name: 'Galaxie spirale', image: galaxie },
  nebuleuse: { name: 'Nébuleuse annulaire', image: nebuleuse },
  soleil: { name: 'Soleil', image: soleil },
  mars: { name: 'Mars', image: mars },
  constellation: { name: 'Constellation', image: constellation },
  telescope: { name: 'Télescope', image: telescope },
  satellite: { name: 'Satellite', image: satellite },
  fusee: { name: 'Fusée', image: fusee },
  asteroide: { name: 'Astéroïde', image: asteroide },
} as const

export type CardFaceId = keyof typeof cardFaces
