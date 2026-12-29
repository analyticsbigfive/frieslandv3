import { describe, it, expect } from 'vitest'
import { BASE_POIDS_SCORE, calculerDisponibiliteRayon, estDisponible, libelleSansSeuil, normaliserTypePdv, scoreVisiteB, trouverParTypePdv, type PerfectStoreRefsB } from '../utils/perfectStore'

// Poids « TAUX REVU » du fichier client « BIG FIVE KPI UPDATE vf SEND » (onglets
// DISPONIBILITE, ligne 11). Ce sont les poids du calcul depuis le 29/12/2026
// (BASE_POIDS_SCORE). Identiques au seed taux_revu de
// supabase/nouveau/20260630120300_friesland_produits_disponibilite.sql.
// EVAP : 150g rouge, 150g bleu, 380g rouge, 380g bleu, GOLD, PEARL.
const POIDS_EVAP_GT = [0.65, 0.07, 0.05, 0.03, 0.10, 0.10]
const POIDS_EVAP_MT = [0.55, 0.12, 0.08, 0.05, 0.15, 0.05]
// IMP : BR 15g, Pouch 360g, Délice 15g, Délice Pouch 350g, tin 400g, tin 900g, tin 2500g.
const POIDS_IMP_GT = [0.76, 0.07, 0.05, 0.03, 0.05, 0.02, 0.02]
const POIDS_IMP_MT = [0.25, 0.16, 0.15, 0.10, 0.15, 0.12, 0.07]
// SCM : Pearl 1kg, BR 1kg.
const POIDS_SCM_GT = [0.9462, 0.0538]
const POIDS_SCM_MT = [0.30, 0.70]

// Relevés des trois PDV du fichier (lignes 14 à 16) : 1 = disponible.
const RELEVES_EVAP = [[0, 0, 1, 1, 1, 1], [0, 1, 1, 0, 1, 0], [1, 0, 1, 0, 1, 1]]
const RELEVES_IMP = [[0, 0, 1, 1, 1, 1, 0], [0, 1, 1, 0, 1, 0, 1], [1, 0, 1, 0, 1, 1, 0]]
const RELEVES_SCM = [[0, 0], [0, 1], [1, 0]]

/** Formule du fichier (lignes 21 à 23) : somme des poids des produits disponibles, en %. */
const notePure = (poids: number[], dispo: number[]) => poids.reduce((s, p, i) => s + p * dispo[i], 0) * 100
const moyenne = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

describe('note de disponibilité — exemples du fichier client (taux revus)', () => {
  const cas: [string, number[], number[][], number[], number][] = [
    ['EVAP GT', POIDS_EVAP_GT, RELEVES_EVAP, [28, 22, 90], 46.67],
    ['EVAP MT', POIDS_EVAP_MT, RELEVES_EVAP, [33, 35, 83], 50.33],
    ['IMP GT', POIDS_IMP_GT, RELEVES_IMP, [15, 19, 88], 40.67],
    ['IMP MT', POIDS_IMP_MT, RELEVES_IMP, [52, 53, 67], 57.33],
    ['SCM GT', POIDS_SCM_GT, RELEVES_SCM, [0, 5.38, 94.62], 33.33],
    ['SCM MT', POIDS_SCM_MT, RELEVES_SCM, [0, 70, 30], 33.33],
  ]
  it.each(cas)('%s : les trois PDV puis l’univers', (_nom, poids, releves, attendus, univers) => {
    const notes = releves.map(r => notePure(poids, r))
    notes.forEach((n, i) => expect(n).toBeCloseTo(attendus[i], 2))
    expect(moyenne(notes)).toBeCloseTo(univers, 2)
    // Le moteur arrondit chaque PDV à l'entier (calculer_dispo_categorie).
    releves.forEach((r, i) => expect(calculerDisponibiliteRayon(poids, r)).toBe(Math.round(attendus[i])))
  })
  it('les poids font 100 % par catégorie et par canal', () => {
    for (const poids of [POIDS_EVAP_GT, POIDS_EVAP_MT, POIDS_IMP_GT, POIDS_IMP_MT, POIDS_SCM_GT, POIDS_SCM_MT])
      expect(poids.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10)
  })
  it('par produit, EVAP : part des PDV où le produit est disponible (ligne 17)', () => {
    const parProduit = POIDS_EVAP_GT.map((_, i) => moyenne(RELEVES_EVAP.map(r => r[i])) * 100)
    expect(parProduit.map(v => Math.round(v))).toEqual([33, 33, 100, 33, 100, 67])
  })
})

