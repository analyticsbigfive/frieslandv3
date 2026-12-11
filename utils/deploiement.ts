// utils/deploiement.ts
// Déploiement pendant une visite : ce que le merchandiser a POSÉ (et non ce
// qu'il a constaté), les affiches et le branding réalisés, les cartons
// commandés. Ce sont les colonnes du rapport mensuel d'Atom (« Poses par
// type », « Affiches », « Branding », « Cartons ») qu'aucune saisie de l'app
// ne couvrait : data.visibilite.standards dit seulement si un élément est
// PRÉSENT, data.actions.pose_* seulement qu'il y a eu une pose.
//
// Deux sources, lues par deploiementVisite() :
//  - data.deploiement : saisi dans l'app (étape « Actions », 1.0.22) ;
//  - data.atom.{pose, affiche, branding, cartons} : visites importées du
//    fichier Excel d'Atom (scripts/lib/imports/routing-atom.mjs), des totaux
//    sans le détail par élément.
//
// Aucune dépendance Nuxt : module couvert par tests/deploiement.spec.ts.

/** Éléments posés, dans l'ordre des colonnes du rapport Atom. */
export const ELEMENTS_POSE = [
  { cle: 'maison_br', libelle: 'Maison BR' },
  { cle: 'grand_hanger', libelle: 'Grand Hanger' },
  { cle: 'mini_hanger', libelle: 'Mini Hanger' },
  { cle: 'wobbler', libelle: 'Wobblers' },
  { cle: 'nappe', libelle: 'Nappe' },
  { cle: 'parasol', libelle: 'Parasol' },
  { cle: 'emplacement_secondaire', libelle: 'Emplacement secondaire' },
] as const

export type ElementPose = typeof ELEMENTS_POSE[number]['cle']

/** data.deploiement d'une visite. Absent : rien de déclaré. */
export interface VisiteDeploiement {
  /** Nombre d'éléments posés, par élément. */
  poses: Partial<Record<ElementPose, number>>
  /** Affiches posées. */
  affiches: number
  /** Brandings réalisés. */
  branding: number
  /** Cartons commandés par le point de vente pendant la visite. */
  cartons: number
}

/** Compteurs d'une visite, quelle que soit la source. */
export interface CompteursDeploiement {
  source: 'app' | 'import' | null
  /** Total des poses (somme des éléments, ou total importé). */
  poses: number
  /** Détail par élément ; vide pour une visite importée (Atom ne donne qu'un total par ligne). */
  par_element: Partial<Record<ElementPose, number>>
  affiches: number
  branding: number
  cartons: number
}

export function deploiementVide(): VisiteDeploiement {
  return { poses: {}, affiches: 0, branding: 0, cartons: 0 }
}

/** Entier positif ou 0 (saisie vide, négative, texte). */
export function entierPositif(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * Version nettoyée à enregistrer : entiers positifs, éléments à 0 retirés.
 * Null quand tout est à 0 : la visite n'a pas de clé `deploiement`.
 */
export function nettoyerDeploiement(d: Partial<VisiteDeploiement> | null | undefined): VisiteDeploiement | null {
  if (!d) return null
  const poses: Partial<Record<ElementPose, number>> = {}
  for (const { cle } of ELEMENTS_POSE) {
    const n = entierPositif(d.poses?.[cle])
    if (n) poses[cle] = n
  }
  const propre = { poses, affiches: entierPositif(d.affiches), branding: entierPositif(d.branding), cartons: entierPositif(d.cartons) }
  const vide = !Object.keys(poses).length && !propre.affiches && !propre.branding && !propre.cartons
  return vide ? null : propre
}

/** Compteurs de déploiement d'une visite : saisie de l'app en priorité, sinon colonnes importées d'Atom. */
export function deploiementVisite(data: any): CompteursDeploiement {
  const saisi = data?.deploiement
  if (saisi && typeof saisi === 'object') {
    const par_element: Partial<Record<ElementPose, number>> = {}
    let poses = 0
    for (const { cle } of ELEMENTS_POSE) {
      const n = entierPositif(saisi.poses?.[cle])
      if (n) { par_element[cle] = n; poses += n }
    }
    return { source: 'app', poses, par_element, affiches: entierPositif(saisi.affiches), branding: entierPositif(saisi.branding), cartons: entierPositif(saisi.cartons) }
  }
  const atom = data?.atom
  if (atom && typeof atom === 'object') {
    return { source: 'import', poses: entierPositif(atom.pose), par_element: {}, affiches: entierPositif(atom.affiche), branding: entierPositif(atom.branding), cartons: entierPositif(atom.cartons) }
  }
  return { source: null, poses: 0, par_element: {}, affiches: 0, branding: 0, cartons: 0 }
}

/** Totaux de déploiement d'un ensemble de visites. */
export interface TotauxDeploiement {
  /** Visites qui portent un déploiement (saisi ou importé). */
  visites_renseignees: number
  visites_importees: number
  poses: number
  par_element: Record<ElementPose, number>
  affiches: number
  branding: number
  cartons: number
}

export function totauxDeploiement(datas: any[]): TotauxDeploiement {
  const t: TotauxDeploiement = {
    visites_renseignees: 0,
    visites_importees: 0,
    poses: 0,
    par_element: Object.fromEntries(ELEMENTS_POSE.map(e => [e.cle, 0])) as Record<ElementPose, number>,
    affiches: 0,
    branding: 0,
    cartons: 0,
  }
  for (const data of datas) {
    const c = deploiementVisite(data)
    if (!c.source) continue
    t.visites_renseignees++
    if (c.source === 'import') t.visites_importees++
    t.poses += c.poses
    for (const [cle, n] of Object.entries(c.par_element)) t.par_element[cle as ElementPose] += n || 0
    t.affiches += c.affiches
    t.branding += c.branding
    t.cartons += c.cartons
  }
  return t
}
