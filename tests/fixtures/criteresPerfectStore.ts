// Jeu de standards Perfect Store pour les tests (critères, Weekly Meeting).
import type { EntreeCriteres } from '../../utils/criteresPerfectStore'

// Extrait des standards de la base au 01/12/2026 (boutique et pushcart).
export const entreeCriteres: EntreeCriteres = {
  niveaux: [
    { code: 'BASIC PERFECT STORE', rang: 1, visibilite_min: 100, promotion_min: 100 },
    { code: 'FLAGSHIP STORE', rang: 4, visibilite_min: 100, promotion_min: 100 },
    { code: 'CORE PERFECT STORE', rang: 2, visibilite_min: 100, promotion_min: 100 },
    { code: 'VIP PERFECT STORE', rang: 3, visibilite_min: 100, promotion_min: 100 },
  ],
  // Réunion du 29/12/2026 : note minimale par famille, la même à tous les niveaux.
  seuilsCategorie: [{ code: 'IMP', seuil_min: 70 }, { code: 'SCM', seuil_min: null }, { code: 'EVAP', seuil_min: 60 }],
  assortiments: [
    { segment: 'Minimarket', grade: 'A', sku_cibles: 15, min_sku_presents: 10, heros_obligatoires: true },
    { segment: 'Boutique', grade: 'B', sku_cibles: 12, min_sku_presents: 8, heros_obligatoires: true },
    { segment: 'Boutique', grade: 'A', sku_cibles: 15, min_sku_presents: 10, heros_obligatoires: true },
  ],
  elements: [
    { id: 1, nom: 'Affiche', pilier: 'visibilite', emplacement: 'exterieure', optionnel: false, segment: 'boutique' },
    { id: 2, nom: 'Wobler', pilier: 'visibilite', emplacement: 'interieure', optionnel: true, segment: 'boutique' },
    { id: 3, nom: 'Full branding', pilier: 'visibilite', emplacement: 'exterieure', optionnel: false, segment: 'boutique' },
    { id: 4, nom: 'Maison BR', pilier: 'visibilite', emplacement: 'interieure', optionnel: false, segment: 'boutique' },
    { id: 5, nom: 'Standard', pilier: 'promotion', emplacement: 'promotion', optionnel: false, segment: 'boutique' },
    { id: 6, nom: 'Hotesses', pilier: 'promotion', emplacement: 'promotion', optionnel: false, segment: 'boutique' },
    { id: 7, nom: 'Jamais exigé', pilier: 'visibilite', emplacement: 'interieure', optionnel: false, segment: 'boutique' },
    { id: 10, nom: 'AFFICHE', pilier: 'visibilite', emplacement: 'exterieure', optionnel: false, segment: 'pushcart' },
    { id: 11, nom: 'FULL BRANDING', pilier: 'visibilite', emplacement: 'exterieure', optionnel: false, segment: 'pushcart' },
  ],
  standards: [
    ...['basic', 'core', 'vip', 'flagship'].map(n => ({ segment: 'boutique', niveau_perfect_store: n, element_visibilite_id: 1, requis: true })),
    ...['core', 'vip', 'flagship'].map(n => ({ segment: 'boutique', niveau_perfect_store: n, element_visibilite_id: 2, requis: true })),
    { segment: 'boutique', niveau_perfect_store: 'flagship', element_visibilite_id: 3, requis: true },
    ...['basic', 'core', 'vip', 'flagship'].map(n => ({ segment: 'boutique', niveau_perfect_store: n, element_visibilite_id: 4, requis: true })),
    ...['basic', 'core', 'vip', 'flagship'].map(n => ({ segment: 'boutique', niveau_perfect_store: n, element_visibilite_id: 5, requis: true })),
    ...['vip', 'flagship'].map(n => ({ segment: 'boutique', niveau_perfect_store: n, element_visibilite_id: 6, requis: true })),
    { segment: 'boutique', niveau_perfect_store: 'basic', element_visibilite_id: 7, requis: false },
    ...['basic', 'core', 'vip'].map(n => ({ segment: 'pushcart', niveau_perfect_store: n, element_visibilite_id: 10, requis: true })),
    { segment: 'pushcart', niveau_perfect_store: 'flagship', element_visibilite_id: 11, requis: true },
  ],
  heros: [{ nom: 'BR 150g', famille: 'EVAP' }, { nom: 'BR 15g', famille: 'IMP' }],
}
