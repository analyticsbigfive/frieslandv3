// utils/standardsPptx.ts
// Présentation « Standards Perfect Store » (24/12/2026), au format du Weekly
// Meeting : une slide par niveau et par type de point de vente. Tout vient des
// tables de paramétrage, titres compris : aucun critère n'est écrit ici.
//
// Les calculs de disponibilité suivent calculer_dispo_categorie (SQL) : dans
// une famille, chaque référence pèse son poids de vente ; la note est la moyenne
// arrondie des familles qui ont au moins un seuil pour le type et le grade.
import type PptxGenJS from 'pptxgenjs'
import {
  NIVEAUX_CROISSANTS, listeFrancaise, pctCritere,
  type CriteresPerfectStore, type NiveauCritere, type SegmentCritere,
} from './criteresPerfectStore'
import {
  BORD_LIGNE, C, MAITRE, MARGE, POLICE, TITRE_DECK, UTILE, note, preparerDeck, slideCouverture, sousTitre, tableau, titre, tuiles, vide,
  type Cellule, type Colonne, type Slide,
} from './pptx/charte'

// ---- Lignes lues en base -----------------------------------------------------

export interface ReferenceStandard { id: number, nom: string, famille: string, phare: boolean }
export interface SeuilStandard { reference_produit_id: number, segment: string, grade: string, quantite_min: number }
export interface SeuilMtStandard { reference_produit_id: number, segment_mt: string, quantite_min: number, facings: number }
export interface PoidsStandard { reference_produit_id: number, canal: string, poids: number }

export interface QuantitesStandards {
  references: ReferenceStandard[]
  seuils: SeuilStandard[]
  seuilsMt: SeuilMtStandard[]
  /** Poids de vente (base « taux_vente »), les seuls utilisés par le calcul. */
  poids: PoidsStandard[]
}

// ---- Calculs -----------------------------------------------------------------

const SEGMENT_MT = 'SupermarcheMT'

/** Segments de quantité (seuil_disponibilite) de chaque grille de visibilité. */
const SEGMENTS_QUANTITE: Record<string, { segment: string, libelle: string }[]> = {
  boutique: [{ segment: 'Boutique', libelle: 'Grade' }],
  superette: [{ segment: 'Minimarket', libelle: 'Grade' }],
  mt: [{ segment: SEGMENT_MT, libelle: 'Super' }],
  kiosque_aboki: [{ segment: 'Kiosque', libelle: 'Kiosque' }, { segment: 'Aboki', libelle: 'Aboki' }],
  pushcart: [{ segment: 'Pushcart', libelle: 'Grade' }],
  table_top: [{ segment: 'TableTop', libelle: 'Grade' }],
  porridge: [{ segment: 'Porridge', libelle: 'Grade' }],
}
const GRADE_MT: Record<string, string> = { A: 'Hypermarche', B: 'MoyenSuper', C: 'PetitSuper' }
const LIBELLE_FAMILLE: Record<string, string> = { EVAP: 'Évaporé', IMP: 'Poudre', SCM: 'Concentré sucré' }

const canalDe = (segment: string) => (segment === SEGMENT_MT ? 'MT' : 'GT')
const poidsDe = (q: QuantitesStandards, id: number, canal: string) =>
  Number(q.poids.find(p => p.reference_produit_id === id && p.canal === canal)?.poids ?? 0)

/** Références comptées pour ce type et ce grade : celles qui ont un seuil et un poids. */
export function referencesComptees(q: QuantitesStandards, segment: string, grade: string): ReferenceStandard[] {
  const ids = new Set(q.seuils.filter(s => s.segment === segment && s.grade === grade).map(s => s.reference_produit_id))
  return q.references.filter(r => ids.has(r.id) && q.poids.some(p => p.reference_produit_id === r.id && p.canal === canalDe(segment)))
}

/** Disponibilité (0-100) si seules les références `auSeuil` atteignent leur quantité ; null sans seuil. */
export function disponibiliteSimulee(q: QuantitesStandards, segment: string, grade: string, auSeuil: Set<number>): number | null {
  const refs = referencesComptees(q, segment, grade)
  const canal = canalDe(segment)
  const familles = [...new Set(refs.map(r => r.famille))].map((f) => {
    const membres = refs.filter(r => r.famille === f)
    const total = membres.reduce((t, r) => t + poidsDe(q, r.id, canal), 0)
    return total > 0 ? Math.round((100 * membres.filter(r => auSeuil.has(r.id)).reduce((t, r) => t + poidsDe(q, r.id, canal), 0)) / total) : null
  }).filter((v): v is number => v !== null)
  return familles.length ? Math.round(familles.reduce((t, v) => t + v, 0) / familles.length) : null
}

