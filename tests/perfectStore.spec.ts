import { describe, it, expect } from 'vitest'
import { BASE_POIDS_SCORE, calculerDisponibiliteRayon, disponibiliteAtteinte, estDisponible, jugerCategories, promotionEnCours, texteSeuilsCategorie, textesSousSeuil, libelleSansSeuil, normaliserTypePdv, scoreVisiteB, trouverParTypePdv, type PerfectStoreRefsB } from '../utils/perfectStore'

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
  // Les anciens seuils par niveau (95 / 85 / 75 / 60) restent en base : le calcul ne les lit plus.
  niveaux: [
    { code: 'FLAGSHIP STORE', rang: 4, dispo_rayon_min: 95, visibilite_min: 100, promotion_min: 100 },
    { code: 'VIP PERFECT STORE', rang: 3, dispo_rayon_min: 85, visibilite_min: 100, promotion_min: 100 },
    { code: 'CORE PERFECT STORE', rang: 2, dispo_rayon_min: 75, visibilite_min: 100, promotion_min: 100 },
    { code: 'BASIC PERFECT STORE', rang: 1, dispo_rayon_min: 60, visibilite_min: 100, promotion_min: 100 },
  ],
  // Réunion du 29/12/2026 : EVAP 60 %, IMP 70 %, SCM sans seuil.
  seuilsCategorie: [{ code: 'EVAP', seuil_min: 60 }, { code: 'IMP', seuil_min: 70 }, { code: 'SCM', seuil_min: null }],
}
const pdvBoutiqueA = { sous_categorie_pdv: 'Boutique A' }
const mkData = (q: Record<string, number>, standards: Record<string, boolean> = { affiche: true }, promotionApplicable = false): any => ({
  produits: { evap: { quantites: q } },
  visibilite: { standards, promotion_applicable: promotionApplicable },
})

