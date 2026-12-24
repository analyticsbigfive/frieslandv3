// utils/pptx/charte.ts
// Mise en forme commune des présentations PowerPoint (Weekly Meeting, standards
// Perfect Store) : couleurs du back-office, police Calibri, tuiles, tableaux.
// Dans un sous-dossier : Nuxt n'importe pas ces noms courts partout.
import type PptxGenJS from 'pptxgenjs'
import type { Evolution } from '../weeklyMeeting'

export type Slide = PptxGenJS.Slide

export const L = 13.333
export const MARGE = 0.5
export const UTILE = L - 2 * MARGE
export const POLICE = 'Calibri'

export const C = {
  rouge: 'C8102E',
  rougeFonce: '8F0B21',
  encre: '0F172A',
  texte: '334155',
  discret: '64748B',
  trait: 'E2E8F0',
  fond: 'F8FAFC',
  entete: 'F1F5F9',
  blanc: 'FFFFFF',
  gris: 'CBD5E1',
  hausse: '15803D',
  baisse: 'B91C1C',
  alerte: 'B45309',
  alerteFond: 'FFFBEB',
} as const

export const hex = (c: string) => c.replace('#', '').toUpperCase()
export const MAITRE = 'CONTENU'
export const TITRE_DECK = 'Weekly Meeting Merchandising Agency'

export const entier = (n: number) => n.toLocaleString('fr-FR').replace(/[  ]/g, ' ')
export const jourMois = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
export const couper = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

export function titre(slide: Slide, texte: string, sousTitre?: string) {
  slide.addText(texte, { x: MARGE + 0.25, y: 0.38, w: UTILE - 0.25, h: 0.5, fontFace: POLICE, fontSize: 26, bold: true, color: C.encre, margin: 0, valign: 'middle' })
  if (sousTitre) {
    slide.addText(sousTitre, { x: MARGE + 0.25, y: 0.9, w: UTILE - 0.25, h: 0.32, fontFace: POLICE, fontSize: 13, color: C.discret, margin: 0, valign: 'middle' })
  }
}

export interface Tuile {
  libelle: string
  valeur: string
  detail?: string
  evolution?: Evolution
  /** Une hausse est une mauvaise nouvelle (alertes). */
  hausseDefavorable?: boolean
}

export function couleurEvolution(e: Evolution, hausseDefavorable = false): string {
  if (e.sens === 'hausse') return hausseDefavorable ? C.baisse : C.hausse
  if (e.sens === 'baisse') return hausseDefavorable ? C.hausse : C.baisse
  return C.discret
}

export const FLECHE: Record<Evolution['sens'], string> = { hausse: '▲ ', baisse: '▼ ', stable: '', inconnu: '' }

export function tuiles(pptx: PptxGenJS, slide: Slide, items: Tuile[], y: number, h = 1.45) {
  const ecart = 0.2
  const w = (UTILE - ecart * (items.length - 1)) / items.length
  items.forEach((t, i) => {
    const x = MARGE + i * (w + ecart)
    slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: C.fond }, line: { color: C.trait, width: 0.75 } })
    slide.addText(t.libelle, { x: x + 0.18, y: y + 0.12, w: w - 0.36, h: 0.3, fontFace: POLICE, fontSize: 11, color: C.discret, margin: 0, valign: 'middle' })
    slide.addText(t.valeur, { x: x + 0.18, y: y + 0.42, w: w - 0.36, h: 0.55, fontFace: POLICE, fontSize: 26, bold: true, color: C.encre, margin: 0, valign: 'middle', fit: 'shrink' })
    const lignes: PptxGenJS.TextProps[] = []
    if (t.evolution) {
      lignes.push({ text: `${FLECHE[t.evolution.sens]}${t.evolution.texte}`, options: { color: couleurEvolution(t.evolution, t.hausseDefavorable), bold: t.evolution.sens === 'hausse' || t.evolution.sens === 'baisse' } })
      if (t.evolution.sens !== 'inconnu') lignes.push({ text: ' vs S-1', options: { color: C.discret } })
    }
    if (t.detail) lignes.push({ text: `${lignes.length ? ' · ' : ''}${t.detail}`, options: { color: C.discret } })
    if (lignes.length) {
      slide.addText(lignes, { x: x + 0.18, y: y + h - 0.42, w: w - 0.36, h: 0.3, fontFace: POLICE, fontSize: 10, margin: 0, valign: 'middle', fit: 'shrink' })
    }
  })
}

export type Cellule = string | { text: string, bold?: boolean, color?: string, align?: 'left' | 'right' | 'center' }

export interface Colonne {
  titre: string
  largeur: number
  align?: 'left' | 'right' | 'center'
}

export const BORD_LIGNE: PptxGenJS.BorderProps[] = [{ type: 'none' }, { type: 'none' }, { type: 'solid', pt: 0.5, color: C.trait }, { type: 'none' }]

