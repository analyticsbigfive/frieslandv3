import { describe, expect, it } from 'vitest'
import type { ComparaisonPerte } from '../utils/pertesPerfectStore'
import { carteVisite, etatDesLieux, niveauSuivant, type ResultatVisite } from '../utils/reportingPerfectStore'

const NIVEAUX = [
  { code: 'FLAGSHIP STORE', rang: 4 }, { code: 'BASIC PERFECT STORE', rang: 1 },
  { code: 'VIP PERFECT STORE', rang: 3 }, { code: 'CORE PERFECT STORE', rang: 2 },
]
const SEUILS = [{ code: 'EVAP', seuil_min: 60 }, { code: 'IMP', seuil_min: 70 }, { code: 'SCM', seuil_min: null }]

const resultat = (r: Partial<ResultatVisite> = {}): ResultatVisite => ({
  niveau: null, score_global: 50, dispo_rayon_evap: 65, dispo_rayon_imp: 76, dispo_rayon_scm: 0, visibilite: 100, promotion: null, ...r,
})
const comparaison = (c: Partial<ComparaisonPerte> = {}): ComparaisonPerte => ({
  dispo_avant: 47, dispo_apres: 47, dispo_ok_avant: true, dispo_ok_apres: true,
  categories: [
    { code: 'EVAP', seuil: 60, avant: 65, apres: 65, produits_manques: ['Pearl 380g'] },
    { code: 'IMP', seuil: 70, avant: 76, apres: 76, produits_manques: [] },
    { code: 'SCM', seuil: null, avant: 0, apres: 0, produits_manques: ['SCM 1kg'] },
  ],
  assortiment_avant: 100, assortiment_apres: 100, sku_presents: 4, sku_min: null,
  visibilite_avant: 100, visibilite_apres: 100, promotion_avant: null, promotion_apres: null,
  elements_perdus: [], produits_perdus: [], visibilite_manques: [], promotion_manques: [], produits_manques: [], phares_manques: [],
  ...c,
})

describe('niveau à viser après une visite', () => {
  it('le premier niveau si la visite n\'en a aucun, sinon celui juste au-dessus', () => {
    expect(niveauSuivant(null, NIVEAUX)).toBe('BASIC PERFECT STORE')
    expect(niveauSuivant('BASIC PERFECT STORE', NIVEAUX)).toBe('CORE PERFECT STORE')
    expect(niveauSuivant('VIP PERFECT STORE', NIVEAUX)).toBe('FLAGSHIP STORE')
  })

  it('rien à viser au plus haut niveau, ni sans référentiel', () => {
    expect(niveauSuivant('FLAGSHIP STORE', NIVEAUX)).toBeNull()
    expect(niveauSuivant(null, [])).toBeNull()
  })
})

