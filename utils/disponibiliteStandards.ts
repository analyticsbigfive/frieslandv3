// utils/disponibiliteStandards.ts
// Quantités minimum et poids des références, et ce qu'ils donnent en
// disponibilité. Sert à la présentation (utils/standardsPptx.ts), à l'aide et au
// récapitulatif des pages Critères et Standards (24/12/2026).
//
// Les calculs suivent calculer_dispo_categorie (SQL, source de vérité) : dans
// une famille, chaque référence pèse son poids « taux revu » (fichier client du
// 27/12/2026, BASE_POIDS_SCORE). Chaque famille qui a au moins un seuil pour le
// type et le grade a sa note ; le magasin est bon en disponibilité si chaque
// note atteint le seuil de sa famille (réunion du 29/12/2026 : EVAP 60 %,
// IMP 70 %).
import { listeFrancaise, type CriteresPerfectStore, type SegmentCritere } from './criteresPerfectStore'
import { disponibiliteAtteinte, jugerCategories, type CategorieJugee } from './perfectStore'

// ---- Lignes lues en base -----------------------------------------------------

export interface ReferenceStandard { id: number, nom: string, famille: string, phare: boolean }
export interface SeuilStandard { reference_produit_id: number, segment: string, grade: string, quantite_min: number }
export interface SeuilMtStandard { reference_produit_id: number, segment_mt: string, quantite_min: number, facings: number }
export interface PoidsStandard { reference_produit_id: number, canal: string, poids: number }

export interface QuantitesStandards {
  references: ReferenceStandard[]
  seuils: SeuilStandard[]
  seuilsMt: SeuilMtStandard[]
  /** Poids « taux revus » (BASE_POIDS_SCORE), les seuls utilisés par le calcul. */
  poids: PoidsStandard[]
}

// ---- Calculs -----------------------------------------------------------------

export const SEGMENT_MT = 'SupermarcheMT'

/** Segments de quantité (seuil_disponibilite) de chaque grille de visibilité. */
export const SEGMENTS_QUANTITE: Record<string, { segment: string, libelle: string }[]> = {
  boutique: [{ segment: 'Boutique', libelle: 'Grade' }],
  superette: [{ segment: 'Minimarket', libelle: 'Grade' }],
  mt: [{ segment: SEGMENT_MT, libelle: 'Super' }],
  kiosque_aboki: [{ segment: 'Kiosque', libelle: 'Kiosque' }, { segment: 'Aboki', libelle: 'Aboki' }],
  pushcart: [{ segment: 'Pushcart', libelle: 'Grade' }],
  table_top: [{ segment: 'TableTop', libelle: 'Grade' }],
  porridge: [{ segment: 'Porridge', libelle: 'Grade' }],
}
export const GRADE_MT: Record<string, string> = { A: 'Hypermarche', B: 'MoyenSuper', C: 'PetitSuper' }

export const canalDe = (segment: string) => (segment === SEGMENT_MT ? 'MT' : 'GT')
export const poidsDe = (q: QuantitesStandards, id: number, canal: string) =>
  Number(q.poids.find(p => p.reference_produit_id === id && p.canal === canal)?.poids ?? 0)

/** Références comptées pour ce type et ce grade : celles qui ont un seuil et un poids. */
export function referencesComptees(q: QuantitesStandards, segment: string, grade: string): ReferenceStandard[] {
  const ids = new Set(q.seuils.filter(s => s.segment === segment && s.grade === grade).map(s => s.reference_produit_id))
  return q.references.filter(r => ids.has(r.id) && q.poids.some(p => p.reference_produit_id === r.id && p.canal === canalDe(segment)))
}

/**
 * Note de chaque famille (0-100) si seules les références `auSeuil` atteignent
 * leur quantité. Clés en minuscules (evap, imp, scm) ; famille sans seuil : absente.
 */
export function notesSimulees(q: QuantitesStandards, segment: string, grade: string, auSeuil: Set<number>): Record<string, number | null> {
  const refs = referencesComptees(q, segment, grade)
  const canal = canalDe(segment)
  const notes: Record<string, number | null> = {}
  for (const f of new Set(refs.map(r => r.famille))) {
    const membres = refs.filter(r => r.famille === f)
    const total = membres.reduce((t, r) => t + poidsDe(q, r.id, canal), 0)
    notes[f.toLowerCase()] = total > 0
      ? Math.round((100 * membres.filter(r => auSeuil.has(r.id)).reduce((t, r) => t + poidsDe(q, r.id, canal), 0)) / total)
      : null
  }
  return notes
}

