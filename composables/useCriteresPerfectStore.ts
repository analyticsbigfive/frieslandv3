// composables/useCriteresPerfectStore.ts
// Lit les tables de paramétrage Perfect Store et en fait le récapitulatif des
// critères (utils/criteresPerfectStore.ts). Tables lisibles par tout compte
// connecté (politiques *_authenticated_read) : pas de migration.
import { chargerPptxGenJS } from '~/utils/chargerPptx'
import { construirePresentationStandards, type QuantitesStandards } from '~/utils/standardsPptx'
import { construireCriteres, type CriteresPerfectStore, type ReferencePhare } from '~/utils/criteresPerfectStore'

export function useCriteresPerfectStore() {
  const supabase = useSupabaseClient() as any
  const un = (v: any) => (Array.isArray(v) ? v[0] : v)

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
    return construireCriteres({
      niveaux: niveaux.data || [],
      assortiments: assortiments.data || [],
      elements: elements.data || [],
      standards: standards.data || [],
      heros: (heros.data || []).map((h: any): ReferencePhare => ({ nom: h.nom, famille: un(h.categorie_produit)?.code ?? '' })),
    })
  }

  /** Quantités minimum et poids de vente : lus seulement pour la présentation. */
  async function chargerQuantites(): Promise<QuantitesStandards> {
    const [references, seuils, seuilsMt, poids] = await Promise.all([
      supabase.from('reference_produit').select('id, nom, role, categorie_produit(code)').order('id'),
      supabase.from('seuil_disponibilite').select('reference_produit_id, segment, grade, quantite_min'),
      supabase.from('seuil_disponibilite_mt').select('reference_produit_id, segment_mt, quantite_min, facings'),
      // Le calcul lit « taux_vente » ; les poids cibles (« taux_revu ») n'y entrent pas.
      supabase.from('poids_reference').select('reference_produit_id, canal, poids').eq('base_calcul', 'taux_vente'),
    ])
    for (const r of [references, seuils, seuilsMt, poids]) {
      if (r.error) throw r.error
    }
    return {
      references: (references.data || []).map((r: any) => ({
        id: r.id, nom: r.nom, famille: un(r.categorie_produit)?.code ?? '', phare: r.role === 'phare',
      })),
      seuils: seuils.data || [],
      seuilsMt: seuilsMt.data || [],
      poids: poids.data || [],
    }
  }

  /** Présentation des standards. Relit la base : la page a pu rester ouverte pendant une modification. */
  async function genererPresentation(jour: Date): Promise<Blob> {
    const [Pptx, criteres, quantites] = await Promise.all([chargerPptxGenJS(), charger(), chargerQuantites()])
    return await construirePresentationStandards(Pptx, criteres, quantites, jour).write({ outputType: 'blob' }) as Blob
  }

  return { charger, genererPresentation }
}
