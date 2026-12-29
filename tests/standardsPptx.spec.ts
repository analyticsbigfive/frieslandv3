import { describe, expect, it } from 'vitest'
import PptxGenJS from 'pptxgenjs'
import JSZip from 'jszip'
import { construireCriteres } from '../utils/criteresPerfectStore'
import {
  gradesSansQuantite, jugerDisponibilite, notesSimulees, referencesCles, type QuantitesStandards,
} from '../utils/disponibiliteStandards'
import { construirePresentationStandards, nomFichierStandards } from '../utils/standardsPptx'
import { entreeCriteres } from './fixtures/criteresPerfectStore'

const c = construireCriteres(entreeCriteres)
const seuil = (reference_produit_id: number, segment: string, grade: string, quantite_min: number) => ({ reference_produit_id, segment, grade, quantite_min })
const q: QuantitesStandards = {
  references: [
    { id: 1, nom: 'BR 150g', famille: 'EVAP', phare: true },
    { id: 2, nom: 'Pearl 380g', famille: 'EVAP', phare: false },
    { id: 3, nom: 'BR 15g', famille: 'IMP', phare: true },
    { id: 4, nom: 'Sans poids', famille: 'IMP', phare: false },
  ],
  seuils: [seuil(1, 'Boutique', 'A', 48), seuil(2, 'Boutique', 'A', 24), seuil(3, 'Boutique', 'A', 12), seuil(4, 'Boutique', 'A', 1), seuil(3, 'Pushcart', 'A', 2)],
  seuilsMt: [],
  poids: [{ reference_produit_id: 1, canal: 'GT', poids: 0.6 }, { reference_produit_id: 2, canal: 'GT', poids: 0.2 }, { reference_produit_id: 3, canal: 'GT', poids: 0.9 }],
}

const textes = async (criteres = c, quantites = q) => {
  const f = await construirePresentationStandards(PptxGenJS as any, criteres, quantites, new Date(2026, 11, 24)).write({ outputType: 'nodebuffer' }) as Buffer
  const zip = await JSZip.loadAsync(f)
  const noms = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
  return Promise.all(noms.map(async n => [...(await zip.file(n)!.async('string')).matchAll(/<a:t>([^<]*)/g)].map(m => m[1]).join(' ')))
}

describe('présentation des standards Perfect Store', () => {
  it('calcule la disponibilité comme la base : poids ramenés à la famille, une note par famille', () => {
    // EVAP 0,6 / 0,8 = 75 % ; IMP 100 % (la référence sans poids ne compte pas).
    expect(notesSimulees(q, 'Boutique', 'A', new Set([1, 3]))).toEqual({ evap: 75, imp: 100 })
    expect(notesSimulees(q, 'Boutique', 'A', new Set([2, 3]))).toEqual({ evap: 25, imp: 100 })
    expect(notesSimulees(q, 'Boutique', 'B', new Set([1]))).toEqual({})
    // EVAP 60 %, IMP 70 % : la moyenne (63 %) ne rattrape pas une famille sous sa note minimale.
    expect(jugerDisponibilite(c, { evap: 75, imp: 100 }).ok).toBe(true)
    expect(jugerDisponibilite(c, { evap: 25, imp: 100 }).ok).toBe(false)
    expect(jugerDisponibilite(c, {}).ok).toBe(false)
  })

  it('trouve la référence clé de chaque famille et les grades sans quantité', () => {
    expect(referencesCles(q, 'Boutique', 'A').map(r => r.nom)).toEqual(['BR 150g', 'BR 15g'])
    expect(gradesSansQuantite(c, q)).toEqual(['Boutique B'])
  })

  it('une slide par niveau et par type, avec les valeurs en vigueur', async () => {
    const s = await textes()
    expect(s).toHaveLength(1 + 2 + 4 + c.segments.length + 1)
    expect(s[0]).toContain('Standards en vigueur le 24 décembre 2026')
    expect(s[1]).toContain('Disponibilité Évaporé (EVAP) : note minimum 60 %')
    expect(s[1]).toContain('compté pour information, il ne bloque plus')
    expect(s[2]).toContain('Disponibilité : il faut EVAP 60 %, IMP 70 %, à tous les niveaux')
    expect(s[2]).toContain('BR 150g et BR 15g seulement EVAP 75 %, IMP 100 % Atteinte')
    expect(s[2]).toContain('Toutes sauf BR 150g EVAP 25 %, IMP 100 % Insuffisante')
    expect(s[6]).toContain('Flagship : la disponibilité (EVAP 60 %, IMP 70 %)')
    expect(s.join(' ')).not.toContain('assortiment minimum')
    expect(s[6]).toContain('Plus demandé')
    expect(s[8]).toContain('Si cette référence manque')
    expect(s[9]).toContain('Boutique B')
  })

  it('suit un critère modifié et supporte une base vide', async () => {
    const modifie = construireCriteres({ ...entreeCriteres, seuilsCategorie: [{ code: 'EVAP', seuil_min: 80 }, { code: 'IMP', seuil_min: 70 }] })
    const s = await textes(modifie)
    expect(s[6]).toContain('Flagship : la disponibilité (EVAP 80 %, IMP 70 %)')
    // BR 150g seule donne 75 % en EVAP : sous la nouvelle note minimale de 80 %.
    expect(s[2]).toContain('BR 150g et BR 15g seulement EVAP 75 %, IMP 100 % Insuffisante')
    const rien = construireCriteres({ niveaux: [], seuilsCategorie: [], assortiments: [], elements: [], standards: [], heros: [] })
    expect(await textes(rien, { references: [], seuils: [], seuilsMt: [], poids: [] })).toHaveLength(4)
  })

  it('nomme le fichier à la date du jour', () => {
    expect(nomFichierStandards(new Date(2026, 0, 5))).toBe('standards-perfect-store-2026-01-05.pptx')
  })
})
