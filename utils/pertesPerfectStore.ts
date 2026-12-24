// utils/pertesPerfectStore.ts
// Statuts Perfect Store perdus ou en baisse : textes « ce qui a changé » et
// « à corriger », à partir des lignes de perfect_store_pertes_filtre et
// mes_pertes_perfect_store (migration 20261222100000).
import { niveauPerfectStore } from './chartPalette'
import { libelleElement } from './criteresPerfectStore'

export const TYPE_CORRECTION = 'correction_perfect_store'

export type TypePerte = 'perdu' | 'baisse'

export interface ComparaisonPerte {
  dispo_min: number | null
  dispo_avant: number | null
  dispo_apres: number | null
  assortiment_avant: number | null
  assortiment_apres: number | null
  sku_presents: number | null
  sku_min: number | null
  /** Taux calculés sur le niveau perdu, pour les deux visites. */
  visibilite_avant: number | null
  visibilite_apres: number | null
  promotion_avant: number | null
  promotion_apres: number | null
  elements_perdus: string[]
  produits_perdus: string[]
  visibilite_manques: string[]
  promotion_manques: string[]
  produits_manques: string[]
  phares_manques: string[]
}

export interface PertePerfectStore {
  pdv_id: string
  nom_pdv: string | null
  type_pdv: string | null
  zone: string | null
  quartier: string | null
  type_perte: TypePerte
  niveau_avant: string
  niveau_apres: string | null
  visite_id: string
  date_visite: string
  date_reference: string
  date_perte: string
  action_ouverte: { id: string, statut: string, echeance: string | null } | null
  comparaison: ComparaisonPerte | null
}

export interface PertesPerfectStore {
  evalues: number
  perdus: number
  baisses: number
  progressions: number
  items: PertePerfectStore[]
}

const nombre = (v: number | null) => (v == null ? 'non calculé' : `${Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %`)

export function niveauPerte(code: string | null | undefined): string {
  return niveauPerfectStore(code)?.court ?? 'Non conforme'
}

export function libelleTypePerte(type: TypePerte): string {
  return type === 'perdu' ? 'Statut perdu' : 'Niveau en baisse'
}

/** « VIP → Core ». */
export function libellePassage(p: { niveau_avant?: string | null, niveau_apres?: string | null }): string {
  return `${niveauPerte(p.niveau_avant)} → ${niveauPerte(p.niveau_apres)}`
}

/** Ce qui a reculé entre la dernière visite au niveau perdu et la dernière visite. */
export function changementsPerte(c: ComparaisonPerte | null): string[] {
  if (!c) return []
  const out: string[] = []
  const recul = (libelle: string, avant: number | null, apres: number | null) => {
    if (avant != null && apres != null && Number(apres) < Number(avant)) out.push(`${libelle} : ${nombre(avant)} → ${nombre(apres)}`)
  }
  recul('Disponibilité', c.dispo_avant, c.dispo_apres)
  recul('Assortiment', c.assortiment_avant, c.assortiment_apres)
  recul('Visibilité', c.visibilite_avant, c.visibilite_apres)
  recul('Promotion', c.promotion_avant, c.promotion_apres)
  if (c.elements_perdus.length) out.push(`Éléments disparus : ${c.elements_perdus.map(libelleElement).join(', ')}`)
  if (c.produits_perdus.length) out.push(`Produits devenus indisponibles : ${c.produits_perdus.join(', ')}`)
  return out
}

/** Ce qu'il faut faire pour retrouver le niveau perdu. */
export function correctionsPerte(c: ComparaisonPerte | null): string[] {
  if (!c) return []
  const out: string[] = []
  for (const e of c.visibilite_manques) out.push(`Mettre en place : ${libelleElement(e)}`)
  for (const e of c.promotion_manques) {
    const nom = libelleElement(e)
    out.push(nom.toLowerCase() === 'promotion' ? 'Mettre en place la promotion' : `Mettre en place la promotion : ${nom}`)
  }
  if (c.phares_manques.length) out.push(`Remettre en rayon les références phares : ${c.phares_manques.join(', ')}`)
  if (c.dispo_min != null && c.dispo_apres != null && Number(c.dispo_apres) < Number(c.dispo_min)) {
    const produits = c.produits_manques.length ? ` : ${c.produits_manques.join(', ')}` : ''
    out.push(`Remonter la disponibilité de ${nombre(c.dispo_apres)} à ${nombre(c.dispo_min)}${produits}`)
  }
  const manquants = c.sku_min != null && c.sku_presents != null ? Number(c.sku_min) - Number(c.sku_presents) : 0
  if (manquants > 0) {
    out.push(`Ajouter ${manquants} référence${manquants > 1 ? 's' : ''} en rayon (${c.sku_presents} sur ${c.sku_min} au minimum)`)
  }
  return out
}
