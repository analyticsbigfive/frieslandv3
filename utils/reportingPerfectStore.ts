// Reporting Perfect Store dans l'application mobile (commerciaux) :
//  - carte d'une visite : niveau atteint, notes par famille face à leur note
//    minimale, visibilité et critères manquants pour le niveau suivant ;
//  - état des lieux du périmètre : points de vente évalués, Perfect Stores par
//    niveau, à corriger, notes EVAP / IMP / SCM.
// Aucun calcul de score ici : les nombres viennent de la base
// (resultat_perfect_store, perfect_store_comparaison, dashboard_perfect_store_filtre).
import { niveauPerfectStore } from './chartPalette'
import { libelleElement } from './criteresPerfectStore'
import { disponibiliteAtteinte, jugerCategories, type SeuilCategorie } from './perfectStore'
import { correctionsPerte, type ComparaisonPerte } from './pertesPerfectStore'

export interface NiveauRang { code: string, rang: number }

/**
 * Niveau à viser après une visite : celui juste au-dessus du niveau atteint,
 * le premier niveau si la visite n'en a aucun. `null` au plus haut niveau.
 */
export function niveauSuivant(niveauActuel: string | null | undefined, niveaux: readonly NiveauRang[]): string | null {
  const tries = [...niveaux].sort((a, b) => a.rang - b.rang)
  if (!tries.length) return null
  const actuel = tries.find(n => n.code === niveauActuel)
  if (!actuel) return tries[0].code
  return tries.find(n => n.rang > actuel.rang)?.code ?? null
}

/** Notes d'une visite, telles qu'enregistrées dans resultat_perfect_store. */
export interface ResultatVisite {
  niveau: string | null
  score_global: number | null
  dispo_rayon_evap: number | null
  dispo_rayon_imp: number | null
  dispo_rayon_scm: number | null
  visibilite: number | null
  promotion: number | null
}

export interface FamilleVisite {
  code: string
  note: number
  seuil: number | null
  sousSeuil: boolean
  /** Produits sous leur quantité minimale (vide si la base ne les donne pas). */
  produitsManquants: string[]
}

export interface CarteVisitePerfectStore {
  /** « Basic », « Flagship »… ou « Non conforme ». */
  niveau: string
  atteint: boolean
  couleur: string | null
  /** Vrai si aucune famille n'a de note : type de point de vente sans quantité minimale. */
  nonEvaluable: boolean
  /** Libellé court du niveau visé (« Core ») ; null au plus haut niveau. */
  niveauVise: string | null
  /** null si la base ne dit pas (ancienne version) : on ne devine pas. */
  disponibiliteOk: boolean | null
  familles: FamilleVisite[]
  /** Taux de visibilité pour le niveau visé ; null si non calculé. */
  visibilite: number | null
  visibiliteManquants: string[]
  /** null = pas de promotion en cours pendant la visite. */
  promotion: number | null
  promotionManquants: string[]
  /** Phrases « à faire », les mêmes que pour une correction Perfect Store. */
  corrections: string[]
}

/**
 * Carte d'une visite. `comparaison` vient de perfect_store_comparaison(visite,
 * visite, niveau visé) ; sans elle (hors ligne, base pas à jour) la carte garde
 * le niveau et les notes enregistrées, sans les manques.
 */
export function carteVisite(
  resultat: ResultatVisite,
  seuils: readonly SeuilCategorie[],
  niveauVise: string | null,
  comparaison: ComparaisonPerte | null,
): CarteVisitePerfectStore {
  const connu = niveauPerfectStore(resultat.niveau)
  const parCode = new Map((comparaison?.categories ?? []).map(c => [c.code, c]))
  const notes = { evap: resultat.dispo_rayon_evap, imp: resultat.dispo_rayon_imp, scm: resultat.dispo_rayon_scm }
  const jugees = jugerCategories(notes, seuils)
  const familles: FamilleVisite[] = jugees.filter(c => c.note != null).map((c) => {
    const base = parCode.get(c.code)
    // La note minimale de la base l'emporte : c'est elle qui a servi au calcul.
    const seuil = base ? base.seuil : c.seuil
    const sousSeuil = seuil != null && Number(c.note) < Number(seuil)
    return { code: c.code, note: Number(c.note), seuil, sousSeuil, produitsManquants: sousSeuil ? (base?.produits_manques ?? []) : [] }
  })
  return {
    niveau: connu?.court ?? 'Non conforme',
    atteint: !!connu,
    couleur: connu?.couleur ?? null,
    nonEvaluable: !connu && !familles.length,
    niveauVise: niveauVise ? (niveauPerfectStore(niveauVise)?.court ?? niveauVise) : null,
    disponibiliteOk: comparaison?.dispo_ok_apres ?? (seuils.length ? disponibiliteAtteinte(notes, seuils) : null),
    familles,
    visibilite: comparaison ? comparaison.visibilite_apres : resultat.visibilite,
    visibiliteManquants: (comparaison?.visibilite_manques ?? []).map(libelleElement),
    promotion: comparaison ? comparaison.promotion_apres : resultat.promotion,
    promotionManquants: (comparaison?.promotion_manques ?? []).map(libelleElement),
    corrections: correctionsPerte(comparaison),
  }
}

// ---- État des lieux du périmètre ---------------------------------------------

export interface KpiEtatDesLieux {
  pdv_scores: number
  pdv_perfect_stores: number
  pdv_non_conformes: number
  pdv_acquis?: number
  pdv_additionnels?: number
  pdv_a_corriger?: number
  par_niveau: { niveau: string, nb_pdv: number }[]
  par_categorie: { categorie: string, disponibilite_pct: number | null }[]
}

export interface EtatDesLieux {
  evalues: number
  conformes: number
  nonConformes: number
  /** Absents tant que la base ne les calcule pas (migration du 29/12). */
  acquis: number | null
  additionnels: number | null
  aCorriger: number | null
  niveaux: { libelle: string, couleur: string | null, nb: number }[]
  /** Note moyenne de chaque famille sur le périmètre, face à sa note minimale. */
  familles: { code: string, note: number, seuil: number | null, sousSeuil: boolean }[]
}

export function etatDesLieux(kpi: KpiEtatDesLieux, seuils: readonly SeuilCategorie[]): EtatDesLieux {
  const notes: Record<string, number | null> = {}
  for (const c of kpi.par_categorie ?? []) notes[c.categorie.toLowerCase()] = c.disponibilite_pct
  return {
    evalues: Number(kpi.pdv_scores) || 0,
    conformes: Number(kpi.pdv_perfect_stores) || 0,
    nonConformes: Number(kpi.pdv_non_conformes) || 0,
    acquis: kpi.pdv_acquis ?? null,
    additionnels: kpi.pdv_additionnels ?? null,
    aCorriger: kpi.pdv_a_corriger ?? null,
    niveaux: (kpi.par_niveau ?? []).map((n) => {
      const connu = niveauPerfectStore(n.niveau)
      return { libelle: connu?.court ?? n.niveau, couleur: connu?.couleur ?? null, nb: Number(n.nb_pdv) || 0 }
    }),
    familles: jugerCategories(notes, seuils).filter(c => c.note != null)
      .map(c => ({ code: c.code, note: Number(c.note), seuil: c.seuil, sousSeuil: c.sousSeuil })),
  }
}
