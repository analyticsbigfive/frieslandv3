import { describe, expect, it } from 'vitest'
import { changementsPerte, correctionsPerte, libellePassage, type ComparaisonPerte } from '../utils/pertesPerfectStore'
import { messageActionsPourMerchandiser, photoExigee } from '../utils/actionsCommerciales'

const categories = (evap: number | null, imp: number | null, manques: Record<string, string[]> = {}) => [
  { code: 'EVAP', seuil: 60, avant: 100, apres: evap, produits_manques: manques.EVAP ?? [] },
  { code: 'IMP', seuil: 70, avant: 100, apres: imp, produits_manques: manques.IMP ?? [] },
  { code: 'SCM', seuil: null, avant: null, apres: null, produits_manques: [] },
]
const base: ComparaisonPerte = {
  dispo_avant: 100, dispo_apres: 100, categories: categories(100, 100), dispo_ok_avant: true, dispo_ok_apres: true,
  assortiment_avant: 100, assortiment_apres: 100,
  sku_presents: 15, sku_min: null, visibilite_avant: 100, visibilite_apres: 100, promotion_avant: null, promotion_apres: null,
  elements_perdus: [], produits_perdus: [], visibilite_manques: [], promotion_manques: [], produits_manques: [], phares_manques: [],
}

describe('statuts Perfect Store perdus', () => {
  it('nomme le passage, non conforme compris', () => {
    expect(libellePassage({ niveau_avant: 'VIP PERFECT STORE', niveau_apres: 'CORE PERFECT STORE' })).toBe('VIP → Core')
    expect(libellePassage({ niveau_avant: 'FLAGSHIP STORE', niveau_apres: null })).toBe('Flagship → Non conforme')
  })
  it('visibilité : dit le recul et quoi remettre', () => {
    const c = { ...base, visibilite_apres: 71.43, elements_perdus: ['Affiche', 'Maison BR'], visibilite_manques: ['Affiche', 'Maison BR'] }
    expect(changementsPerte(c)).toEqual(['Visibilité : 100 % → 71 %', 'Éléments disparus : Affiche, Maison BR'])
    expect(correctionsPerte(c)).toEqual(['Mettre en place : Affiche', 'Mettre en place : Maison BR'])
  })
  it('rupture : la catégorie sous son seuil, avec ses produits ; plus d’assortiment ni de phares', () => {
    const c = {
      ...base, dispo_apres: 68, categories: categories(35, 100, { EVAP: ['BR 150g'] }), dispo_ok_apres: false,
      assortiment_apres: 90, sku_presents: 9, produits_perdus: ['BR 150g'], produits_manques: ['BR 150g'],
    }
    expect(changementsPerte(c)).toEqual(['Disponibilité EVAP : 100 % → 35 %', 'Produits devenus indisponibles : BR 150g'])
    expect(correctionsPerte(c)).toEqual(['Remonter la disponibilité EVAP de 35 % à 60 % : BR 150g'])
  })
  it('EVAP et IMP sous leur seuil : une ligne par catégorie', () => {
    const c = { ...base, categories: categories(59, 69, { EVAP: ['BR 150g'], IMP: ['BR 15g', 'BR tin 400g'] }) }
    expect(correctionsPerte(c)).toEqual([
      'Remonter la disponibilité EVAP de 59 % à 60 % : BR 150g',
      'Remonter la disponibilité IMP de 69 % à 70 % : BR 15g, BR tin 400g',
    ])
  })
  it('un produit manquant ne se corrige pas si le seuil de sa catégorie est atteint', () => {
    expect(correctionsPerte({ ...base, categories: categories(90, 76, { EVAP: ['Pearl 380g'], IMP: ['BR tin 900g'] }) })).toEqual([])
  })
  it('la SCM (sans seuil) et une catégorie sans note ne demandent rien', () => {
    const c = { ...base, categories: [
      { code: 'EVAP', seuil: 60, avant: null, apres: null, produits_manques: [] },
      { code: 'IMP', seuil: 70, avant: 100, apres: 100, produits_manques: [] },
      { code: 'SCM', seuil: null, avant: 100, apres: 0, produits_manques: ['Pearl 1kg'] },
    ] }
    expect(correctionsPerte(c)).toEqual([])
  })
  it('réponse d’une base pas encore migrée (sans « categories ») : aucune correction de disponibilité inventée', () => {
    const { categories: _c, ...ancien } = base
    expect(correctionsPerte({ ...ancien, dispo_apres: 10, phares_manques: ['BR 150g'], sku_min: 10, sku_presents: 2 })).toEqual([])
    expect(changementsPerte({ ...ancien, dispo_apres: 10 })).toEqual(['Disponibilité : 100 % → 10 %'])
  })
  it('ne présente pas une promotion non applicable comme un recul', () => {
    expect(changementsPerte({ ...base, promotion_avant: 100, promotion_apres: null })).toEqual([])
    expect(correctionsPerte(null)).toEqual([])
  })
  it('photo exigée pour les corrections seulement, corrections dans le message WhatsApp', () => {
    expect(photoExigee({ type_code: 'correction_perfect_store' })).toBe(true)
    expect(photoExigee({ type_code: 'activation_ssr' })).toBe(false)
    const msg = messageActionsPourMerchandiser('Awa', [{ type_code: 'correction_perfect_store', statut: 'a_faire', echeance: null, commentaire: null, corrections: ['Mettre en place : Affiche'], pdv: { nom_pdv: 'PDV 1' } }])
    expect(msg).toContain('- Mettre en place : Affiche')
  })
})