describe('carte Perfect Store d\'une visite', () => {
  it('Basic atteint : notes face aux notes minimales, et ce qui manque pour Core', () => {
    const c = carteVisite(resultat({ niveau: 'BASIC PERFECT STORE' }), SEUILS, 'CORE PERFECT STORE',
      comparaison({ visibilite_apres: 67, visibilite_manques: ['FULL BRANDING'] }))
    expect(c).toMatchObject({ niveau: 'Basic', atteint: true, niveauVise: 'Core', disponibiliteOk: true, visibilite: 67, promotion: null })
    expect(c.familles.map(f => [f.code, f.note, f.seuil, f.sousSeuil])).toEqual([['EVAP', 65, 60, false], ['IMP', 76, 70, false], ['SCM', 0, null, false]])
    // La SCM n'a pas de note minimale : elle est affichée, sans produit réclamé.
    expect(c.familles.every(f => !f.produitsManquants.length)).toBe(true)
    expect(c.visibiliteManquants).toEqual(['Full branding'])
    expect(c.corrections).toEqual(['Mettre en place : Full branding'])
  })

  it('non conforme : la famille sous sa note minimale, avec ses produits', () => {
    const c = carteVisite(resultat({ dispo_rayon_evap: 33 }), SEUILS, 'BASIC PERFECT STORE', comparaison({
      dispo_ok_apres: false,
      categories: [
        { code: 'EVAP', seuil: 60, avant: 33, apres: 33, produits_manques: ['BR 150g'] },
        { code: 'IMP', seuil: 70, avant: 76, apres: 76, produits_manques: [] },
      ],
    }))
    expect(c).toMatchObject({ niveau: 'Non conforme', atteint: false, nonEvaluable: false, niveauVise: 'Basic', disponibiliteOk: false })
    expect(c.familles[0]).toEqual({ code: 'EVAP', note: 33, seuil: 60, sousSeuil: true, produitsManquants: ['BR 150g'] })
    expect(c.corrections).toEqual(['Remonter la disponibilité EVAP de 33 % à 60 % : BR 150g'])
  })

  it('promotion en cours : éléments de promotion manquants', () => {
    const c = carteVisite(resultat(), SEUILS, 'BASIC PERFECT STORE', comparaison({ promotion_apres: 0, promotion_manques: ['HOTESSES'] }))
    expect(c.promotion).toBe(0)
    expect(c.promotionManquants).toEqual(['Hotesses'])
  })

  it('Flagship : plus rien à viser', () => {
    const c = carteVisite(resultat({ niveau: 'FLAGSHIP STORE' }), SEUILS, null, comparaison())
    expect(c).toMatchObject({ niveau: 'Flagship', niveauVise: null, corrections: [] })
  })

  it('type de point de vente sans quantité minimale : non évaluable', () => {
    const c = carteVisite(resultat({ dispo_rayon_evap: null, dispo_rayon_imp: null, dispo_rayon_scm: null }), SEUILS, 'BASIC PERFECT STORE', null)
    expect(c).toMatchObject({ niveau: 'Non conforme', nonEvaluable: true, familles: [], disponibiliteOk: false })
  })

  it('sans la comparaison : garde le niveau et les notes, juge avec les notes minimales', () => {
    const c = carteVisite(resultat({ dispo_rayon_imp: 69, dispo_rayon_scm: null }), SEUILS, 'BASIC PERFECT STORE', null)
    expect(c.familles.map(f => [f.code, f.sousSeuil])).toEqual([['EVAP', false], ['IMP', true]])
    expect(c).toMatchObject({ disponibiliteOk: false, visibilite: 100, visibiliteManquants: [], corrections: [] })
    // Sans notes minimales connues, on ne devine pas le verdict.
    expect(carteVisite(resultat(), [], 'BASIC PERFECT STORE', null).disponibiliteOk).toBeNull()
  })
})

describe('état des lieux du périmètre', () => {
  const kpi = {
    pdv_scores: 120, pdv_perfect_stores: 9, pdv_non_conformes: 111, pdv_acquis: 14, pdv_additionnels: 3, pdv_a_corriger: 5,
    par_niveau: [{ niveau: 'FLAGSHIP STORE', nb_pdv: 1 }, { niveau: 'VIP PERFECT STORE', nb_pdv: 0 }, { niveau: 'CORE PERFECT STORE', nb_pdv: 2 }, { niveau: 'BASIC PERFECT STORE', nb_pdv: 6 }],
    par_categorie: [{ categorie: 'evap', disponibilite_pct: 62.4 }, { categorie: 'imp', disponibilite_pct: 58 }, { categorie: 'scm', disponibilite_pct: 12 }],
  }

  it('mêmes définitions que le tableau de bord', () => {
    const e = etatDesLieux(kpi, SEUILS)
    expect(e).toMatchObject({ evalues: 120, conformes: 9, nonConformes: 111, acquis: 14, additionnels: 3, aCorriger: 5 })
    expect(e.niveaux.map(n => [n.libelle, n.nb])).toEqual([['Flagship', 1], ['VIP', 0], ['Core', 2], ['Basic', 6]])
    expect(e.familles).toEqual([
      { code: 'EVAP', note: 62.4, seuil: 60, sousSeuil: false },
      { code: 'IMP', note: 58, seuil: 70, sousSeuil: true },
      { code: 'SCM', note: 12, seuil: null, sousSeuil: false },
    ])
  })

  it('base pas encore à jour : pas d\'acquis ni d\'à corriger, sans inventer de zéro', () => {
    const { pdv_acquis, pdv_additionnels, pdv_a_corriger, ...ancien } = kpi
    expect(etatDesLieux(ancien, SEUILS)).toMatchObject({ acquis: null, additionnels: null, aCorriger: null, conformes: 9 })
  })
})