describe('calculerDisponibiliteRayon — EVAP, commerce traditionnel (test d’acceptation)', () => {
  // Mêmes relevés qu'avant le 29/12 (92 / 14 / 91 avec les taux de vente).
  it('PDV 1 [1,0,1,1,1,1] → 93 %', () => {
    expect(calculerDisponibiliteRayon(POIDS_EVAP_GT, [1, 0, 1, 1, 1, 1])).toBe(93)
  })

  it('PDV 2 [0,1,1,0,1,0] → 22 % (le produit phare 150g rouge manque)', () => {
    expect(calculerDisponibiliteRayon(POIDS_EVAP_GT, [0, 1, 1, 0, 1, 0])).toBe(22)
  })

  it('PDV 3 [1,0,1,0,1,1] → 90 %', () => {
    expect(calculerDisponibiliteRayon(POIDS_EVAP_GT, [1, 0, 1, 0, 1, 1])).toBe(90)
  })
})

describe('calculerDisponibiliteRayon — cas limites', () => {
  it('tout disponible → 100 % (Σ poids = 1)', () => {
    expect(calculerDisponibiliteRayon(POIDS_EVAP_GT, [1, 1, 1, 1, 1, 1])).toBe(100)
  })

  it('rien disponible → 0 %', () => {
    expect(calculerDisponibiliteRayon(POIDS_EVAP_GT, [0, 0, 0, 0, 0, 0])).toBe(0)
  })

  it('longueurs incohérentes → erreur', () => {
    expect(() => calculerDisponibiliteRayon([1], [1, 0])).toThrow()
  })
})

describe('estDisponible — quantité ≥ seuil', () => {
  it('quantité au seuil → disponible (1)', () => {
    expect(estDisponible(24, 24)).toBe(1)
  })
  it('quantité sous le seuil → indisponible (0)', () => {
    expect(estDisponible(23, 24)).toBe(0)
  })
  it('quantité nulle → indisponible (0)', () => {
    expect(estDisponible(0, 1)).toBe(0)
  })
})

