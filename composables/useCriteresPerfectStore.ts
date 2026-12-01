// composables/useCriteresPerfectStore.ts
// Lit les tables de paramétrage Perfect Store et en fait le récapitulatif des
// critères (utils/criteresPerfectStore.ts). Tables lisibles par tout compte
// connecté (politiques *_authenticated_read) : pas de migration.
import { construireCriteres, type CriteresPerfectStore, type ReferencePhare } from '~/utils/criteresPerfectStore'

export function useCriteresPerfectStore() {
  const supabase = useSupabaseClient() as any

  async function charger(): Promise<CriteresPerfectStore> {
    const [niveaux, assortiments, elements, standards, heros] = await Promise.all([
      supabase.from('niveau_perfect_store')
        .select('code, rang, dispo_rayon_min, visibilite_min, promotion_min')
        .order('rang', { ascending: false }),
      supabase.from('standard_assortiment')
        .select('segment, grade, sku_cibles, min_sku_presents, heros_obligatoires'),
      supabase.from('element_visibilite')
        .select('id, nom, pilier, emplacement, optionnel, segment'),
      supabase.from('standard_visibilite')
        .select('segment, niveau_perfect_store, element_visibilite_id, requis')
        .eq('requis', true),
      // Références phares : celles que l'assortiment exige toutes (role = 'phare').
      supabase.from('reference_produit')
        .select('nom, categorie_produit(code)')
        .eq('role', 'phare')
        .order('nom'),
    ])
    for (const r of [niveaux, assortiments, elements, standards, heros]) {
      if (r.error) throw r.error
    }
    const un = (v: any) => (Array.isArray(v) ? v[0] : v)
    return construireCriteres({
      niveaux: niveaux.data || [],
      assortiments: assortiments.data || [],
      elements: elements.data || [],
      standards: standards.data || [],
      heros: (heros.data || []).map((h: any): ReferencePhare => ({ nom: h.nom, famille: un(h.categorie_produit)?.code ?? '' })),
    })
  }

  return { charger }
}