/** Ces notes face aux seuils par catégorie : le détail, et le verdict. */
export function jugerDisponibilite(c: CriteresPerfectStore, notes: Record<string, number | null>): { categories: CategorieJugee[], ok: boolean } {
  return { categories: jugerCategories(notes, c.seuilsCategorie), ok: disponibiliteAtteinte(notes, c.seuilsCategorie) }
}

/** Pour chaque famille, la référence qui pèse le plus. */
export function referencesCles(q: QuantitesStandards, segment: string, grade: string): ReferenceStandard[] {
  const refs = referencesComptees(q, segment, grade)
  const canal = canalDe(segment)
  return [...new Set(refs.map(r => r.famille))].map(f =>
    refs.filter(r => r.famille === f).reduce((a, b) => (poidsDe(q, b.id, canal) > poidsDe(q, a.id, canal) ? b : a)))
}

export interface ColonneGrade { segment: string, grade: string, libelle: string }

/** Grades connus d'un type : ceux qui ont des quantités ou un assortiment. */
export function gradesDe(c: CriteresPerfectStore, q: QuantitesStandards, grille: string): ColonneGrade[] {
  return (SEGMENTS_QUANTITE[grille] ?? []).flatMap(({ segment, libelle }) => {
    const grades = new Set([
      ...q.seuils.filter(s => s.segment === segment).map(s => s.grade),
      ...c.assortiments.filter(a => a.segment === segment).map(a => a.grade),
    ])
    return [...grades].sort().map(grade => ({
      segment, grade, libelle: segment === SEGMENT_MT && grade === 'A' ? 'Hyper et super A' : `${libelle} ${grade}`,
    }))
  })
}

export const libelleGrade = (sg: SegmentCritere, g: ColonneGrade) => (g.libelle.startsWith('Grade') ? `${sg.libelle} ${g.grade}` : g.libelle)

/** Types et grades qui ne peuvent atteindre aucun niveau, faute de quantités. */
export function gradesSansQuantite(c: CriteresPerfectStore, q: QuantitesStandards): string[] {
  return c.segments.flatMap(sg => gradesDe(c, q, sg.segment)
    .filter(g => !referencesComptees(q, g.segment, g.grade).length)
    .map(g => libelleGrade(sg, g)))
}

export interface SituationDisponibilite {
  texte: string
  /** Familles notées pour ce type, avec leur seuil. */
  categories: CategorieJugee[]
  /** Vrai si chaque famille qui a un seuil l'atteint. */
  ok: boolean
}

/** « EVAP 35 %, IMP 100 % » : les familles notées. */
export const texteNotes = (categories: readonly CategorieJugee[]): string =>
  categories.filter(x => x.note != null).map(x => `${x.code} ${x.note} %`).join(', ') || 'Non calculée'

export interface ExempleDisponibilite {
  /** « Boutique A ». */
  nom: string
  segment: string
  grade: string
  /** Référence qui pèse le plus dans chaque famille. */
  cles: ReferenceStandard[]
  situations: SituationDisponibilite[]
}

/** Exemple chiffré : le premier type et grade qui a des quantités (Boutique A) ; null sans quantité. */
export function exempleDisponibilite(c: CriteresPerfectStore, q: QuantitesStandards): ExempleDisponibilite | null {
  const g = c.segments.flatMap(sg => gradesDe(c, q, sg.segment).map(x => ({ ...x, nom: libelleGrade(sg, x) })))
    .find(x => referencesComptees(q, x.segment, x.grade).length)
  if (!g) return null
  const cles = referencesCles(q, g.segment, g.grade)
  const tous = referencesComptees(q, g.segment, g.grade).map(r => r.id)
  const situation = (texte: string, ids: number[]): SituationDisponibilite =>
    ({ texte, ...jugerDisponibilite(c, notesSimulees(q, g.segment, g.grade, new Set(ids))) })
  return {
    nom: g.nom,
    segment: g.segment,
    grade: g.grade,
    cles,
    situations: [
      situation('Toutes', tous),
      situation(`${listeFrancaise(cles.map(r => r.nom))} ${cles.length > 1 ? 'seulement' : 'seule'}`, cles.map(r => r.id)),
      ...cles.map(r => situation(`Toutes sauf ${r.nom}`, tous.filter(id => id !== r.id))),
    ],
  }
}
