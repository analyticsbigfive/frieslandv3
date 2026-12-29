// utils/recapPerfectStore.ts
// Récapitulatif d'un type de point de vente, à droite des pages Critères et
// Standards (24/12/2026) : ce qu'il faut en plus à chaque niveau, et combien de
// points de vente y sont. Affiché par components/RecapPerfectStore.vue.
import { niveauPerfectStore } from './chartPalette'
import { NIVEAUX_CROISSANTS, texteSeuilsDisponibilite, type CleNiveau, type CriteresPerfectStore } from './criteresPerfectStore'
import { gradesSansQuantite, type QuantitesStandards } from './disponibiliteStandards'

/** Ligne de perfect_store_niveaux_par_segment() ; niveau null = non conforme. */
export interface CompteNiveau { segment: string, niveau: string | null, nb_pdv: number }

export interface LigneRecap {
  cle: CleNiveau
  libelle: string
  couleur: string
  /** Éléments exigés ici et pas au niveau du dessous (à Basic : tous). */
  ajoutes: string[]
  /** Éléments exigés au niveau du dessous et plus ici. */
  retires: string[]
  /** Pareil, pour la promotion (contrôlée seulement s'il y en a une). */
  promotion: string[]
  /** null : compte non chargé. */
  nbPdv: number | null
}

export interface RecapSegment {
  libelle: string
  /** Note minimale par catégorie, la même à tous les niveaux : « EVAP 60 %, IMP 70 % ». */
  disponibilite: string
  /** Du plus bas (Basic) au plus haut (Flagship). */
  lignes: LigneRecap[]
  nonConformes: number | null
  total: number | null
  /** Grades sans quantité minimum : ils n'atteignent aucun niveau. */
  sansQuantite: string[]
}

export function construireRecap(
  c: CriteresPerfectStore, segment: string, q: QuantitesStandards | null, comptes: CompteNiveau[] | null,
): RecapSegment | null {
  const sg = c.segments.find(s => s.segment === segment)
  if (!sg) return null
  const duType = comptes?.filter(x => x.segment === segment) ?? null
  const compter = (garder: (x: CompteNiveau) => boolean) =>
    duType && duType.filter(garder).reduce((t, x) => t + Number(x.nb_pdv), 0)
  return {
    libelle: sg.libelle,
    disponibilite: texteSeuilsDisponibilite(c),
    lignes: NIVEAUX_CROISSANTS.flatMap((cle, i) => {
      const n = c.niveaux.find(x => x.cle === cle)
      if (!n) return []
      return [{
        cle,
        libelle: n.libelle,
        couleur: n.couleur,
        ajoutes: i ? sg.ecarts[cle].visibilite.ajoutes : sg.exigences[cle].visibilite,
        retires: i ? sg.ecarts[cle].visibilite.retires : [],
        promotion: i ? sg.ecarts[cle].promotion.ajoutes : sg.exigences[cle].promotion,
        nbPdv: compter(x => !!x.niveau && niveauPerfectStore(x.niveau)?.cle === cle),
      }]
    }),
    nonConformes: compter(x => !x.niveau),
    total: compter(() => true),
    sansQuantite: q ? gradesSansQuantite({ ...c, segments: [sg] }, q) : [],
  }
}