describe('scoreVisiteB — EVAP GT Boutique A (Système B, bout en bout)', () => {
  it('V1 → dispo EVAP 93, au-dessus de 60 : le niveau vient de la visibilité (Flagship)', () => {
    const r = scoreVisiteB(mkData({ br_160g: 48, brb_160g: 0, br_400g: 24, brb_400g: 12, br_gold: 24, pearl_400g: 24 }), pdvBoutiqueA, REFS_B)
    expect(r.dispoCategorie.evap).toBe(93)
    expect(r.osaPondere).toBeCloseTo(0.93)
    expect(r.assortimentTaux).toBe(1)
    expect(r.herosPresents).toBe(true)
    expect(r.dispoOk).toBe(true)
    expect(r.isPerfectStore).toBe(true)
    // Avant le 29/12 : VIP, car 93 % était sous le seuil Flagship de 95 %.
    expect(r.tierAtteint).toBe('FLAGSHIP STORE')
  })
  it('V2 → dispo EVAP 22, sous 60 : aucun niveau', () => {
    const r = scoreVisiteB(mkData({ br_160g: 0, brb_160g: 24, br_400g: 24, brb_400g: 0, br_gold: 24, pearl_400g: 0 }), pdvBoutiqueA, REFS_B)
    expect(r.dispoCategorie.evap).toBe(22)
    expect(r.dispoOk).toBe(false)
    expect(textesSousSeuil(r.categories)).toEqual(['EVAP 22 % (minimum 60 %)'])
    expect(r.tierAtteint).toBe(null)
    expect(r.isPerfectStore).toBe(false)
  })
  it('V3 → dispo EVAP 90, Flagship', () => {
    const r = scoreVisiteB(mkData({ br_160g: 48, brb_160g: 0, br_400g: 24, brb_400g: 0, br_gold: 24, pearl_400g: 24 }), pdvBoutiqueA, REFS_B)
    expect(r.dispoCategorie.evap).toBe(90)
    expect(r.tierAtteint).toBe('FLAGSHIP STORE')
  })
  it('une visibilité incomplète bloque tous les niveaux', () => {
    const r = scoreVisiteB(mkData({ br_160g: 48, brb_160g: 24, br_400g: 24, brb_400g: 12, br_gold: 24, pearl_400g: 24 }, { affiche: false }), pdvBoutiqueA, REFS_B)
    expect(r.visibiliteTaux).toBe(0)
    expect(r.tierAtteint).toBe(null)
  })
  it('sans le produit phare (65 % du poids), la note EVAP reste sous 60 : aucun niveau', () => {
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
    expect(r.dispoCategorie.evap).toBe(35)
    expect(r.dispoOk).toBe(false)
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

// ---- Règle du 29/12/2026 : EVAP >= 60 % et IMP >= 70 % ---------------------------
// Boutique A avec EVAP et IMP, et un pushcart qui n'a que de l'IMP.
// Visibilité : affiche partout, sign board dès Core, full branding en Flagship.
const NIVEAUX_CLES = ['flagship', 'vip', 'core', 'basic'] as const
const IMP_GT: [string, string, number, number][] = [
  // nom, clé du relevé, poids taux revu, quantité minimale Boutique A
  ['BR 15g', 'br_20g', 0.76, 12], ['BR Pouch 360g', 'br_375g', 0.07, 6], ['BR Délice 15g', 'brd_15g', 0.05, 12],
  ['BR Delice Pouch 350g', 'brd_350g', 0.03, 6], ['BR tin 400g', 'br_900g', 0.05, 12],
  ['BR tin 900g', 'br_2_5kg', 0.02, 6], ['BR tin 2500g', 'br_400g', 0.02, 3],
]
const REFS_C: PerfectStoreRefsB = {
  ...REFS_B,
  correspondance: [
    ...REFS_B.correspondance,
    ...IMP_GT.map(([nom, cle]) => ({ categorie_jsonb: 'imp', sku_key: cle, reference_nom: nom, role: nom === 'BR 15g' ? 'phare' : 'soutien' })),
    { categorie_jsonb: 'scm', sku_key: 'pearl_1kg', reference_nom: 'Pearl 1kg', role: 'croissance' },
  ],
  poids: [
    ...REFS_B.poids,
    ...IMP_GT.map(([nom, , poids]) => ({ reference_nom: nom, canal: 'GT' as const, base_calcul: 'taux_revu' as const, poids })),
    { reference_nom: 'Pearl 1kg', canal: 'GT', base_calcul: 'taux_revu', poids: 0.9462 },
  ],
  seuils: [
    // BRB 380g retiré le 29/12 (délisté) : il sort de la note EVAP.
    ...REFS_B.seuils.filter(x => x.reference_nom !== 'BRB 380g'),
    ...IMP_GT.map(([nom, , , qte]) => ({ reference_nom: nom, segment: 'Boutique', grade: 'A', quantite_min: qte })),
    { reference_nom: 'BR Délice 15g', segment: 'Pushcart', grade: 'A', quantite_min: 2 },
  ],
  // 10 produits présents sur 15 exigés jusqu'au 28/12 : ne bloque plus.
  assortmentStandards: [{ segment: 'Boutique', grade: 'A', sku_cibles: 15, min_sku_presents: 10, heros_obligatoires: true }],
  segmentGrade: [
    ...REFS_B.segmentGrade,
    { type_pdv_nom: 'Pushcart A', canal: 'GT', segment: 'Pushcart', grade: 'A' },
  ],
  visibilityElements: [
    ...REFS_B.visibilityElements,
    { segment: 'boutique', code: 'sign_board', nom: 'Sign board', pilier: 'visibilite', emplacement: 'exterieure', optionnel: false },
    { segment: 'boutique', code: 'full_branding', nom: 'Full branding', pilier: 'visibilite', emplacement: 'exterieure', optionnel: false },
    { segment: 'pushcart', code: 'affiche', nom: 'Affiche', pilier: 'visibilite', emplacement: 'exterieure', optionnel: false },
  ],
  visibilityStandards: [
    ...REFS_B.visibilityStandards,
    ...NIVEAUX_CLES.flatMap(niveau => [
      { segment: 'boutique' as const, niveau_perfect_store: niveau, element_code: 'sign_board', requis: niveau !== 'basic' },
      { segment: 'boutique' as const, niveau_perfect_store: niveau, element_code: 'full_branding', requis: niveau === 'flagship' },
      { segment: 'pushcart' as const, niveau_perfect_store: niveau, element_code: 'affiche', requis: true },
    ]),
  ],
  visibilitySegmentMap: [...REFS_B.visibilitySegmentMap, { type_pdv_nom: 'Pushcart A', segment: 'pushcart' }],
}
// Quantités qui donnent juste la note voulue (BRB 380g ne compte plus : EVAP sur 97).
const EVAP_OK = { br_160g: 48 }                                      // 65 / 97 = 67 %
const EVAP_KO = { brb_160g: 24, br_400g: 24, br_gold: 24, pearl_400g: 24 } // 32 / 97 = 33 %
const IMP_OK = { br_20g: 12 }                                        // 76 %
const IMP_70 = { br_375g: 6, brd_15g: 12, brd_350g: 6, br_900g: 12, br_2_5kg: 6, br_400g: 3 } // 24 %
const visite = (produits: Record<string, Record<string, number>>, standards: Record<string, boolean> = { affiche: true }, promo = false): any => ({
  produits: Object.fromEntries(Object.entries(produits).map(([cat, q]) => [cat, { quantites: q }])),
  visibilite: { standards, promotion_applicable: promo },
})

describe('disponibiliteAtteinte — la règle seule (miroir de la fonction SQL)', () => {
  const S = REFS_C.seuilsCategorie
  it('EVAP 60 et IMP 70 : oui, juste au seuil', () => {
    expect(disponibiliteAtteinte({ evap: 60, imp: 70, scm: null }, S)).toBe(true)
  })
  it('EVAP 59 : non. IMP 69 : non', () => {
    expect(disponibiliteAtteinte({ evap: 59, imp: 100, scm: null }, S)).toBe(false)
    expect(disponibiliteAtteinte({ evap: 100, imp: 69, scm: null }, S)).toBe(false)
  })
  it('la SCM à 0 ne bloque pas : elle n’a pas de seuil', () => {
    expect(disponibiliteAtteinte({ evap: 60, imp: 70, scm: 0 }, S)).toBe(true)
  })
  it('une catégorie sans note ne bloque pas (pushcart : IMP seul ; kiosque : EVAP seul)', () => {
    expect(disponibiliteAtteinte({ evap: null, imp: 70, scm: null }, S)).toBe(true)
    expect(disponibiliteAtteinte({ evap: 60, imp: null, scm: null }, S)).toBe(true)
    expect(disponibiliteAtteinte({ evap: null, imp: 69, scm: null }, S)).toBe(false)
  })
  it('aucune note, ou seulement la SCM : non évaluable, donc non', () => {
    expect(disponibiliteAtteinte({ evap: null, imp: null, scm: null }, S)).toBe(false)
    expect(disponibiliteAtteinte({ evap: null, imp: null, scm: 100 }, S)).toBe(false)
  })
  it('sans seuil chargé : non (la table des seuils manque)', () => {
    expect(disponibiliteAtteinte({ evap: 100, imp: 100, scm: 100 }, [])).toBe(false)
    expect(disponibiliteAtteinte({ evap: 100, imp: 100, scm: 100 }, null)).toBe(false)
  })
  it('les seuils se lisent en base : un seuil SCM ajouté par un gestionnaire bloque', () => {
    const avecScm = [...S.filter(x => x.code !== 'SCM'), { code: 'SCM', seuil_min: 50 }]
    expect(disponibiliteAtteinte({ evap: 60, imp: 70, scm: 0 }, avecScm)).toBe(false)
    expect(disponibiliteAtteinte({ evap: 60, imp: 70, scm: null }, avecScm)).toBe(true)
  })
  it('textes d’affichage', () => {
    expect(texteSeuilsCategorie(S)).toBe('EVAP 60 %, IMP 70 %')
    expect(textesSousSeuil(jugerCategories({ evap: 45, imp: 69, scm: 0 }, S))).toEqual(['EVAP 45 % (minimum 60 %)', 'IMP 69 % (minimum 70 %)'])
    expect(textesSousSeuil(jugerCategories({ evap: 60, imp: 70, scm: 0 }, S))).toEqual([])
  })
})

describe('promotionEnCours — une seule lecture pour le score et les écrans', () => {
  it('en promotion seulement si la réponse est « Oui »', () => {
    expect(promotionEnCours({ visibilite: { promotion_applicable: true } })).toBe(true)
    expect(promotionEnCours({ visibilite: { promotion_applicable: false } })).toBe(false)
  })

  it('une visite sans réponse ne compte pas comme « en promotion »', () => {
    // Anciennes visites (avant septembre 2026) et visites importées.
    expect(promotionEnCours({ visibilite: {} })).toBe(false)
    expect(promotionEnCours({ visibilite: { promotion_applicable: null } })).toBe(false)
    expect(promotionEnCours({})).toBe(false)
    expect(promotionEnCours(null)).toBe(false)
    // Une valeur autre que le booléen « vrai » n'est pas une réponse « Oui ».
    expect(promotionEnCours({ visibilite: { promotion_applicable: 'true' } })).toBe(false)
  })
})

describe('scoreVisiteB — règle du 29/12/2026 (EVAP 60 %, IMP 70 %)', () => {
  const boutique = { sous_categorie_pdv: 'Boutique A' }
  it('2 produits seulement, mais les deux notes au-dessus des seuils : Perfect Store', () => {
    const r = scoreVisiteB(visite({ evap: EVAP_OK, imp: IMP_OK }), boutique, REFS_C)
    expect(r.dispoCategorie).toEqual({ evap: 67, imp: 76, scm: null })
    expect(r.skuPresents).toBe(2)
    expect(r.assortimentTaux).toBeCloseTo(0.2) // 2 sur 10 : information, ne bloque plus
    expect(r.dispoOk).toBe(true)
    expect(r.tierAtteint).toBe('BASIC PERFECT STORE')
  })
  it('EVAP sous 60 : non, même avec l’IMP à 76', () => {
    const r = scoreVisiteB(visite({ evap: EVAP_KO, imp: IMP_OK }), boutique, REFS_C)
    expect(r.dispoCategorie.evap).toBe(33)
    expect(r.dispoOk).toBe(false)
    expect(r.tierAtteint).toBeNull()
  })
  it('IMP sous 70 : non, même avec 7 produits présents', () => {
    const r = scoreVisiteB(visite({ evap: EVAP_OK, imp: IMP_70 }), boutique, REFS_C)
    expect(r.dispoCategorie.imp).toBe(24)
    expect(r.skuPresents).toBe(7)
    expect(textesSousSeuil(r.categories)).toEqual(['IMP 24 % (minimum 70 %)'])
    expect(r.tierAtteint).toBeNull()
  })
  it('la moyenne ne compense pas : EVAP 100 et IMP 24 font 62 de moyenne, et c’est non', () => {
    const tout = { br_160g: 48, brb_160g: 24, br_400g: 24, br_gold: 24, pearl_400g: 24 }
    const r = scoreVisiteB(visite({ evap: tout, imp: IMP_70 }), boutique, REFS_C)
    expect(r.dispoCategorie.evap).toBe(100)
    expect(r.osaPondere).toBeCloseTo(0.62)
    expect(r.tierAtteint).toBeNull()
  })
  it('la SCM à 0 ne bloque pas', () => {
    const r = scoreVisiteB(visite({ evap: EVAP_OK, imp: IMP_OK, scm: { pearl_1kg: 0 } }), boutique, REFS_C)
    expect(r.dispoCategorie.scm).toBeNull() // plus de quantité minimale SCM en GT
    expect(r.tierAtteint).toBe('BASIC PERFECT STORE')
  })
  it('la visibilité donne le niveau : Basic, VIP, Flagship avec la même disponibilité', () => {
    const p = { evap: EVAP_OK, imp: IMP_OK }
    expect(scoreVisiteB(visite(p, { affiche: true }), boutique, REFS_C).tierAtteint).toBe('BASIC PERFECT STORE')
    expect(scoreVisiteB(visite(p, { affiche: true, sign_board: true }), boutique, REFS_C).tierAtteint).toBe('VIP PERFECT STORE')
    expect(scoreVisiteB(visite(p, { affiche: true, sign_board: true, full_branding: true }), boutique, REFS_C).tierAtteint).toBe('FLAGSHIP STORE')
    expect(scoreVisiteB(visite(p, {}), boutique, REFS_C).tierAtteint).toBeNull()
  })
  it('promotion en cours : exigée ; pas de promotion : ignorée', () => {
    const p = { evap: EVAP_OK, imp: IMP_OK }
    expect(scoreVisiteB(visite(p, { affiche: true }, true), boutique, REFS_C).tierAtteint).toBeNull()
    expect(scoreVisiteB(visite(p, { affiche: true, standard: true }, true), boutique, REFS_C).tierAtteint).toBe('BASIC PERFECT STORE')
  })
  it('promotion en cours sans élément de promotion défini pour le type : ne bloque pas (comme en base)', () => {
    const r = scoreVisiteB(visite({ imp: { brd_15g: 2 } }, { affiche: true }, true), { sous_categorie_pdv: 'Pushcart A' }, REFS_C)
    expect(r.promotionTaux).toBe(1)
    expect(r.tierAtteint).toBe('FLAGSHIP STORE')
  })
  it('pushcart : seule l’IMP existe, elle est jugée seule', () => {
    const pushcart = { sous_categorie_pdv: 'Pushcart A' }
    const ok = scoreVisiteB(visite({ imp: { brd_15g: 2 } }), pushcart, REFS_C)
    expect(ok.dispoCategorie).toEqual({ evap: null, imp: 100, scm: null })
    expect(ok.tierAtteint).toBe('FLAGSHIP STORE')
    expect(scoreVisiteB(visite({ imp: { brd_15g: 1 } }), pushcart, REFS_C).tierAtteint).toBeNull()
  })
  it('type sans quantité minimale : non évaluable', () => {
    const r = scoreVisiteB(visite({ evap: EVAP_OK, imp: IMP_OK }), { sous_categorie_pdv: 'Mini market C' }, REFS_C)
    expect(r.osaPondere).toBeNull()
    expect(r.dispoOk).toBe(false)
    expect(r.tierAtteint).toBeNull()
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
