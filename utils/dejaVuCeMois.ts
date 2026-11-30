// utils/dejaVuCeMois.ts
// Avertissement « PDV déjà vu ce mois-ci » dès le choix du PDV dans le
// formulaire de visite (30/11/2026). Jusqu'ici, le merchandiser ne
// l'apprenait qu'APRÈS avoir enregistré la visite (mention « Déjà vu ce
// mois-ci, ne compte pas » posée par la base).
//
// Même règle que la base (visite_libre_apres_visite,
// supabase/nouveau/20261105180000_friesland_objectif_minimum_jour.sql) : un
// PDV compte une fois par mois civil pour un merchandiser. Il ne compte pas
// s'il a déjà été visité par lui ce mois-ci, ou s'il est prévu dans une AUTRE
// de ses tournées du mois (pas celle du jour, pas une tournée annulée).
//
// Abidjan est à UTC+0 : les dates de la base (AAAA-MM-JJ) se lisent telles
// quelles. Aucune dépendance Nuxt : module couvert par des tests unitaires.

/** Premier et dernier jour du mois d'un AAAA-MM-JJ. */
export function bornesDuMois(jourIso: string): { debut: string, fin: string } {
  const [a, m] = jourIso.split('-').map(Number)
  const dernier = new Date(Date.UTC(a, m, 0)).getUTCDate()
  const mm = String(m).padStart(2, '0')
  return { debut: `${a}-${mm}-01`, fin: `${a}-${mm}-${String(dernier).padStart(2, '0')}` }
}

/** « 12/11 » à partir d'un AAAA-MM-JJ ou d'un horodatage ISO. */
export function jourMois(dateIso: string): string {
  const [, m, j] = dateIso.slice(0, 10).split('-')
  return `${j}/${m}`
}

export interface DejaVu {
  /** Date (ISO) de la dernière visite du merchandiser à ce PDV ce mois-ci. */
  derniereVisite?: string | null
  /** Date (AAAA-MM-JJ) d'une autre tournée du mois où le PDV est prévu. */
  tourneePrevue?: string | null
}

/** Message à afficher, ou null si la visite comptera. */
export function messageDejaVu(d: DejaVu, aujourdhui: string): string | null {
  if (d.derniereVisite) {
    const jour = d.derniereVisite.slice(0, 10)
    const quand = jour === aujourdhui ? "aujourd'hui" : `le ${jourMois(jour)}`
    return `Vous avez déjà visité ce PDV ${quand}. Cette visite ne comptera pas dans votre objectif du mois.`
  }
  if (d.tourneePrevue) {
    const verbe = d.tourneePrevue < aujourdhui ? 'était prévu' : 'est prévu'
    return `Ce PDV ${verbe} dans votre tournée du ${jourMois(d.tourneePrevue)}. Cette visite ne comptera pas dans votre objectif du mois.`
  }
  return null
}
