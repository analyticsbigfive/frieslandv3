// utils/criteresPerfectStore.ts
// Récapitulatif des critères Perfect Store (01/12/2026) : ce qu'il faut pour
// qu'un point de vente soit Basic, Core, VIP ou Flagship. Lu dans les tables
// de paramétrage (Paramètres › Standards Perfect Store), jamais codé en dur.
//
// Les règles décrites ici sont celles de la fonction SQL
// calculer_perfect_store_complet (source de vérité) :
//  - disponibilité (réunion du 29/12/2026) : chaque famille a une note, somme
//    des poids des références disponibles ; une référence est disponible si sa
//    quantité atteint le seuil du type de PDV (en MT : quantité ET facings).
//    Il faut EVAP >= 60 % et IMP >= 70 % (table seuil_disponibilite_categorie),
//    à tous les niveaux. La SCM n'a pas de seuil ;
//  - assortiment (nombre minimum de références présentes, références phares) :
//    calculé pour information, il ne bloque plus ;
//  - visibilité : 100 % des éléments exigés, les éléments facultatifs ne
//    bloquent pas ;
//  - promotion : contrôlée seulement si une promotion s'applique ;
//  - niveau retenu : le plus haut dont toutes les conditions passent.
//
// Utilisé par la page admin/perfect-store/criteres et par le Weekly Meeting
// (utils/weeklyMeetingPptx.ts). TypeScript pur : tests/criteresPerfectStore.spec.ts.
import { NIVEAUX_PS, niveauPerfectStore } from './chartPalette'
import { jugerCategories, texteSeuilsCategorie, type SeuilCategorie } from './perfectStore'

export type CleNiveau = typeof NIVEAUX_PS[number]['cle']

/** Du plus bas au plus haut : l'ordre de lecture des exigences. */
export const NIVEAUX_CROISSANTS: CleNiveau[] = ['BASIC', 'CORE', 'VIP', 'FLAGSHIP']

/** Grilles de visibilité (segment_visibilite_type_pdv.segment), dans l'ordre d'affichage. */
export const SEGMENTS_VISIBILITE = [
  { segment: 'boutique', libelle: 'Boutique' },
  { segment: 'superette', libelle: 'Superette' },
  { segment: 'mt', libelle: 'Supermarchés (MT)' },
  { segment: 'kiosque_aboki', libelle: 'Kiosque et aboki' },
  { segment: 'pushcart', libelle: 'Pushcart' },
  { segment: 'table_top', libelle: 'Table-top' },
  { segment: 'porridge', libelle: 'Porridge' },
] as const

// ---- Lignes lues en base -----------------------------------------------------

export interface LigneNiveau {
  code: string
  rang: number
  /** Ancien seuil de disponibilité par niveau : plus lu depuis le 29/12/2026. */
  dispo_rayon_min?: number | null
  visibilite_min: number | null
  promotion_min: number | null
}

export interface LigneAssortiment {
  segment: string
  grade: string
  sku_cibles: number | null
  min_sku_presents: number
  heros_obligatoires: boolean
}

export interface LigneElement {
  id: number
  nom: string
  pilier: string
  emplacement: string | null
  optionnel: boolean | null
  segment: string | null
}

export interface LigneStandard {
  segment: string | null
  niveau_perfect_store: string
  element_visibilite_id: number
  requis: boolean
}

export interface ReferencePhare {
  nom: string
  famille: string
}

export interface EntreeCriteres {
  niveaux: LigneNiveau[]
  /** Table seuil_disponibilite_categorie : note minimale par catégorie. */
  seuilsCategorie: SeuilCategorie[]
  assortiments: LigneAssortiment[]
  elements: LigneElement[]
  standards: LigneStandard[]
  heros: ReferencePhare[]
}

// ---- Récapitulatif -------------------------------------------------------------

export interface NiveauCritere {
  cle: CleNiveau
  libelle: string
  couleur: string
  rang: number
  visibiliteMin: number | null
  promotionMin: number | null
}

export type Emplacement = 'exterieure' | 'interieure' | 'promotion'

export interface ElementCritere {
  nom: string
  pilier: 'visibilite' | 'promotion'
  emplacement: Emplacement
  /** Facultatif : listé dans la grille mais ne bloque jamais le niveau. */
  facultatif: boolean
  /** Niveaux où l'élément figure dans la grille. */
  niveaux: CleNiveau[]
}

export interface ExigencesNiveau {
  /** Éléments exigés (bloquants), visibilité extérieure et intérieure. */
  visibilite: string[]
  /** Éléments de promotion exigés, contrôlés seulement si une promotion s'applique. */
  promotion: string[]
}

