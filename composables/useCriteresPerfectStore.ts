// composables/useCriteresPerfectStore.ts
// Lit les tables de paramétrage Perfect Store et en fait le récapitulatif des
// critères (utils/criteresPerfectStore.ts). Tables lisibles par tout compte
// connecté (politiques *_authenticated_read).
import { chargerPptxGenJS } from '~/utils/chargerPptx'
import type { QuantitesStandards } from '~/utils/disponibiliteStandards'
import type { CompteNiveau } from '~/utils/recapPerfectStore'
import { construirePresentationStandards } from '~/utils/standardsPptx'
import { construireCriteres, type CriteresPerfectStore, type ReferencePhare } from '~/utils/criteresPerfectStore'
import { BASE_POIDS_SCORE } from '~/utils/perfectStore'

export function useCriteresPerfectStore() {
  const supabase = useSupabaseClient() as any
  const un = (v: any) => (Array.isArray(v) ? v[0] : v)

  async function charger(): Promise<CriteresPerfectStore> {
    const [niveaux, assortiments, elements, standards, heros, seuilsCategorie] = await Promise.all([
      supabase.from('niveau_perfect_store')
        .select('code, rang, visibilite_min, promotion_min')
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
      // Disponibilité : note minimale par catégorie (EVAP 60 %, IMP 70 %).
      supabase.from('seuil_disponibilite_categorie').select('seuil_min, categorie_produit(code)'),
    ])
    for (const r of [niveaux, assortiments, elements, standards, heros, seuilsCategorie]) {
      if (r.error) throw r.error
    }
    return construireCriteres({
      niveaux: niveaux.data || [],
      seuilsCategorie: (seuilsCategorie.data || []).map((s: any) => ({
        code: un(s.categorie_produit)?.code ?? '',
        seuil_min: s.seuil_min == null ? null : Number(s.seuil_min),
      })),
      assortiments: assortiments.data || [],
      elements: elements.data || [],
      standards: standards.data || [],
      heros: (heros.data || []).map((h: any): ReferencePhare => ({ nom: h.nom, famille: un(h.categorie_produit)?.code ?? '' })),
    })
  }

  /** Quantités minimum et poids de vente : présentation, aide et récapitulatif. */
  async function chargerQuantites(): Promise<QuantitesStandards> {
    const [references, seuils, seuilsMt, poids] = await Promise.all([
      supabase.from('reference_produit').select('id, nom, role, categorie_produit(code)').order('id'),
      supabase.from('seuil_disponibilite').select('reference_produit_id, segment, grade, quantite_min'),
      supabase.from('seuil_disponibilite_mt').select('reference_produit_id, segment_mt, quantite_min, facings'),
      // Les poids que le calcul lit (BASE_POIDS_SCORE) : « taux revus » du fichier client.
      supabase.from('poids_reference').select('reference_produit_id, canal, poids').eq('base_calcul', BASE_POIDS_SCORE),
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

  /** Points de vente par type et par niveau, selon leur dernière visite évaluée. */
  async function compterNiveaux(): Promise<CompteNiveau[]> {
    const { data, error } = await supabase.rpc('perfect_store_niveaux_par_segment')
    if (error) throw error
    return data || []
  }

  /** Présentation des standards. Relit la base : la page a pu rester ouverte pendant une modification. */
  async function genererPresentation(jour: Date): Promise<Blob> {
    const [Pptx, criteres, quantites] = await Promise.all([chargerPptxGenJS(), charger(), chargerQuantites()])
    return await construirePresentationStandards(Pptx, criteres, quantites, jour).write({ outputType: 'blob' }) as Blob
  }

  return { charger, chargerQuantites, compterNiveaux, genererPresentation }
}