export function tableau(slide: Slide, colonnes: Colonne[], lignes: Cellule[][], pos: { x: number, y: number, w: number }, opts: { taille?: number, hauteurLigne?: number } = {}) {
  const taille = opts.taille ?? 10
  const total = colonnes.reduce((s, c) => s + c.largeur, 0)
  const colW = colonnes.map(c => (pos.w * c.largeur) / total)
  const entete: PptxGenJS.TableCell[] = colonnes.map(c => ({
    text: c.titre,
    options: { bold: true, color: C.texte, fill: { color: C.entete }, align: c.align ?? 'left', valign: 'middle', fontSize: taille, fontFace: POLICE, border: BORD_LIGNE },
  }))
  const corps: PptxGenJS.TableCell[][] = lignes.map(l => l.map((cellule, i) => {
    const c = typeof cellule === 'string' ? { text: cellule } : cellule
    return {
      text: c.text,
      options: { bold: c.bold, color: c.color ?? C.texte, align: c.align ?? colonnes[i]?.align ?? 'left', valign: 'middle', fontSize: taille, fontFace: POLICE, border: BORD_LIGNE },
    }
  }))
  slide.addTable([entete, ...corps], { x: pos.x, y: pos.y, w: pos.w, colW, rowH: opts.hauteurLigne ?? 0.3, margin: [0, 0.08, 0, 0.08] })
}

export function sousTitre(slide: Slide, texte: string, x: number, y: number, w: number) {
  slide.addText(texte, { x, y, w, h: 0.3, fontFace: POLICE, fontSize: 13, bold: true, color: C.encre, margin: 0, valign: 'middle' })
}

export function note(slide: Slide, texte: string, x: number, y: number, w: number, h = 0.4) {
  slide.addText(texte, { x, y, w, h, fontFace: POLICE, fontSize: 10, color: C.discret, margin: 0, valign: 'top' })
}

export function vide(slide: Slide, texte: string, x: number, y: number, w: number, h: number) {
  slide.addText(texte, { x, y, w, h, fontFace: POLICE, fontSize: 12, italic: true, color: C.discret, align: 'center', valign: 'middle', fill: { color: C.fond }, line: { color: C.trait, width: 0.75 } })
}

/** Format, thème et gabarit des slides de contenu. `pied` : texte en bas de chaque slide. */
export function preparerDeck(pptx: PptxGenJS, titreFichier: string, pied: string) {
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = titreFichier
  pptx.subject = TITRE_DECK
  pptx.company = 'FrieslandCampina'
  pptx.theme = { headFontFace: POLICE, bodyFontFace: POLICE }
  pptx.defineSlideMaster({
    title: MAITRE,
    background: { color: C.blanc },
    objects: [
      { rect: { x: MARGE, y: 0.38, w: 0.1, h: 0.5, fill: { color: C.rouge } } },
      { rect: { x: MARGE, y: 7.0, w: UTILE, h: 0.01, fill: { color: C.trait } } },
      { text: { text: pied, options: { x: MARGE, y: 7.05, w: UTILE - 1, h: 0.3, fontFace: POLICE, fontSize: 9, color: C.discret, margin: 0, valign: 'middle' } } },
    ],
    slideNumber: { x: L - MARGE - 0.6, y: 7.05, w: 0.6, h: 0.3, fontFace: POLICE, fontSize: 9, color: C.discret, align: 'right' },
  })
}

export function slideCouverture(pptx: PptxGenJS, t: { titre: string, sousTitre: string, precision?: string, pied: string }) {
  const slide = pptx.addSlide()
  slide.background = { color: C.rouge }
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 6.3, w: L, h: 1.2, fill: { color: C.rougeFonce }, line: { color: C.rougeFonce, width: 0 } })
  slide.addText(TITRE_DECK.toUpperCase(), { x: 0.8, y: 1.5, w: L - 1.6, h: 0.4, fontFace: POLICE, fontSize: 16, bold: true, color: 'FECDD3', charSpacing: 3, margin: 0 })
  slide.addText(t.titre, { x: 0.8, y: 2.0, w: L - 1.6, h: 1.3, fontFace: POLICE, fontSize: 60, bold: true, color: C.blanc, margin: 0, valign: 'middle', fit: 'shrink' })
  slide.addText(t.sousTitre, { x: 0.8, y: 3.45, w: L - 1.6, h: 0.5, fontFace: POLICE, fontSize: 24, color: C.blanc, margin: 0, valign: 'middle' })
  if (t.precision) {
    slide.addText(t.precision, { x: 0.8, y: 4.0, w: L - 1.6, h: 0.4, fontFace: POLICE, fontSize: 16, color: 'FECDD3', margin: 0, valign: 'middle' })
  }
  slide.addText(t.pied, { x: 0.8, y: 6.65, w: L - 1.6, h: 0.5, fontFace: POLICE, fontSize: 12, color: 'FECDD3', margin: 0, valign: 'middle' })
}