export interface Ecart {
  ajoutes: string[]
  retires: string[]
}

export interface EcartNiveau {
  visibilite: Ecart
  promotion: Ecart
}

export interface SegmentCritere {
  segment: string
  libelle: string
  elements: ElementCritere[]
  exigences: Record<CleNiveau, ExigencesNiveau>
  /** Par rapport au niveau du dessous (vide pour Basic : tout est dans `exigences.BASIC`). */
  ecarts: Record<CleNiveau, EcartNiveau>
}

export interface CriteresPerfectStore {
  /** Du plus haut (Flagship) au plus bas (Basic), comme les autres écrans. */
  niveaux: NiveauCritere[]
  /**
   * Disponibilité, la même à tous les niveaux : note minimale par catégorie
   * (EVAP 60 %, IMP 70 % ; SCM sans seuil). Ordre : EVAP, IMP, SCM.
   */
  seuilsCategorie: SeuilCategorie[]
  /** Minimum de références présentes : information, ne bloque plus un niveau. */
  assortiments: LigneAssortiment[]
  heros: ReferencePhare[]
  segments: SegmentCritere[]
}

/** « EVAP 60 %, IMP 70 % », ou « Non défini » sans seuil. */
export const texteSeuilsDisponibilite = (c: Pick<CriteresPerfectStore, 'seuilsCategorie'>): string =>
  texteSeuilsCategorie(c.seuilsCategorie) || 'Non défini'

const ACRONYMES = new Set(['BR', 'FC', 'TG', 'PLV', 'MT', 'GT'])