// ---- Système B : scoreVisiteB de bout en bout (pont -> poids -> seuils) ----
// Référentiel EVAP · GT · Boutique A, identique au seed + verif SQL Path 1.
const REFS_B: PerfectStoreRefsB = {
  correspondance: [
    { categorie_jsonb: 'evap', sku_key: 'br_gold', reference_nom: 'BR Gold 160g', role: 'soutien' },
    { categorie_jsonb: 'evap', sku_key: 'br_160g', reference_nom: 'BR 150g', role: 'phare' },
    { categorie_jsonb: 'evap', sku_key: 'brb_160g', reference_nom: 'BRB 150g', role: 'croissance' },
    { categorie_jsonb: 'evap', sku_key: 'br_400g', reference_nom: 'BR 380g', role: 'soutien' },
    { categorie_jsonb: 'evap', sku_key: 'brb_400g', reference_nom: 'BRB 380g', role: 'a_retirer' },
    { categorie_jsonb: 'evap', sku_key: 'pearl_400g', reference_nom: 'Pearl 380g', role: 'soutien' },
  ],
  poids: [
    // Taux revus (ceux du calcul) ; les taux de vente restent en base, hors calcul.
    { reference_nom: 'BR 150g', canal: 'GT', base_calcul: 'taux_revu', poids: 0.65 },
    { reference_nom: 'BRB 150g', canal: 'GT', base_calcul: 'taux_revu', poids: 0.07 },
    { reference_nom: 'BR 380g', canal: 'GT', base_calcul: 'taux_revu', poids: 0.05 },
    { reference_nom: 'BRB 380g', canal: 'GT', base_calcul: 'taux_revu', poids: 0.03 },
    { reference_nom: 'BR Gold 160g', canal: 'GT', base_calcul: 'taux_revu', poids: 0.10 },
    { reference_nom: 'Pearl 380g', canal: 'GT', base_calcul: 'taux_revu', poids: 0.10 },
    { reference_nom: 'BR 150g', canal: 'GT', base_calcul: 'taux_vente', poids: 0.749443117 },
    { reference_nom: 'BRB 150g', canal: 'GT', base_calcul: 'taux_vente', poids: 0.08421527549 },
    { reference_nom: 'BR 380g', canal: 'GT', base_calcul: 'taux_vente', poids: 0.04827634345 },
    { reference_nom: 'BRB 380g', canal: 'GT', base_calcul: 'taux_vente', poids: 0.005407986339 },
    { reference_nom: 'BR Gold 160g', canal: 'GT', base_calcul: 'taux_vente', poids: 0.009468528271 },
    { reference_nom: 'Pearl 380g', canal: 'GT', base_calcul: 'taux_vente', poids: 0.1031887494 },
  ],
  seuils: [
    { reference_nom: 'BR 150g', segment: 'Boutique', grade: 'A', quantite_min: 48 },
    { reference_nom: 'BRB 150g', segment: 'Boutique', grade: 'A', quantite_min: 24 },
    { reference_nom: 'BR 380g', segment: 'Boutique', grade: 'A', quantite_min: 24 },
    { reference_nom: 'BRB 380g', segment: 'Boutique', grade: 'A', quantite_min: 12 },
    { reference_nom: 'BR Gold 160g', segment: 'Boutique', grade: 'A', quantite_min: 24 },
    { reference_nom: 'Pearl 380g', segment: 'Boutique', grade: 'A', quantite_min: 24 },
  ],
  assortmentStandards: [
    { segment: 'Boutique', grade: 'A', sku_cibles: 6, min_sku_presents: 4, heros_obligatoires: true },
  ],
  segmentGrade: [{ type_pdv_nom: 'Boutique A', canal: 'GT', segment: 'Boutique', grade: 'A' }],
  visibilityElements: [
    { segment: 'boutique', code: 'affiche', nom: 'Affiche', pilier: 'visibilite', emplacement: 'exterieure', optionnel: false },
    { segment: 'boutique', code: 'standard', nom: 'Standard', pilier: 'promotion', emplacement: 'promotion', optionnel: false },
  ],
  visibilityStandards: [
    ...['flagship', 'vip', 'core', 'basic'].flatMap(niveau => [
      { segment: 'boutique' as const, niveau_perfect_store: niveau as 'flagship' | 'vip' | 'core' | 'basic', element_code: 'affiche', requis: true },
      { segment: 'boutique' as const, niveau_perfect_store: niveau as 'flagship' | 'vip' | 'core' | 'basic', element_code: 'standard', requis: true },
    ]),
  ],
  visibilitySegmentMap: [{ type_pdv_nom: 'Boutique A', segment: 'boutique' }],
  niveaux: [
    { code: 'FLAGSHIP STORE', rang: 4, dispo_rayon_min: 95, visibilite_min: 100, promotion_min: 100 },
    { code: 'VIP PERFECT STORE', rang: 3, dispo_rayon_min: 85, visibilite_min: 100, promotion_min: 100 },
    { code: 'CORE PERFECT STORE', rang: 2, dispo_rayon_min: 75, visibilite_min: 100, promotion_min: 100 },
    { code: 'BASIC PERFECT STORE', rang: 1, dispo_rayon_min: 60, visibilite_min: 100, promotion_min: 100 },
  ],
}
const pdvBoutiqueA = { sous_categorie_pdv: 'Boutique A' }
const mkData = (q: Record<string, number>, standards: Record<string, boolean> = { affiche: true }, promotionApplicable = false): any => ({
  produits: { evap: { quantites: q } },
  visibilite: { standards, promotion_applicable: promotionApplicable },
})

