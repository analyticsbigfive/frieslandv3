// utils/reperePdv.ts
// Repères pour retrouver un PDV sur le terrain depuis la tournée (07/12/2026) :
// « c'est juste écrit Diallo rue 44, pourtant les Diallo de la rue 44 sont
// nombreux ». La carte de la tournée montre maintenant la photo de la
// devanture et un bouton « Itinéraire » quand le PDV est géolocalisé.
//
// Aucune dépendance Nuxt : module couvert par des tests unitaires.
import { photosAffichables } from './visitePhotos'

interface PdvRepere {
  image_url?: string | null
  geolocation_lat?: number | string | null
  geolocation_lng?: number | string | null
}

/** Photo de la devanture affichable, sinon null (chemin AppSheet non migré, vide). */
export function photoPdv(pdv: PdvRepere | null | undefined): string | null {
  return photosAffichables([pdv?.image_url])[0] ?? null
}

/** Lien d'itinéraire Google Maps vers le PDV, sinon '' (pas de GPS). */
export function lienItineraire(pdv: PdvRepere | null | undefined): string {
  const lat = Number(pdv?.geolocation_lat)
  const lng = Number(pdv?.geolocation_lng)
  if (pdv?.geolocation_lat == null || pdv?.geolocation_lng == null) return ''
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return ''
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}
