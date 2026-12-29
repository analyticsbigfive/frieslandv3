// Suivi du statut Perfect Store : acquis, additionnels, à corriger.
//
// Règle du client (réunion de décembre 2026). La référence est la fonction SQL
// dashboard_perfect_store_filtre (supabase/nouveau/20261229120000) : c'est elle
// que les écrans appellent. Ce fichier écrit la même règle en TypeScript pour
// la tester (tests/suiviPerfectStore.spec.ts). Change toujours les deux ensemble.

export interface VisiteSuivie {
  pdv_id: string
  /** Date de la visite, au format AAAA-MM-JJ (ou ISO complet). */
  date: string
  /** Résultat Perfect Store. `null` = visite sans relevé : elle est ignorée. */
  resultat: { niveau: string | null } | null
}

export interface SuiviPerfectStore {
  /** Points de vente déjà réussis au moins une fois, à la fin de la période. */
  acquis: number
  /** Points de vente dont la première réussite est dans la période. */
  additionnels: number
  /** Acquis dont la dernière visite évaluée, à la fin de la période, n'a plus de niveau. */
  aCorriger: number
  /** Le nombre d'avant : conformes à leur dernière visite évaluée DE la période. */
  conformesDerniereVisite: number
}

const jour = (d: string) => d.slice(0, 10)

/**
 * Compte les points de vente sur une période. `debut` et `fin` sont inclus
 * (AAAA-MM-JJ) ; `null` = pas de borne. La première réussite est cherchée dans
 * tout l'historique fourni, pas seulement dans la période.
 */
export function suiviPerfectStore(visites: VisiteSuivie[], debut: string | null, fin: string | null): SuiviPerfectStore {
  // Visites évaluées jusqu'à la fin de la période, de la plus ancienne à la plus récente.
  const evaluees = visites
    .filter(v => v.resultat && (fin == null || jour(v.date) <= fin))
    .sort((a, b) => a.date.localeCompare(b.date))

  const premiereReussite = new Map<string, string>()
  const dernierNiveau = new Map<string, string | null>()
  const dernierNiveauPeriode = new Map<string, string | null>()
  for (const v of evaluees) {
    const niveau = v.resultat!.niveau || null
    if (niveau && !premiereReussite.has(v.pdv_id)) premiereReussite.set(v.pdv_id, jour(v.date))
    dernierNiveau.set(v.pdv_id, niveau)
    if (debut == null || jour(v.date) >= debut) dernierNiveauPeriode.set(v.pdv_id, niveau)
  }

  const acquis = [...premiereReussite.keys()]
  return {
    acquis: acquis.length,
    additionnels: acquis.filter(p => debut == null || premiereReussite.get(p)! >= debut).length,
    aCorriger: acquis.filter(p => !dernierNiveau.get(p)).length,
    conformesDerniereVisite: [...dernierNiveauPeriode.values()].filter(Boolean).length,
  }
}