describe('scoreVisiteB — EVAP GT Boutique A (Système B, bout en bout)', () => {
  it('V1 → dispo EVAP 93, niveau VIP', () => {
    const r = scoreVisiteB(mkData({ br_160g: 48, brb_160g: 0, br_400g: 24, brb_400g: 12, br_gold: 24, pearl_400g: 24 }), pdvBoutiqueA, REFS_B)
    expect(r.dispoCategorie.evap).toBe(93)
    expect(r.osaPondere).toBeCloseTo(0.93)
    expect(r.assortimentTaux).toBe(1)
    expect(r.herosPresents).toBe(true)
    expect(r.isPerfectStore).toBe(true)
    expect(r.tierAtteint).toBe('VIP PERFECT STORE')
  })
  it('V2 → dispo EVAP 22, aucun niveau', () => {
    const r = scoreVisiteB(mkData({ br_160g: 0, brb_160g: 24, br_400g: 24, brb_400g: 0, br_gold: 24, pearl_400g: 0 }), pdvBoutiqueA, REFS_B)
    expect(r.dispoCategorie.evap).toBe(22)
    expect(r.tierAtteint).toBe(null)
    expect(r.isPerfectStore).toBe(false)
  })
  it('V3 → dispo EVAP 90, niveau VIP', () => {
    const r = scoreVisiteB(mkData({ br_160g: 48, brb_160g: 0, br_400g: 24, brb_400g: 0, br_gold: 24, pearl_400g: 24 }), pdvBoutiqueA, REFS_B)
    expect(r.dispoCategorie.evap).toBe(90)
    expect(r.tierAtteint).toBe('VIP PERFECT STORE')
  })
  it('une visibilité incomplète bloque tous les niveaux', () => {
    const r = scoreVisiteB(mkData({ br_160g: 48, brb_160g: 24, br_400g: 24, brb_400g: 12, br_gold: 24, pearl_400g: 24 }, { affiche: false }), pdvBoutiqueA, REFS_B)
    expect(r.visibiliteTaux).toBe(0)
    expect(r.tierAtteint).toBe(null)
  })
  it('un Hero SKU absent bloque la conformité même si le minimum de SKU est atteint', () => {
    const r = scoreVisiteB(mkData({
      br_160g: 0,
      brb_160g: 24,
      br_400g: 24,
      brb_400g: 12,
      br_gold: 24,
      pearl_400g: 24,
    }), pdvBoutiqueA, REFS_B)
    expect(r.assortimentTaux).toBe(1)
    expect(r.herosPresents).toBe(false)
    expect(r.tierAtteint).toBe(null)
  })
  it('le calcul lit les taux revus par défaut ; les taux de vente ne servent que sur demande', () => {
    const q = { br_160g: 48, brb_160g: 0, br_400g: 24, brb_400g: 12, br_gold: 24, pearl_400g: 24 }
    expect(BASE_POIDS_SCORE).toBe('taux_revu')
    expect(scoreVisiteB(mkData(q), pdvBoutiqueA, REFS_B).dispoCategorie.evap).toBe(93)
    expect(scoreVisiteB(mkData(q), pdvBoutiqueA, REFS_B, 'taux_vente').dispoCategorie.evap).toBe(92)
  })
  it('BR 150g en Boutique A : 47 boîtes = indisponible, 48 = disponible', () => {
    const autres = { brb_160g: 24, br_400g: 24, brb_400g: 12, br_gold: 24, pearl_400g: 24 }
    expect(scoreVisiteB(mkData({ ...autres, br_160g: 47 }), pdvBoutiqueA, REFS_B).dispoCategorie.evap).toBe(35)
    expect(scoreVisiteB(mkData({ ...autres, br_160g: 48 }), pdvBoutiqueA, REFS_B).dispoCategorie.evap).toBe(100)
  })
  it('la promotion est ignorée si non applicable et bloque si applicable mais non exécutée', () => {
    const q = { br_160g: 48, brb_160g: 24, br_400g: 24, brb_400g: 12, br_gold: 24, pearl_400g: 24 }
    expect(scoreVisiteB(mkData(q, { affiche: true }, false), pdvBoutiqueA, REFS_B).tierAtteint).toBe('FLAGSHIP STORE')
    const withPromo = scoreVisiteB(mkData(q, { affiche: true, standard: false }, true), pdvBoutiqueA, REFS_B)
    expect(withPromo.promotionTaux).toBe(0)
    expect(withPromo.tierAtteint).toBe(null)
  })
})

