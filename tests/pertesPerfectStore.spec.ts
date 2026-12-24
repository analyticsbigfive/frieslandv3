import { describe, expect, it } from 'vitest'
import { changementsPerte, correctionsPerte, libellePassage, type ComparaisonPerte } from '../utils/pertesPerfectStore'
import { messageActionsPourMerchandiser, photoExigee } from '../utils/actionsCommerciales'

const base: ComparaisonPerte = {
  dispo_min: 95, dispo_avant: 100, dispo_apres: 100, assortiment_avant: 100, assortiment_apres: 100,
  sku_presents: 15, sku_min: 10, visibilite_avant: 100, visibilite_apres: 100, promotion_avant: null, promotion_apres: null,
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
  it('rupture : disponibilité, références phares et assortiment', () => {
    const c = { ...base, dispo_apres: 67, assortiment_apres: 90, sku_presents: 9, produits_perdus: ['BR 150g'], produits_manques: ['BR 150g'], phares_manques: ['BR 150g'] }
    expect(correctionsPerte(c)).toEqual([
      'Remettre en rayon les références phares : BR 150g',
      'Remonter la disponibilité de 67 % à 95 % : BR 150g',
      'Ajouter 1 référence en rayon (9 sur 10 au minimum)',
    ])
  })
  it('un produit manquant ne se corrige pas si le seuil est atteint', () => {
    expect(correctionsPerte({ ...base, dispo_apres: 96, produits_manques: ['Pearl 380g'] })).toEqual([])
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
