# Ressources et crédits de FindTwins

## Cartes

Les douze illustrations de la collection **Observatoire nocturne** ont été générées pour FindTwins avec OpenAI ImageGen. Elles sont livrées en WebP transparent dans `client/src/assets/cartes/`. Le catalogue `client/src/cardFaces.ts` associe à chaque illustration un identifiant stable et un nom français utilisé pour le libellé accessible. Le dos commun à deux étoiles est réalisé dans le composant `MemoryCard` et ses styles CSS.

## Sons

Les trois effets ont été synthétisés pour FindTwins à partir d’ondes et de bruit générés. Les fichiers MP3 sont placés dans `client/public/audio/`.

| Fichier | Moment prévu |
| --- | --- |
| `retournement.mp3` | Retournement d’une carte |
| `victoire.mp3` | Victoire en solo ou victoire d’un joueur en duel |
| `defaite.mp3` | Expiration du temps en solo |

## Polices

Geist et IBM Plex Mono sont distribuées sous la licence SIL Open Font License 1.1. Les fichiers WOFF2 proviennent de Fontsource et sont livrés avec leur licence dans `client/public/fonts/`. [Geist](https://github.com/vercel/geist-font) · [IBM Plex](https://github.com/IBM/plex)
