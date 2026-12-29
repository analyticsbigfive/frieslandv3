import { describe, expect, it } from 'vitest'
import { RAISONS_NON_CONFORME, etapesNiveau, exigeesEnEntier, piliersPerfectStore } from '../utils/aidePerfectStore'
import { construireCriteres, libelleElement, type EntreeCriteres } from '../utils/criteresPerfectStore'
import { exempleDisponibilite, texteNotes, type QuantitesStandards } from '../utils/disponibiliteStandards'
import { construireRecap, type CompteNiveau } from '../utils/recapPerfectStore'
import { FALLBACK_VISIBILITY_ELEMENTS } from '../utils/visibilityStandards'
import { entreeCriteres } from './fixtures/criteresPerfectStore'

// Grille Porridge en vigueur après la migration du 24/12/2026.
const PORRIDGE: [string, string, string[]][] = [
  ['NAPPE', 'interieure', ['basic', 'core', 'vip', 'flagship']],
  ['TABLIER', 'interieure', ['core', 'vip', 'flagship']],
  ['PARASOLS', 'exterieure', ['vip', 'flagship']],
  ['Espace assis', 'exterieure', ['flagship']],
]
const entree: EntreeCriteres = {
  ...entreeCriteres,
  elements: [...entreeCriteres.elements, ...PORRIDGE.map(([nom, emplacement], i) => ({ id: 100 + i, nom, pilier: 'visibilite', emplacement, optionnel: false, segment: 'porridge' }))],
  standards: [...entreeCriteres.standards, ...PORRIDGE.flatMap(([, , niveaux], i) => niveaux.map(n => ({ segment: 'porridge', niveau_perfect_store: n, element_visibilite_id: 100 + i, requis: true })))],
}
const c = construireCriteres(entree)
const quantites: QuantitesStandards = {
  references: [{ id: 1, nom: 'BR 150g', famille: 'EVAP', phare: true }, { id: 2, nom: 'Pearl 380g', famille: 'EVAP', phare: false }],
  seuils: [{ reference_produit_id: 1, segment: 'Boutique', grade: 'A', quantite_min: 48 }, { reference_produit_id: 2, segment: 'Boutique', grade: 'A', quantite_min: 24 }],
  seuilsMt: [],
  poids: [{ reference_produit_id: 1, canal: 'GT', poids: 0.8 }, { reference_produit_id: 2, canal: 'GT', poids: 0.2 }],
}
const comptes: CompteNiveau[] = [
  { segment: 'porridge', niveau: 'VIP PERFECT STORE', nb_pdv: 1 },
  { segment: 'porridge', niveau: null, nb_pdv: 228 },
  { segment: 'boutique', niveau: 'FLAGSHIP STORE', nb_pdv: 9 },
]

describe('récapitulatif Perfect Store', () => {
  it('montre ce qui s\'ajoute à chaque niveau du Porridge', () => {
    const r = construireRecap(c, 'porridge', quantites, comptes)!
    expect(r.lignes.map(l => [l.libelle, l.ajoutes])).toEqual([
      ['Basic', ['Nappe']], ['Core', ['Tablier']], ['VIP', ['Parasols']], ['Flagship', ['Espace assis']],
    ])
    // La disponibilité ne dépend plus du niveau.
    expect(r.disponibilite).toBe('EVAP 60 %, IMP 70 %')
    expect(r.lignes.every(l => !l.retires.length)).toBe(true)
  })

  it('compte les points de vente du type choisi seulement', () => {
    const r = construireRecap(c, 'porridge', quantites, comptes)!
    expect(r.lignes.map(l => l.nbPdv)).toEqual([0, 0, 1, 0])
    expect([r.nonConformes, r.total]).toEqual([228, 229])
  })

  it('garde les règles quand le comptage ou les quantités manquent', () => {
    const r = construireRecap(c, 'porridge', null, null)!
    expect(r.lignes).toHaveLength(4)
    expect([r.lignes[0].nbPdv, r.nonConformes, r.total, r.sansQuantite]).toEqual([null, null, null, []])
    expect(construireRecap(c, 'inconnu', null, null)).toBeNull()
  })

  it('signale les éléments retirés, la promotion et les grades sans quantité', () => {
    const pushcart = construireRecap(c, 'pushcart', quantites, comptes)!
    expect(pushcart.lignes[3]).toMatchObject({ ajoutes: ['Full branding'], retires: ['Affiche'] })
    const boutique = construireRecap(c, 'boutique', quantites, comptes)!
    expect(boutique.lignes[2].promotion).toEqual(['Hotesses'])
    expect(boutique.sansQuantite).toEqual(['Boutique B'])
  })
})

describe('aide « Comment c\'est calculé »', () => {
  it('reprend les seuils et les niveaux en vigueur', () => {
    expect(piliersPerfectStore(c).map(p => p.titre)).toEqual(['Disponibilité', 'Visibilité', 'Promotion', 'Assortiment (information)'])
    expect(piliersPerfectStore(c)[0].texte).toContain('la même à tous les niveaux : EVAP 60 %, IMP 70 %.')
    expect(piliersPerfectStore(c)[3].note).toContain('ne bloque plus')
    expect(etapesNiveau(c)[0]).toContain('visibilité qui donne le niveau')
    expect(etapesNiveau(c)[1]).toContain('essaie d\'abord Flagship')
    expect(etapesNiveau(c)[2]).toBe('Sinon, elle essaie VIP, puis Core, puis Basic.')
    expect(RAISONS_NON_CONFORME.length).toBeGreaterThan(0)
    expect(exigeesEnEntier(c)).toBe(true)
  })

  it('calcule son exemple, et s\'en passe sans standard', () => {
    const e = exempleDisponibilite(c, quantites)!
    expect(e.nom).toBe('Boutique A')
    // BR 150g pèse 80 % de l'EVAP : seule, elle passe la note minimale de 60 % ; sans elle, non.
    expect(e.situations.map(s => [s.texte, texteNotes(s.categories), s.ok])).toEqual([
      ['Toutes', 'EVAP 100 %', true], ['BR 150g seule', 'EVAP 80 %', true], ['Toutes sauf BR 150g', 'EVAP 20 %', false],
    ])
    const vide = construireCriteres({ niveaux: [], seuilsCategorie: [], assortiments: [], elements: [], standards: [], heros: [] })
    expect(exempleDisponibilite(vide, quantites)).toBeNull()
    expect(etapesNiveau(vide)).toEqual([])
    expect(exigeesEnEntier(vide)).toBe(false)
  })
})

describe('noms des éléments (24/12/2026)', () => {
  it('liste de secours du formulaire à jour, codes inchangés', () => {
    const nom = (segment: string, code: string) => FALLBACK_VISIBILITY_ELEMENTS.find(e => e.segment === segment && e.code === code)
    expect(nom('superette', 'panneau_privilege')?.nom).toBe('Panneau privilège (standard & lumineux)')
    expect(nom('superette', 'sign_board')?.nom).toBe('Sign board (standard & lumineux)')
    expect(nom('boutique', 'panneau_privilege')?.nom).toBe('Panneau privilège')
    expect(nom('kiosque_aboki', 'maison_br')?.nom).toBe('Maison FC')
    expect(nom('boutique', 'maison_br')?.nom).toBe('Maison BR')
    expect(nom('porridge', 'espace_assis')).toMatchObject({ nom: 'Espace assis', emplacement: 'exterieure', optionnel: false })
  })

  it('garde les sigles en majuscules', () => {
    expect(libelleElement('MAISON FC')).toBe('Maison FC')
  })
})