// ---- Type de PDV comparé comme en base (regexp_replace(trim(nom), '\s+', ' ', 'g')) ----
describe('type de PDV aux espaces près, comme calculer_perfect_store_complet', () => {
  const q = { br_160g: 48, brb_160g: 24, br_400g: 24, brb_400g: 12, br_gold: 24, pearl_400g: 24 }
  it('normaliserTypePdv : espaces de bord retirés, suites d’espaces ramenées à une, casse gardée', () => {
    expect(normaliserTypePdv('  Boutique   A ')).toBe('Boutique A')
    expect(normaliserTypePdv('Boutique\tA')).toBe('Boutique A')
    expect(normaliserTypePdv('boutique a')).toBe('boutique a')
    expect(normaliserTypePdv(null)).toBe('')
  })
  it('« Boutique  A » (deux espaces) a le même score que « Boutique A »', () => {
    const attendu = scoreVisiteB(mkData(q), pdvBoutiqueA, REFS_B)
    const r = scoreVisiteB(mkData(q), { sous_categorie_pdv: ' Boutique  A ' }, REFS_B)
    expect(attendu.tierAtteint).toBe('FLAGSHIP STORE')
    expect(r.osaPondere).toBe(attendu.osaPondere)
    expect(r.visibiliteTaux).toBe(attendu.visibiliteTaux)
    expect(r.tierAtteint).toBe(attendu.tierAtteint)
  })
  it('la casse compte, comme en base : « boutique a » n’a pas de seuil', () => {
    const r = scoreVisiteB(mkData(q), { sous_categorie_pdv: 'boutique a' }, REFS_B)
    expect(r.osaPondere).toBeNull()
    expect(r.tierAtteint).toBeNull()
  })
  it('trouverParTypePdv préfère le nom exact au nom normalisé', () => {
    const lignes = [{ type_pdv_nom: 'Boutique  A', id: 1 }, { type_pdv_nom: 'Boutique A', id: 2 }]
    expect(trouverParTypePdv(lignes, 'Boutique  A')?.id).toBe(1)
    expect(trouverParTypePdv(lignes, 'Boutique A')?.id).toBe(2)
    expect(trouverParTypePdv(lignes, 'Boutique   A')?.id).toBe(1)
    expect(trouverParTypePdv(lignes, '')).toBeUndefined()
    expect(trouverParTypePdv(lignes, null)).toBeUndefined()
  })
})

describe('libelleSansSeuil — la disponibilité nulle vient du référentiel, pas du merchandiser', () => {
  it('nomme le type de PDV', () => {
    expect(libelleSansSeuil('Minimarket C')).toBe('Pas de seuil de disponibilité pour ce type de PDV (Minimarket C)')
  })
  it('type vide', () => {
    expect(libelleSansSeuil('')).toBe('Pas de seuil de disponibilité pour ce type de PDV (type non renseigné)')
    expect(libelleSansSeuil(null)).toBe('Pas de seuil de disponibilité pour ce type de PDV (type non renseigné)')
  })
  it('une visite sans aucun relevé vaut 0 %, pas « sans seuil »', () => {
    const r = scoreVisiteB({ produits: {} } as any, pdvBoutiqueA, REFS_B)
    expect(r.osaPondere).toBe(0)
  })
})