/** « FULL BRANDING » → « Full branding », « MAISON BR » → « Maison BR », « sign board » → « Sign board ». */
export function libelleElement(nom: string): string {
  const brut = String(nom || '').trim().replace(/\s+/g, ' ')
  if (!brut) return ''
  const toutMajuscules = brut === brut.toUpperCase() && /[A-Z]/.test(brut)
  const texte = toutMajuscules
    ? brut.toLowerCase().split(' ').map(mot => (ACRONYMES.has(mot.toUpperCase()) ? mot.toUpperCase() : mot)).join(' ')
    : brut
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

const emplacementDe = (e: LigneElement): Emplacement =>
  e.pilier === 'promotion' || e.emplacement === 'promotion'
    ? 'promotion'
    : e.emplacement === 'exterieure' ? 'exterieure' : 'interieure'

const ORDRE_EMPLACEMENT: Record<Emplacement, number> = { exterieure: 0, interieure: 1, promotion: 2 }

const vide = <T>(f: () => T): Record<CleNiveau, T> =>
  ({ BASIC: f(), CORE: f(), VIP: f(), FLAGSHIP: f() })

const nombre = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

export function construireCriteres(e: EntreeCriteres): CriteresPerfectStore {
  // Niveaux : codes de base (« FLAGSHIP STORE »…) ramenés aux clés de la palette.
  const niveaux: NiveauCritere[] = []
  for (const ligne of e.niveaux) {
    const n = niveauPerfectStore(ligne.code)
    if (!n || niveaux.some(x => x.cle === n.cle)) continue
    niveaux.push({
      cle: n.cle,
      libelle: n.court,
      couleur: n.couleur,
      rang: Number(ligne.rang) || 0,
      visibiliteMin: nombre(ligne.visibilite_min),
      promotionMin: nombre(ligne.promotion_min),
    })
  }
  niveaux.sort((a, b) => b.rang - a.rang)

  // Grille de chaque élément : niveaux où il est exigé (requis = true).
  const niveauxParElement = new Map<number, Set<CleNiveau>>()
  const segmentParElement = new Map<number, string>()
  for (const s of e.standards) {
    if (!s.requis) continue
    const n = niveauPerfectStore(s.niveau_perfect_store)
    if (!n) continue
    const set = niveauxParElement.get(s.element_visibilite_id) ?? new Set<CleNiveau>()
    set.add(n.cle)
    niveauxParElement.set(s.element_visibilite_id, set)
    if (s.segment) segmentParElement.set(s.element_visibilite_id, s.segment)
  }

  const parSegment = new Map<string, ElementCritere[]>()
  for (const el of e.elements) {
    const set = niveauxParElement.get(el.id)
    if (!set?.size) continue
    if (el.pilier !== 'visibilite' && el.pilier !== 'promotion') continue
    const segment = segmentParElement.get(el.id) ?? el.segment
    if (!segment) continue
    const liste = parSegment.get(segment) ?? []
    liste.push({
      nom: libelleElement(el.nom),
      pilier: el.pilier,
      emplacement: emplacementDe(el),
      facultatif: !!el.optionnel,
      niveaux: NIVEAUX_CROISSANTS.filter(c => set.has(c)),
    })
    parSegment.set(segment, liste)
  }

  const connus = SEGMENTS_VISIBILITE.map(s => s.segment as string)
  const autres = [...parSegment.keys()].filter(s => !connus.includes(s)).sort()
  const segments: SegmentCritere[] = [...connus, ...autres]
    .filter(segment => parSegment.has(segment))
    .map((segment) => {
      const elements = (parSegment.get(segment) ?? []).sort((a, b) =>
        ORDRE_EMPLACEMENT[a.emplacement] - ORDRE_EMPLACEMENT[b.emplacement] || a.nom.localeCompare(b.nom, 'fr'))
      const exigences = vide<ExigencesNiveau>(() => ({ visibilite: [], promotion: [] }))
      for (const el of elements) {
        if (el.facultatif) continue
        for (const c of el.niveaux) exigences[c][el.pilier === 'promotion' ? 'promotion' : 'visibilite'].push(el.nom)
      }
      const ecarts = vide<EcartNiveau>(() => ({ visibilite: { ajoutes: [], retires: [] }, promotion: { ajoutes: [], retires: [] } }))
      const ecart = (avant: string[], apres: string[]): Ecart => ({
        ajoutes: apres.filter(nom => !avant.includes(nom)),
        retires: avant.filter(nom => !apres.includes(nom)),
      })
      NIVEAUX_CROISSANTS.forEach((c, i) => {
        if (i === 0) return
        const avant = exigences[NIVEAUX_CROISSANTS[i - 1]]
        ecarts[c] = {
          visibilite: ecart(avant.visibilite, exigences[c].visibilite),
          promotion: ecart(avant.promotion, exigences[c].promotion),
        }
      })
      return {
        segment,
        libelle: SEGMENTS_VISIBILITE.find(s => s.segment === segment)?.libelle ?? libelleElement(segment.replace(/_/g, ' ')),
        elements,
        exigences,
        ecarts,
      }
    })

  const assortiments = [...e.assortiments].sort((a, b) =>
    a.segment.localeCompare(b.segment, 'fr') || a.grade.localeCompare(b.grade, 'fr'))

  const seuilsCategorie: SeuilCategorie[] = jugerCategories({}, e.seuilsCategorie).map(c => ({ code: c.code, seuil_min: c.seuil }))

  return { niveaux, seuilsCategorie, assortiments, heros: e.heros, segments }
}

/** « 85 % », ou « Non défini ». */
export function pctCritere(v: number | null): string {
  return v == null ? 'Non défini' : `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`
}

/** « Boutique, Minimarket » : segments où l'assortiment est contrôlé. */
export function segmentsAssortiment(c: CriteresPerfectStore): string[] {
  return [...new Set(c.assortiments.map(a => a.segment))]
}

/** « BR 150g et BR 15g ». */
export function listeFrancaise(noms: string[]): string {
  if (noms.length <= 1) return noms.join('')
  return `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`
}

// Pushcart, kiosque, table-top : l'unique élément de promotion s'appelle
// « Promotion » ; on évite « Promotion : Promotion ».
const seulementPromotion = (noms: string[]) => noms.length > 0 && noms.every(n => n.toLowerCase() === 'promotion')
const prefixePromotion = (noms: string[], texte: string) => (seulementPromotion(noms) ? texte.replace(/promotion/gi, 'Promotion') : `Promotion : ${texte}`)

/** Basic : « Affiche, Maison BR · Promotion : Standard ». */
export function texteExigences(x: ExigencesNiveau): string {
  const parties = [
    x.visibilite.length ? x.visibilite.join(', ') : '',
    x.promotion.length ? prefixePromotion(x.promotion, x.promotion.join(', ')) : '',
  ].filter(Boolean)
  return parties.length ? parties.join(' · ') : 'Rien d\'exigé'
}

/** Niveau supérieur : « + Wobler · Promotion : + Hotesses », « sans Affiche ». */
export function texteEcart(e: EcartNiveau): string {
  const morceau = (x: Ecart) => [
    x.ajoutes.length ? `+ ${x.ajoutes.join(', ')}` : '',
    x.retires.length ? `sans ${x.retires.join(', ')}` : '',
  ].filter(Boolean).join(' ; ')
  const visibilite = morceau(e.visibilite)
  const promotion = morceau(e.promotion)
  const parties = [visibilite, promotion ? prefixePromotion([...e.promotion.ajoutes, ...e.promotion.retires], promotion) : ''].filter(Boolean)
  return parties.length ? parties.join(' · ') : 'Rien de plus'
}