/** Niveau le plus haut permis par cette disponibilité seule ; null sous le premier niveau. */
export function niveauPermis(c: CriteresPerfectStore, dispo: number | null): NiveauCritere | null {
  if (dispo === null) return null
  return [...c.niveaux].sort((a, b) => b.rang - a.rang).find(n => dispo >= (n.dispoMin ?? 0)) ?? null
}

/** Pour chaque famille, la référence qui pèse le plus. */
export function referencesCles(q: QuantitesStandards, segment: string, grade: string): ReferenceStandard[] {
  const refs = referencesComptees(q, segment, grade)
  const canal = canalDe(segment)
  return [...new Set(refs.map(r => r.famille))].map(f =>
    refs.filter(r => r.famille === f).reduce((a, b) => (poidsDe(q, b.id, canal) > poidsDe(q, a.id, canal) ? b : a)))
}

interface ColonneGrade { segment: string, grade: string, libelle: string }

/** Grades connus d'un type : ceux qui ont des quantités ou un assortiment. */
function gradesDe(c: CriteresPerfectStore, q: QuantitesStandards, grille: string): ColonneGrade[] {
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

const libelleGrade = (sg: SegmentCritere, g: ColonneGrade) => (g.libelle.startsWith('Grade') ? `${sg.libelle} ${g.grade}` : g.libelle)

/** Types et grades qui ne peuvent atteindre aucun niveau, faute de quantités. */
export function gradesSansQuantite(c: CriteresPerfectStore, q: QuantitesStandards): string[] {
  return c.segments.flatMap(sg => gradesDe(c, q, sg.segment)
    .filter(g => !referencesComptees(q, g.segment, g.grade).length)
    .map(g => libelleGrade(sg, g)))
}

// ---- Slides -----------------------------------------------------------------

const enEntier = (c: CriteresPerfectStore) => c.niveaux.every(n => (n.visibiliteMin ?? 100) >= 100 && (n.promotionMin ?? 100) >= 100)
const croissants = (c: CriteresPerfectStore) => NIVEAUX_CROISSANTS.map(cle => c.niveaux.find(n => n.cle === cle)).filter((n): n is NiveauCritere => !!n)
const segmentsControles = (c: CriteresPerfectStore) => c.segments
  .filter(sg => (SEGMENTS_QUANTITE[sg.segment] ?? []).some(s => c.assortiments.some(a => a.segment === s.segment)))
  .map(sg => sg.libelle.toLowerCase())
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

function niveaux(pptx: PptxGenJS, c: CriteresPerfectStore) {
  const slide = pptx.addSlide({ masterName: MAITRE })
  titre(slide, 'Les niveaux Perfect Store', 'Ce que l’application contrôle à chaque visite')
  const liste = croissants(c)
  if (liste.length) {
    tuiles(pptx, slide, liste.map(n => ({
      libelle: `${n.libelle} : disponibilité minimum`,
      valeur: pctCritere(n.dispoMin),
      detail: `Visibilité ${pctCritere(n.visibiliteMin)} · Promotion ${pctCritere(n.promotionMin)}`,
    })), 1.45)
  }
  else {
    vide(slide, 'Aucun niveau défini dans les standards.', MARGE, 1.45, UTILE, 1.45)
  }
  sousTitre(slide, 'Comment l’application décide du niveau', MARGE, 3.2, UTILE)
  const phares = c.heros.length ? `, avec ${listeFrancaise(c.heros.map(h => h.nom))}` : ''
  const controles = segmentsControles(c)
  const regles: [string, string][] = [
    ['Disponibilité. ', 'Chaque référence doit atteindre une quantité minimum en rayon. En supermarché, il faut aussi assez de facings.'],
    ...(controles.length ? [[`Assortiment (${listeFrancaise(controles)}). `, `Un nombre minimum de références${phares}. Sinon : aucun niveau.`] as [string, string]] : []),
    ['Visibilité. ', enEntier(c) ? 'Tous les éléments exigés doivent être en place. S’il en manque un, le niveau n’est pas atteint.' : 'Les éléments exigés doivent être en place, au moins au pourcentage du niveau.'],
    ['Promotion. ', 'Contrôlée seulement si une promotion est en cours. Sans promotion, elle ne compte ni pour ni contre.'],
    ['Éléments facultatifs. ', 'Relevés pendant la visite, mais jamais bloquants.'],
    ['Résultat. ', 'Le point de vente reçoit le niveau le plus haut dont toutes les conditions sont remplies. Sinon, il est non conforme.'],
  ]
  slide.addText(regles.flatMap(([gras, texte], i) => [
    { text: gras, options: { bold: true, color: C.encre } },
    { text: texte, options: { color: C.texte, breakLine: i < regles.length - 1 } },
  ]), { x: MARGE, y: 3.6, w: UTILE, h: 3.1, fontFace: POLICE, fontSize: 14, valign: 'top', margin: 0, paraSpaceAfter: 8 })
}

const partPoids = (v: number) => (v > 0 && v < 0.01 ? '< 1 %' : `${Math.round(v * 100)} %`)

function disponibilite(pptx: PptxGenJS, c: CriteresPerfectStore, q: QuantitesStandards) {
  // Exemple : le premier type et grade qui a des quantités (Boutique A).
  const exemple = c.segments.flatMap(sg => gradesDe(c, q, sg.segment).map(g => ({ ...g, nom: libelleGrade(sg, g) })))
    .find(g => referencesComptees(q, g.segment, g.grade).length)
  const slide = pptx.addSlide({ masterName: MAITRE })
  if (!exemple) {
    titre(slide, 'Disponibilité')
    vide(slide, 'Aucune quantité minimum ou aucun poids défini.', MARGE, 1.45, UTILE, 2)
    return
  }
  const refs = referencesComptees(q, exemple.segment, exemple.grade)
  const cles = referencesCles(q, exemple.segment, exemple.grade)
  const tous = new Set(refs.map(r => r.id))
  const dispo = (ids: Set<number>) => disponibiliteSimulee(q, exemple.segment, exemple.grade, ids)
  const avecCles = dispo(new Set(cles.map(r => r.id)))
  titre(slide, `Disponibilité : ${pluriel(cles.length, 'référence')} ${cles.length > 1 ? 'donnent' : 'donne'} ${avecCles} % en ${exemple.nom.toLowerCase().replace(/ (\w)$/, m => m.toUpperCase())}`,
    'Chaque famille compte autant. Dans une famille, une référence pèse selon ses ventes')

  const gauche = 6
  sousTitre(slide, 'Poids de chaque référence dans sa famille', MARGE, 1.45, gauche)
  // Une référence sans seuil n'entre pas dans le calcul : poids ramenés aux références comptées.
  const part = (r: ReferenceStandard, segment: string, grade: string) => {
    const comptees = referencesComptees(q, segment, grade)
    if (!comptees.some(x => x.id === r.id)) return '—'
    const canal = canalDe(segment)
    const total = comptees.filter(x => x.famille === r.famille).reduce((t, x) => t + poidsDe(q, x.id, canal), 0)
    return total > 0 ? partPoids(poidsDe(q, r.id, canal) / total) : '—'
  }
  const lignes = q.references
  tableau(slide, [
    { titre: 'Famille', largeur: 1.5 }, { titre: 'Référence', largeur: 2.2 },
    { titre: exemple.nom, largeur: 1.4, align: 'right' }, { titre: 'Supermarché', largeur: 1.4, align: 'right' },
  ], lignes.map((r) => {
    const cle = cles.some(k => k.id === r.id)
    return [LIBELLE_FAMILLE[r.famille] ?? r.famille, { text: r.nom, bold: cle, color: C.encre }, { text: part(r, exemple.segment, exemple.grade), bold: cle, color: cle ? C.rouge : C.texte }, part(r, SEGMENT_MT, 'A')]
  }), { x: MARGE, y: 1.8, w: gauche }, { taille: lignes.length > 16 ? 9 : 11, hauteurLigne: Math.min(0.3, 4.8 / (lignes.length + 1)) })

  const x = MARGE + gauche + 0.45
  const w = UTILE - gauche - 0.45
  sousTitre(slide, `En ${exemple.nom} : ce que donne chaque situation`, x, 1.45, w)
  const situation = (texte: string, ids: Set<number>): Cellule[] => {
    const v = dispo(ids)
    return [texte, { text: v === null ? '—' : `${v} %`, bold: true, color: C.encre }, niveauPermis(c, v)?.libelle ?? { text: 'Aucun', color: C.baisse, bold: true }]
  }
  const sans = (id: number) => new Set([...tous].filter(t => t !== id))
  tableau(slide, [{ titre: 'Références au seuil', largeur: 3.4 }, { titre: 'Disponibilité', largeur: 1.1, align: 'right' }, { titre: 'Niveau possible', largeur: 1.3, align: 'right' }], [
    situation('Toutes', tous),
    situation(`${listeFrancaise(cles.map(r => r.nom))} ${cles.length > 1 ? 'seulement' : 'seule'}`, new Set(cles.map(r => r.id))),
    ...cles.map(r => situation(`Toutes sauf ${r.nom}`, sans(r.id))),
  ], { x, y: 1.8, w }, { taille: 11, hauteurLigne: 0.4 })
  note(slide, `Niveau possible selon la disponibilité seule : il faut aussi la visibilité et, s’il est contrôlé, l’assortiment.${c.heros.length ? ` « Sauf » : la référence est en rayon, mais sous sa quantité minimum. Si une référence phare (${listeFrancaise(c.heros.map(h => h.nom))}) est absente, aucun niveau.` : ''}`, x, 4.4, w, 0.8)
  sousTitre(slide, 'À faire sur le terrain', x, 5.3, w)
  slide.addText([
    `Contrôler d’abord ${listeFrancaise(cles.map(r => r.nom))}.`,
    'Compter les unités : une référence sous sa quantité minimum vaut zéro.',
    'En supermarché, compter aussi les facings.',
  ].map((t, i, a) => ({ text: t, options: { bullet: { indent: 12 }, breakLine: i < a.length - 1 } })), { x, y: 5.65, w, h: 1.1, fontFace: POLICE, fontSize: 12, color: C.texte, margin: 0, valign: 'top', paraSpaceAfter: 4 })
}

/** Un niveau : les éléments exigés pour chaque type, ce qui s'ajoute en rouge. */
function slideNiveau(pptx: PptxGenJS, c: CriteresPerfectStore, n: NiveauCritere, avant: NiveauCritere | null) {
  const slide = pptx.addSlide({ masterName: MAITRE })
  titre(slide, `${n.libelle} : ${pctCritere(n.dispoMin)} de disponibilité et les éléments ci-dessous`,
    avant ? `En rouge : ce qui s’ajoute par rapport à ${avant.libelle}` : 'Le premier niveau : en dessous, le point de vente est non conforme')
  if (!c.segments.length) {
    vide(slide, 'Aucune grille de visibilité paramétrée.', MARGE, 1.45, UTILE, 2)
    return
  }
  const retires = (sg: SegmentCritere) => [...sg.ecarts[n.cle].visibilite.retires, ...sg.ecarts[n.cle].promotion.retires]
  const avecRetires = !!avant && c.segments.some(sg => retires(sg).length)
  const colonnes: Colonne[] = [
    { titre: 'Type de point de vente', largeur: 2 }, { titre: 'Visibilité exigée', largeur: 5.6 }, { titre: 'Si une promotion est en cours', largeur: 3 },
    ...(avecRetires ? [{ titre: 'Plus demandé', largeur: 1.6 }] : []),
  ]
  const total = colonnes.reduce((t, k) => t + k.largeur, 0)
  const o = { fontFace: POLICE, fontSize: 12, valign: 'middle' as const, border: BORD_LIGNE, color: C.texte as string }
  const liste = (noms: string[], ajoutes: string[]): PptxGenJS.TableCell => ({
    text: noms.length
      ? noms.map((t, i) => ({ text: i < noms.length - 1 ? `${t}, ` : t, options: ajoutes.includes(t) ? { bold: true, color: C.rouge } : { color: C.texte } }))
      : [{ text: 'Rien d’exigé', options: { color: C.discret } }],
    options: o,
  })
  slide.addTable([
    colonnes.map(k => ({ text: k.titre, options: { ...o, bold: true, fill: { color: C.entete } } })),
    ...c.segments.map(sg => [
      { text: sg.libelle, options: { ...o, bold: true, color: C.encre } },
      liste(sg.exigences[n.cle].visibilite, avant ? sg.ecarts[n.cle].visibilite.ajoutes : []),
      liste(sg.exigences[n.cle].promotion, avant ? sg.ecarts[n.cle].promotion.ajoutes : []),
      ...(avecRetires ? [{ text: retires(sg).join(', ') || '—', options: { ...o, color: C.discret } }] : []),
    ]),
  ], { x: MARGE, y: 1.45, w: UTILE, colW: colonnes.map(k => (k.largeur * UTILE) / total), rowH: [0.36, ...c.segments.map(() => Math.min(0.54, 4.4 / c.segments.length))], margin: [0, 0.08, 0, 0.08] })
  const controles = segmentsControles(c)
  note(slide, [
    avecRetires ? `« Plus demandé » : exigé à ${avant!.libelle}, pas ici.` : '',
    'Les éléments facultatifs ne figurent pas ici.',
    controles.length ? `L’assortiment minimum s’applique aussi : ${listeFrancaise(controles)}.` : '',
  ].filter(Boolean).join(' '), MARGE, 6.4, UTILE, 0.45)
}

/** Un type de point de vente : la grille complète, et les quantités par grade. */
function slideType(pptx: PptxGenJS, c: CriteresPerfectStore, q: QuantitesStandards, sg: SegmentCritere) {
  const slide = pptx.addSlide({ masterName: MAITRE })
  const liste = croissants(c)
  const exiges = (n: NiveauCritere) => sg.exigences[n.cle].visibilite.length
  titre(slide, sg.libelle, liste.length
    ? `Éléments de visibilité exigés : ${liste.map(n => `${n.libelle} ${exiges(n)}`).join(', ')}`
    : undefined)
  const gauche = 7
  const LIEU = { exterieure: 'Extérieur', interieure: 'Intérieur', promotion: 'Promotion' } as const
  sousTitre(slide, 'Visibilité et promotion par niveau', MARGE, 1.35, gauche)
  const elements = [...sg.elements].sort((a, b) => Number(a.facultatif) - Number(b.facultatif))
  const mesure = (n: number) => ({ taille: n > 16 ? 10 : 11, hauteurLigne: Math.min(0.34, 4.85 / (n + 1)) })
  tableau(slide, [
    { titre: 'Élément', largeur: 2.7 }, { titre: 'Où', largeur: 1 },
    ...liste.map(n => ({ titre: n.libelle, largeur: 0.85, align: 'center' as const })),
  ], elements.map(e => [
    { text: e.facultatif ? `${e.nom} (facultatif)` : e.nom, bold: !e.facultatif, color: e.facultatif ? C.discret : C.encre },
    { text: LIEU[e.emplacement], color: C.discret },
    ...liste.map(n => (e.niveaux.includes(n.cle) ? { text: e.facultatif ? '○' : '●', color: e.facultatif ? C.discret : C.rouge } : '')),
  ]), { x: MARGE, y: 1.68, w: gauche }, mesure(elements.length))
  note(slide, '● exigé   ○ facultatif, jamais bloquant.   Promotion : contrôlée seulement si une promotion est en cours.', MARGE, 6.68, gauche, 0.27)

  const x = MARGE + gauche + 0.4
  const w = UTILE - gauche - 0.4
  const grades = gradesDe(c, q, sg.segment)
  const mt = grades.some(g => g.segment === SEGMENT_MT)
  sousTitre(slide, mt ? 'Minimum en rayon : quantité / facings' : 'Quantité minimum en rayon (unités)', x, 1.35, w)
  const comptees = new Map(grades.map(g => [g, new Set(referencesComptees(q, g.segment, g.grade).map(r => r.id))]))
  const refs = q.references.filter(r => grades.some(g => comptees.get(g)!.has(r.id)))
  if (!refs.length) {
    vide(slide, 'Aucune quantité définie : aucun niveau possible.', x, 1.68, w, 1.4)
    return
  }
  const quantite = (r: ReferenceStandard, g: ColonneGrade) => {
    if (!comptees.get(g)!.has(r.id)) return '—'
    const base = q.seuils.find(s => s.reference_produit_id === r.id && s.segment === g.segment && s.grade === g.grade)!
    const s = g.segment === SEGMENT_MT ? q.seuilsMt.find(m => m.reference_produit_id === r.id && m.segment_mt === GRADE_MT[g.grade]) : null
    return s ? `${s.quantite_min} / ${s.facings}` : String(base.quantite_min)
  }
  const assortiment = (g: ColonneGrade) => c.assortiments.find(a => a.segment === g.segment && a.grade === g.grade)
  const lignes: Cellule[][] = refs.map(r => [{ text: r.nom, bold: r.phare, color: C.encre }, ...grades.map(g => quantite(r, g))])
  if (grades.some(assortiment)) {
    lignes.push([{ text: 'Références présentes, min.', bold: true, color: C.rouge }, ...grades.map(g => ({ text: String(assortiment(g)?.min_sku_presents ?? '—'), bold: true, color: C.rouge }))])
  }
  // Hauteur réduite : la remarque tient sous le tableau, au-dessus du pied de page.
  const hauteurLigne = Math.min(0.34, 4.55 / (lignes.length + 1))
  tableau(slide, [{ titre: 'Référence', largeur: 2.2 }, ...grades.map(g => ({ titre: g.libelle, largeur: 0.95, align: 'right' as const }))], lignes, { x, y: 1.68, w }, { taille: 10, hauteurLigne })

  // Peu de références : dire ce que coûte l'absence d'une seule.
  const basMin = liste[0]?.dispoMin ?? 0
  const uneSeuleBloque = grades.filter(g => comptees.get(g)!.size).every(g => [...comptees.get(g)!].every((id) => {
    const reste = new Set([...comptees.get(g)!].filter(i => i !== id))
    return (disponibiliteSimulee(q, g.segment, g.grade, reste) ?? 0) < basMin
  }))
  const sansQuantite = grades.filter(g => !comptees.get(g)!.size).map(g => g.libelle)
  const remarques = [
    sansQuantite.length ? `${listeFrancaise(sansQuantite)} : aucune quantité définie, donc aucun niveau possible.` : '',
    uneSeuleBloque ? (refs.length > 1 ? 'S’il manque une seule de ces références, aucun niveau n’est atteint.' : 'Si cette référence manque, aucun niveau n’est atteint.') : '',
    refs.some(r => r.phare) ? `En gras : référence phare${grades.some(g => assortiment(g)?.heros_obligatoires) ? ', obligatoire' : ''}.` : '',
  ].filter(Boolean)
  if (remarques.length) note(slide, remarques.join(' '), x, 1.68 + hauteurLigne * (lignes.length + 1) + 0.12, w, 0.5)
}

function pointsAValider(pptx: PptxGenJS, c: CriteresPerfectStore, q: QuantitesStandards) {
  const slide = pptx.addSlide({ masterName: MAITRE })
  titre(slide, 'Points à valider', 'À remplir pendant la réunion')
  const lignes = gradesSansQuantite(c, q).slice(0, 7).map(nom => [{ text: nom, bold: true, color: C.encre }, 'Aucune quantité minimum : aucun niveau possible', '', ''] as Cellule[])
  while (lignes.length < 7) lignes.push(['', '', '', ''])
  tableau(slide, [{ titre: 'Sujet', largeur: 2.3 }, { titre: 'Standard actuel', largeur: 4 }, { titre: 'Proposition', largeur: 3.6 }, { titre: 'Décision', largeur: 2.4 }], lignes, { x: MARGE, y: 1.45, w: UTILE }, { taille: 12, hauteurLigne: 0.6 })
  note(slide, 'Après un changement de standard : lancer le recalcul complet dans l’application, sinon les anciens scores restent affichés.', MARGE, 6.5, UTILE, 0.35)
}

/** « standards-perfect-store-2026-12-24.pptx » (date locale). */
export function nomFichierStandards(jour: Date): string {
  const deux = (n: number) => String(n).padStart(2, '0')
  return `standards-perfect-store-${jour.getFullYear()}-${deux(jour.getMonth() + 1)}-${deux(jour.getDate())}.pptx`
}

export function construirePresentationStandards(Pptx: new () => PptxGenJS, c: CriteresPerfectStore, q: QuantitesStandards, jour: Date): PptxGenJS {
  const pptx = new Pptx()
  const date = jour.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  preparerDeck(pptx, `Standards Perfect Store — ${date}`, `${TITRE_DECK} · Standards Perfect Store · ${date}`)
  slideCouverture(pptx, {
    titre: 'Standards Perfect Store',
    sousTitre: 'Ce qu’il faut pour chaque niveau et chaque type de point de vente',
    precision: `Standards en vigueur le ${date}`,
    pied: 'FrieslandCampina · Bonnet Rouge',
  })
  niveaux(pptx, c)
  disponibilite(pptx, c, q)
  croissants(c).forEach((n, i, liste) => slideNiveau(pptx, c, n, i ? liste[i - 1] : null))
  c.segments.forEach(sg => slideType(pptx, c, q, sg))
  pointsAValider(pptx, c, q)
  return pptx
}
