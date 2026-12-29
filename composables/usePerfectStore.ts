// composables/usePerfectStore.ts
// SYSTÈME B (référentiel supabase/nouveau). Charge les tables B nécessaires au
// scoring offline (pont correspondance_reference + poids_reference + seuils +
// segment_grade) et expose les KPI agrégés depuis les vues B
// (v_perfect_store_global / v_perfect_store_par_categorie_pdv).
//
// Le score Big Five combine disponibilité, visibilité parfaite et promotion
// lorsqu'elle est applicable. L'assortiment applique le minimum de SKU présents
// et l'obligation des Hero SKU indiqués dans le fichier.
import {
  scoreVisiteB,
  type PerfectStoreRefsB,
  type PerfectStoreResultB,
  type SeuilCategorie,
} from '~/utils/perfectStore'
import type { ComparaisonPerte, PertesPerfectStore, TypePerte } from '~/utils/pertesPerfectStore'
import { carteVisite, niveauSuivant, type CarteVisitePerfectStore, type ResultatVisite } from '~/utils/reportingPerfectStore'
import type { VisiteData } from '~/types'

export interface PerfectStoreGlobalKpi {
  visites_scorees: number
  perfect_stores: number
  perfect_store_pct: number | null
  score_global_moyen_pct: number | null
  osa_moyen_pct: number | null
  assortiment_moyen_pct: number | null
  visibilite_moyenne_pct: number | null
  promotion_moyenne_pct: number | null
}

export interface PerfectStoreTypeKpi {
  type_pdv: string
  /** PDV distincts scorés (dernière visite de la période). Base de comptage du dashboard. */
  pdv_scores: number
  pdv_perfect_stores: number
  perfect_store_pct: number | null
  score_global_moyen_pct: number | null
  /** Nombre de passages, doublons compris. Suivi d'activité, pas base du taux. */
  visites_scorees: number
}

/** Ventilation Flagship / VIP / Core / Basic, du niveau le plus exigeant au moins exigeant. */
export interface PerfectStoreNiveauCount {
  niveau: string
  nb_pdv: number
}

/** Couverture des visites d'un merchandiser sur la période (tâche 2.2). */
export type FraicheurEtat = 'a_jour' | 'en_retard' | 'jamais_visite'

export interface PdvFraicheur {
  pdv_id: string
  nom_pdv: string
  zone: string | null
  quartier: string | null
  sous_categorie_pdv: string | null
  distributor_name: string | null
  derniere_visite: string | null
  /** Statut de la dernière visite : soumis / validé / rejeté. */
  derniere_visite_statut: string | null
  jours_depuis: number | null
  frequence_jours: number | null
  etat: FraicheurEtat
  /** Visité au moins une fois dans la fenêtre de suivi (12 mois par défaut). */
  suivi: boolean
  niveau: string | null
  score_global: number | null
  visite_id: string | null
}

export interface SyntheseZone {
  zone: string
  pdv_total: number
  pdv_visites: number
  pdv_non_visites: number
  /** PDV sous couverture : au moins une visite dans la fenêtre de suivi. */
  pdv_suivis: number
  /** Jamais vus sur la fenêtre : hors alertes, à prospecter. */
  a_prospecter: number
  a_jour: number
  en_retard: number
  jamais_visites: number
  /** PDV SUIVIS en retard. Seul chiffre à traiter aujourd'hui. */
  alertes: number
  /** Ancienne définition (retard + jamais visités), conservée pour comparaison. */
  alertes_toutes: number
  dispo_moyenne: number | null
  perfect_store_pct: number | null
}

/** Perfect Store › Agences : une ligne par agence (RPC perfect_store_par_agence_filtre). */
export interface PerfectStoreAgence {
  agence_code: string
  agence_nom: string
  merchandisers: number
  visites: number
  pdv_visites: number
  /** PDV dont la dernière visite de la période (par cette agence) a un résultat. */
  pdv_evalues: number
  pdv_perfect_store: number
  perfect_store_pct: number | null
  par_niveau: { niveau: string, nb_pdv: number }[]
  dispo_moyenne_pct: number | null
  visibilite_moyenne_pct: number | null
  score_moyen_pct: number | null
  /** Dernière visite sans disponibilité calculable : type de PDV sans seuil. */
  pdv_sans_seuil: number
  /** Visites sans résultat : ni produits ni visibilité saisis. */
  visites_sans_releve: number
}

export interface PdvHistoriquePoint {
  visite_id: string
  date_visite: string
  commercial: string | null
  niveau: string | null
  score_global: number | null
  dispo_rayon: number | null
  visibilite: number | null
  promotion: number | null
  assortiment: number | null
}

export interface PeriodeMoyennes {
  visites: number
  score_moyen?: number | null
  dispo_moyenne?: number | null
  visibilite_moyenne?: number | null
  promotion_moyenne?: number | null
  perfect_store_pct?: number | null
}

export interface PdvComparaison {
  periode1: PeriodeMoyennes
  periode2: PeriodeMoyennes
}

export interface CouvertureCommercial {
  commercial: string
  email: string
  /** Tous les passages, y compris plusieurs sur le même PDV. */
  nb_visites: number
  /** PDV distincts touchés. */
  nb_pdv: number
  /** Jours pendant lesquels au moins une visite a été faite. */
  nb_jours: number
  /** nb_visites / nb_jours — à comparer à l'objectif journalier. */
  visites_par_jour: number | null
  pdv_visites: { pdv_id: string; nom_pdv: string; passages: number; derniere_visite: string }[]
}

export interface CoverageKpi {
  periode: string
  pdv_vus: number
  pdv_total: number
  couverture_pct: number | null
}

/**
 * Retour de dashboard_perfect_store_filtre : les KPI Perfect Store en base PDV
 * distincts (un PDV = sa dernière visite scorée de la période : `pdv_perfect_stores`
 * = « conformes à la dernière visite »), le suivi du statut, la couverture
 * effective (PDV uniques / parc) et la couverture des visites (tous passages).
 */
export interface PerfectStoreDashboardKpi extends PerfectStoreGlobalKpi {
  pdv_scores: number
  pdv_perfect_stores: number
  pdv_perfect_store_pct: number | null
  pdv_non_conformes: number
  /**
   * Suivi du statut (réunion de décembre 2026). Absents tant que la migration
   * 20261229120000 n'est pas appliquée.
   * Acquis : déjà réussis au moins une fois, à la fin de la période.
   * Additionnels : première réussite dans la période.
   * À corriger : acquis dont la dernière visite évaluée n'a plus de niveau.
   */
  pdv_acquis?: number
  pdv_additionnels?: number
  pdv_a_corriger?: number
  par_niveau: PerfectStoreNiveauCount[]
  pdv_vus: number
  pdv_total: number
  couverture_pct: number | null
  /** Nombre total de passages sur la période — les visites répétées comptent. */
  visites_total: number
  /** Distribution numérique : part des SKU relevés à quantité >= 1. */
  presence_moyenne_pct: number | null
  par_categorie: PresenceCategorie[]
}

/** Présence vs disponibilité pour une famille de produits (evap / imp / scm). */
export interface PresenceCategorie {
  categorie: string
  presence_pct: number | null
  disponibilite_pct: number | null
}

/** Présence vs disponibilité pour un SKU clé (rôle phare ou nouveauté). */
export interface PresenceSku {
  reference_nom: string
  role: string
  categorie: string
  releves: number
  presents: number
  disponibles: number
  presence_pct: number | null
  disponibilite_pct: number | null
}

export interface PerfectStoreEvolutionPoint {
  date: string
  perfect_stores: number
  /** PDV distincts scorés ce jour-là. */
  pdv_scores: number
  perfect_store_pct: number | null
}

export interface PerfectStoreManqueItem {
  visite_id: string
  pdv_id: string
  nom_pdv: string
  type_pdv: string
  division: string | null
  zone: string | null
  quartier: string | null
  distributor_name: string | null
  niveau_actuel: string | null
  niveau_cible: string
  /** Vrai si une famille est sous sa note minimale (EVAP 60 %, IMP 70 %), ou si rien n'est évaluable. */
  dispo_manque: boolean
  /** Moyenne des familles : information. */
  dispo_rayon: number | null
  /** Toujours faux depuis le 29/12/2026 : l'assortiment ne bloque plus. */
  assortiment_manque: boolean
  /** Note et note minimale de chaque famille (absentes tant que la migration du 29/12 n'est pas appliquée). */
  dispo_rayon_evap?: number | null
  dispo_rayon_imp?: number | null
  dispo_rayon_scm?: number | null
  seuil_evap?: number | null
  seuil_imp?: number | null
  seuil_scm?: number | null
  visibilite_manques: string[]
  promotion_manques: string[]
}

export interface PerfectStoreListItem {
  visite_id: string
  pdv_id: string
  nom_pdv: string
  type_pdv: string
  zone: string | null
  date_visite: string
  commercial: string | null
  niveau: string
  score_global: number | null
  dispo_rayon: number | null
  assortiment: number | null
  visibilite: number | null
  promotion: number | null
}

export interface PerfectStoreListPage {
  items: PerfectStoreListItem[]
  total: number
}

// Référentiels B + dérivé tierConfig (niveaux) pour l'affichage du tableau de seuils.
export interface PerfectStoreDashboardRefs extends PerfectStoreRefsB {
  tierConfig: { ps_tier: string; osa_min: number; assort_min: number; visi_min: number; promo_min: number | null; rang: number }[]
}

/** Blocs du tableau de bord dont l'échec de chargement est signalé (voir `erreurs`). */
export type BlocPerfectStore = 'parType' | 'evolution' | 'manques' | 'couvertureCommerciaux' | 'presenceSkus' | 'pertes'

export function usePerfectStore() {
  const supabase = useSupabaseClient()
  /**
   * Dernière erreur de chargement par bloc (absente si le dernier appel a
   * réussi). Les fonctions de liste renvoient [] en cas d'échec pour ne pas
   * casser les autres écrans ; sans ce relevé, la page affichait « Aucune
   * visite sur cette période » alors que la requête avait échoué.
   */
  const erreurs = reactive<Partial<Record<BlocPerfectStore, unknown>>>({})
  const noterErreur = (bloc: BlocPerfectStore, error: unknown) => { erreurs[bloc] = error }
  const effacerErreur = (bloc: BlocPerfectStore) => { delete erreurs[bloc] }

  const refs = useState<PerfectStoreDashboardRefs | null>('ps-refs-b', () => null)
  const loaded = useState<boolean>('ps-refs-b-loaded', () => false)
  /**
   * Dernière erreur du KPI global du dashboard (null si le dernier appel a
   * réussi). Permet à la page d'afficher « délai dépassé, réessaie » plutôt
   * que « lance les migrations » quand la base est simplement saturée.
   */
  const dashboardError = useState<{ message: string; code?: string; status?: number } | null>('ps-dashboard-error', () => null)

  async function fetchRefs(force = false) {
    if (loaded.value && !force && refs.value) return refs.value
    try {
      const [corr, poids, seuils, assortiment, sg, niv, elements, standards, segmentMap, seuilsMt, seuilsCat] = await Promise.all([
        supabase.from('correspondance_reference').select('categorie_jsonb, sku_key, reference_produit(nom, role)'),
        supabase.from('poids_reference').select('canal, base_calcul, poids, reference_produit(nom)'),
        supabase.from('seuil_disponibilite').select('segment, grade, quantite_min, reference_produit(nom)'),
        supabase.from('standard_assortiment').select('segment, grade, sku_cibles, min_sku_presents, heros_obligatoires'),
        supabase.from('segment_grade_type_pdv').select('segment, grade, type_pdv(nom, categorie_pdv(canal))'),
        supabase.from('niveau_perfect_store').select('code, rang, visibilite_min, promotion_min').order('rang', { ascending: false }),
        supabase.from('element_visibilite').select('id, segment, code, nom, pilier, emplacement, optionnel'),
        supabase.from('standard_visibilite').select('segment, niveau_perfect_store, requis, element_visibilite(code)'),
        supabase.from('segment_visibilite_type_pdv').select('segment, type_pdv(nom)'),
        supabase.from('seuil_disponibilite_mt').select('segment_mt, quantite_min, facings, reference_produit(nom)'),
        // Seuils par catégorie (EVAP 60 %, IMP 70 %). Sans cette table (migration
        // du 29/12 pas encore appliquée), l'aperçu ne peut pas juger la disponibilité.
        supabase.from('seuil_disponibilite_categorie').select('seuil_min, categorie_produit(code)'),
      ])
      const firstError = [corr, poids, seuils, assortiment, sg, niv, elements, standards, segmentMap].find(result => result.error)?.error
      if (firstError) throw firstError

      const nomOf = (r: any) => r?.reference_produit?.nom ?? r?.reference_produit?.[0]?.nom ?? ''
      const one = (value: any) => Array.isArray(value) ? value[0] : value
      refs.value = {
        correspondance: (corr.data || []).map((r: any) => ({
          categorie_jsonb: r.categorie_jsonb,
          sku_key: r.sku_key,
          reference_nom: nomOf(r),
          role: one(r.reference_produit)?.role,
        })),
        poids: (poids.data || []).map((r: any) => ({
          reference_nom: nomOf(r),
          canal: r.canal,
          base_calcul: r.base_calcul,
          poids: Number(r.poids),
        })),
        seuils: (seuils.data || []).map((r: any) => ({ reference_nom: nomOf(r), segment: r.segment, grade: r.grade, quantite_min: r.quantite_min })),
        seuilsMt: (seuilsMt.data || []).map((r: any) => ({ reference_nom: nomOf(r), segment_mt: r.segment_mt, quantite_min: r.quantite_min, facings: r.facings })),
        assortmentStandards: (assortiment.data || []).map((r: any) => ({
          segment: r.segment,
          grade: r.grade,
          sku_cibles: Number(r.sku_cibles),
          min_sku_presents: Number(r.min_sku_presents),
          heros_obligatoires: !!r.heros_obligatoires,
        })),
        segmentGrade: (sg.data || []).map((r: any) => {
          const tp = Array.isArray(r.type_pdv) ? r.type_pdv[0] : r.type_pdv
          const cp = tp ? (Array.isArray(tp.categorie_pdv) ? tp.categorie_pdv[0] : tp.categorie_pdv) : null
          return { type_pdv_nom: tp?.nom ?? '', canal: cp?.canal ?? null, segment: r.segment, grade: r.grade }
        }),
        visibilityElements: (elements.data || []) as any,
        visibilityStandards: (standards.data || []).map((standard: any) => ({
          segment: standard.segment,
          niveau_perfect_store: standard.niveau_perfect_store,
          element_code: one(standard.element_visibilite)?.code ?? '',
          requis: standard.requis,
        })).filter((standard: any) => standard.element_code),
        visibilitySegmentMap: (segmentMap.data || []).map((mapping: any) => ({
          type_pdv_nom: one(mapping.type_pdv)?.nom ?? '',
          segment: mapping.segment,
        })).filter((mapping: any) => mapping.type_pdv_nom),
        niveaux: (niv.data || []).map((n: any) => ({
          code: n.code,
          rang: n.rang,
          visibilite_min: n.visibilite_min,
          promotion_min: n.promotion_min,
        })),
        seuilsCategorie: (seuilsCat.data || []).map((r: any) => ({
          code: one(r.categorie_produit)?.code ?? '',
          seuil_min: r.seuil_min == null ? null : Number(r.seuil_min),
        })).filter((r: any) => r.code),
        tierConfig: (niv.data || []).map((n: any) => ({
          ps_tier: n.code,
          // Plus de seuil de disponibilité par niveau : voir seuilsCategorie.
          osa_min: 0,
          assort_min: 1,
          visi_min: n.visibilite_min == null ? 0 : Number(n.visibilite_min) / 100,
          promo_min: n.promotion_min == null ? null : Number(n.promotion_min) / 100,
          rang: n.rang,
        })),
      }
      loaded.value = true
    }
    catch (err) {
      console.error('usePerfectStore (B): échec chargement référentiels', err)
    }
    return refs.value
  }

  /** Aperçu offline (parité SQL calculer_perfect_store). Nécessite fetchRefs(). */
  function scoreVisite(data: VisiteData, pdv: { sous_categorie_pdv?: string | null; canal?: string | null }): PerfectStoreResultB | null {
    if (!refs.value) return null
    return scoreVisiteB(data, pdv, refs.value)
  }

  /** KPI global calculé côté PostgreSQL sur toutes les visites scorées. */
  async function fetchGlobalKpi(): Promise<PerfectStoreGlobalKpi | null> {
    const { data, error } = await supabase.from('v_perfect_store_global')
      .select('visites_scorees, perfect_stores, perfect_store_pct, score_global_moyen_pct, osa_moyen_pct, assortiment_moyen_pct, visibilite_moyenne_pct, promotion_moyenne_pct')
      .maybeSingle()
    // Une erreur remonte à l'appelant : renvoyer null la faisait passer pour
    // « aucune visite évaluée ».
    if (error) {
      console.warn('v_perfect_store_global (B) indisponible', error.message)
      throw error
    }
    return data as PerfectStoreGlobalKpi | null
  }

  /**
   * Filtres du dashboard : géographie + période.
   * dateDebut / dateFin sont des bornes INCLUSIVES au format AAAA-MM-JJ.
   * Les vues globales sans paramètre ne savent pas filtrer par date : dès qu'une
   * borne est posée, il faut passer par la RPC — d'où leur présence dans
   * hasDashFilters.
   */
  type DashFilters = {
    division?: string
    territoire?: string
    area?: string
    distributeur?: string
    dateDebut?: string
    dateFin?: string
  }
  /**
   * Vrai dès que l'appelant fournit un objet de filtres, même vide.
   *
   * Le test portait avant sur « au moins un filtre non vide », ce qui renvoyait
   * le dashboard vers les vues globales dès que l'utilisateur choisissait la
   * période « Tout » sans filtre géographique. Or ces vues comptent des VISITES
   * là où les RPC comptent des PDV distincts : la même page affichait alors deux
   * dénominateurs contradictoires. Les RPC acceptent tous leurs paramètres à
   * null — passer par elles en permanence ne coûte rien et garantit une base de
   * comptage unique. Les vues ne servent plus qu'aux écrans qui n'ont pas de
   * filtres du tout (perfect-store/liste.vue et sa recherche texte).
   */
  const hasDashFilters = (f?: DashFilters) => !!f
  const dashFilterParams = (f: DashFilters) => ({
    p_division: f.division || null,
    p_territoire: f.territoire || null,
    p_area: f.area || null,
    p_distributeur: f.distributeur || null,
    p_date_debut: f.dateDebut || null,
    p_date_fin: f.dateFin || null,
  })

  /** KPI par catégorie de PDV (RPC filtrée si un filtre dashboard est actif). */
  async function fetchKpiParType(filters?: DashFilters): Promise<PerfectStoreTypeKpi[]> {
    if (hasDashFilters(filters)) {
      const { data, error } = await (supabase.rpc as any)('perfect_store_par_type_filtre', dashFilterParams(filters!))
      if (!error) { effacerErreur('parType'); return (data || []) as PerfectStoreTypeKpi[] }
      console.warn('perfect_store_par_type_filtre indisponible (migration 20260717140000 ?), repli non filtré', error.message)
    }
    // Repli sans filtre : la vue compte des visites, pas des PDV distincts.
    // On la remappe pour que l'appelant n'ait qu'une seule forme à gérer.
    const { data, error } = await supabase.from('v_perfect_store_par_categorie_pdv')
      .select('type_pdv, visites_scorees, perfect_stores, perfect_store_pct, score_global_moyen_pct')
    if (error) {
      console.warn('v_perfect_store_par_categorie_pdv (B) indisponible', error.message)
      noterErreur('parType', error)
      return []
    }
    effacerErreur('parType')
    return (data || []).map((row: any) => ({
      type_pdv: row.type_pdv,
      pdv_scores: row.visites_scorees,
      pdv_perfect_stores: row.perfect_stores,
      perfect_store_pct: row.perfect_store_pct,
      score_global_moyen_pct: row.score_global_moyen_pct,
      visites_scorees: row.visites_scorees,
    })) as PerfectStoreTypeKpi[]
  }

  async function fetchCoverage(): Promise<CoverageKpi | null> {
    const currentPeriod = new Date().toISOString().slice(0, 7)
    const { data, error } = await supabase.from('v_couverture_globale')
      .select('periode, pdv_vus, pdv_total, couverture_pct')
      .eq('periode', currentPeriod)
      .maybeSingle()
    // Une erreur remonte à l'appelant : null s'affichait « 0 / 0 ».
    if (error) {
      console.warn('v_couverture_globale indisponible', error.message)
      throw error
    }
    return data as CoverageKpi | null
  }

  async function fetchStoresByTier(tier: string, page = 1, perPage = 5, filters?: DashFilters): Promise<PerfectStoreListPage> {
    if (hasDashFilters(filters)) {
      const { data, error } = await (supabase.rpc as any)('perfect_store_liste_filtre', {
        p_niveau: tier,
        p_type: null,
        p_page: page,
        p_per_page: perPage,
        p_order: 'date',
        ...dashFilterParams(filters!),
      })
      if (error) throw error
      return { items: (data?.items || []) as PerfectStoreListItem[], total: data?.total || 0 }
    }
    const from = (page - 1) * perPage
    const to = from + perPage - 1
    const { data, count, error } = await supabase
      .from('v_perfect_store_liste')
      .select(
        'visite_id, pdv_id, nom_pdv, type_pdv, zone, date_visite, commercial, niveau, score_global, dispo_rayon, assortiment, visibilite, promotion',
        { count: 'exact' },
      )
      .eq('niveau', tier)
      .order('date_visite', { ascending: false })
      .range(from, to)

    if (error) throw error
    return {
      items: (data || []) as PerfectStoreListItem[],
      total: count || 0,
    }
  }

  /** Liste plate filtrable (tous niveaux + non conformes) depuis v_perfect_store_liste_full. */
  async function fetchPerfectStoreListe(opts: {
    niveau?: string
    type?: string
    search?: string
    page?: number
    perPage?: number
    filters?: DashFilters
  } = {}): Promise<PerfectStoreListPage> {
    const page = opts.page && opts.page > 0 ? opts.page : 1
    const perPage = opts.perPage || 20
    if (hasDashFilters(opts.filters)) {
      const { data, error } = await (supabase.rpc as any)('perfect_store_liste_filtre', {
        p_niveau: opts.niveau && opts.niveau !== 'TOUS' ? opts.niveau : null,
        p_type: opts.type || null,
        p_page: page,
        p_per_page: perPage,
        p_order: 'score',
        p_search: opts.search?.trim() || null,
        ...dashFilterParams(opts.filters!),
      })
      if (error) throw error
      return { items: (data?.items || []) as PerfectStoreListItem[], total: data?.total || 0 }
    }
    const from = (page - 1) * perPage
    const to = from + perPage - 1
    let query = supabase
      .from('v_perfect_store_liste_full')
      .select(
        'visite_id, pdv_id, nom_pdv, type_pdv, zone, date_visite, commercial, niveau, score_global, dispo_rayon, assortiment, visibilite, promotion',
        { count: 'exact' },
      )
    // 'CONFORMES' est une sentinelle comprise par la RPC (tous niveaux Perfect
    // Store confondus) ; la vue ne connaît que les codes réels et 'NON CONFORME'.
    if (opts.niveau === 'CONFORMES') query = query.neq('niveau', 'NON CONFORME')
    else if (opts.niveau && opts.niveau !== 'TOUS') query = query.eq('niveau', opts.niveau)
    if (opts.type) query = query.eq('type_pdv', opts.type)
    const search = opts.search?.trim()
    if (search) query = query.or(`nom_pdv.ilike.%${search}%,pdv_id.ilike.%${search}%,zone.ilike.%${search}%`)
    query = query.order('score_global', { ascending: false, nullsFirst: false }).range(from, to)

    const { data, count, error } = await query
    if (error) throw error
    return { items: (data || []) as PerfectStoreListItem[], total: count || 0 }
  }

  /** Évolution du taux de Perfect Stores par jour (RPC filtrée si filtres actifs). */
  async function fetchPerfectStoreEvolution(filters?: DashFilters): Promise<PerfectStoreEvolutionPoint[]> {
    if (hasDashFilters(filters)) {
      const { data, error } = await (supabase.rpc as any)('perfect_store_evolution_filtre', dashFilterParams(filters!))
      if (!error) { effacerErreur('evolution'); return (data || []) as PerfectStoreEvolutionPoint[] }
      console.warn('perfect_store_evolution_filtre indisponible (migration 20260717140000 ?), repli non filtré', error.message)
    }
    const { data, error } = await supabase
      .from('v_perfect_store_evolution')
      .select('date, perfect_stores, visites_scorees, perfect_store_pct')
      .order('date', { ascending: true })
    if (error) {
      console.warn('v_perfect_store_evolution indisponible', error.message)
      noterErreur('evolution', error)
      return []
    }
    effacerErreur('evolution')
    return (data || []).map((row: any) => ({
      date: row.date,
      perfect_stores: row.perfect_stores,
      pdv_scores: row.visites_scorees,
      perfect_store_pct: row.perfect_store_pct,
    })) as PerfectStoreEvolutionPoint[]
  }

  /** KPI globaux filtrés par géographie + période (RPC). */
  async function fetchGlobalKpiFiltre(f: DashFilters): Promise<PerfectStoreDashboardKpi | null> {
    const { data, error } = await (supabase.rpc as any)('dashboard_perfect_store_filtre', dashFilterParams(f))
    if (error) {
      console.warn('dashboard_perfect_store_filtre indisponible', error.message)
      dashboardError.value = { message: String(error.message || ''), code: error.code, status: (error as any).status }
      return null
    }
    dashboardError.value = null
    return data as PerfectStoreDashboardKpi
  }

  /**
   * Couverture des visites détaillée par merchandiser (tâche 2.2) : nombre de
   * passages, PDV distincts touchés, et la liste des PDV avec leur nombre de
   * passages — pour suivre l'objectif journalier (ex. 20 visites/jour).
   */
  /**
   * Fraîcheur des visites par PDV (lot 5) : état a_jour / en_retard / jamais_visite.
   *
   * PAGINÉE. PostgREST plafonne aussi les RPC qui renvoient un `setof` — mesuré
   * le 7 sept. 2026 : un commercial dont le périmètre compte 1 141 PDV n'en
   * recevait que 1 000, et les 141 manquants n'avaient aucun badge. La borne
   * `range()` fonctionne sur les RPC : on boucle jusqu'à une page incomplète,
   * sans plafond arbitraire.
   */
  async function fetchPdvFraicheur(
    f: DashFilters = {},
    etat: FraicheurEtat | '' = '',
    options: { suivi?: boolean | null; fenetreMois?: number | null } = {},
  ): Promise<PdvFraicheur[]> {
    // `p_date_debut` n'existe pas sur cette RPC : la fraîcheur regarde la
    // DERNIÈRE visite, une borne basse ferait paraître « jamais visité » un PDV
    // vu juste avant la période. `p_date_fin` fixe en revanche l'horloge.
    const { p_date_debut: _d, ...geo } = dashFilterParams(f)
    const args = {
      ...geo,
      p_etat: etat || null,
      p_fenetre_mois: options.fenetreMois ?? null,
      p_suivi: options.suivi ?? null,
    }
    const PAGE = 1000
    const lignes: PdvFraicheur[] = []
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await (supabase.rpc as any)('pdv_fraicheur_filtre', args)
        .range(from, from + PAGE - 1)
      if (error) {
        console.warn('pdv_fraicheur_filtre indisponible (migration 20260907130000 ?)', error.message)
        return lignes
      }
      const page = (data || []) as PdvFraicheur[]
      lignes.push(...page)
      if (page.length < PAGE) return lignes
    }
  }

  /** Synthèse par territoire (lot 5) : visités / non visités, alertes, dispo, PS. */
  async function fetchSyntheseZones(f: DashFilters = {}, fenetreMois: number | null = null): Promise<SyntheseZone[]> {
    const { data, error } = await (supabase.rpc as any)('synthese_zones_filtre', {
      ...dashFilterParams(f),
      p_fenetre_mois: fenetreMois,
    })
    if (error) {
      console.warn('synthese_zones_filtre indisponible (migration 20260907130000 ?)', error.message)
      return []
    }
    return (data || []) as SyntheseZone[]
  }

  /** Récap Perfect Store par agence (employeur de l'auteur de la visite). */
  async function fetchPerfectStoreParAgence(f: DashFilters = {}): Promise<PerfectStoreAgence[]> {
    const { data, error } = await (supabase.rpc as any)('perfect_store_par_agence_filtre', dashFilterParams(f))
    if (error) {
      console.warn('perfect_store_par_agence_filtre indisponible (migration 20261105120000 ?)', error.message)
      return []
    }
    return ((data || []) as PerfectStoreAgence[]).map(a => ({
      ...a,
      perfect_store_pct: a.perfect_store_pct == null ? null : Number(a.perfect_store_pct),
      dispo_moyenne_pct: a.dispo_moyenne_pct == null ? null : Number(a.dispo_moyenne_pct),
      visibilite_moyenne_pct: a.visibilite_moyenne_pct == null ? null : Number(a.visibilite_moyenne_pct),
      score_moyen_pct: a.score_moyen_pct == null ? null : Number(a.score_moyen_pct),
    }))
  }

  /** Historique Perfect Store d'un PDV, visite par visite (lot 5). */
  async function fetchPdvHistorique(pdvId: string): Promise<PdvHistoriquePoint[]> {
    const { data, error } = await (supabase.rpc as any)('pdv_historique_perfect_store', { p_pdv_id: pdvId })
    if (error) {
      console.warn('pdv_historique_perfect_store indisponible (migration 20260907130000 ?)', error.message)
      return []
    }
    return (data || []) as PdvHistoriquePoint[]
  }

  /** Moyennes d'un PDV sur deux périodes (lot 5). */
  async function fetchPdvComparaison(pdvId: string, p1: { debut: string; fin: string }, p2: { debut: string; fin: string }): Promise<PdvComparaison | null> {
    const { data, error } = await (supabase.rpc as any)('pdv_comparaison_periodes', {
      p_pdv_id: pdvId, p_debut1: p1.debut, p_fin1: p1.fin, p_debut2: p2.debut, p_fin2: p2.fin,
    })
    if (error) {
      console.warn('pdv_comparaison_periodes indisponible (migration 20260907130000 ?)', error.message)
      return null
    }
    return (data || null) as PdvComparaison | null
  }

  async function fetchCouvertureParCommercial(f: DashFilters = {}): Promise<CouvertureCommercial[]> {
    const { data, error } = await (supabase.rpc as any)('couverture_visites_par_commercial', dashFilterParams(f))
    if (error) {
      console.warn('couverture_visites_par_commercial indisponible', error.message)
      noterErreur('couvertureCommerciaux', error)
      return []
    }
    effacerErreur('couvertureCommerciaux')
    return (data || []) as CouvertureCommercial[]
  }

  /**
   * Présence vs disponibilité par SKU clé (tâche 3.3) : les références de rôle
   * « phare » (2 SKU clés) et « nouveaute » (gamme Délice). La liste est pilotée
   * par reference_produit.role, pas codée en dur.
   */
  async function fetchPresenceSkus(f: DashFilters = {}): Promise<PresenceSku[]> {
    const { data, error } = await (supabase.rpc as any)('dashboard_presence_skus', dashFilterParams(f))
    if (error) {
      console.warn('dashboard_presence_skus indisponible', error.message)
      noterErreur('presenceSkus', error)
      return []
    }
    effacerErreur('presenceSkus')
    return (data || []) as PresenceSku[]
  }

  /**
   * PDV avec leurs critères manquants pour atteindre le niveau supérieur.
   * Filtré géographie + période comme le reste du dashboard : la RPC ne garde
   * que la dernière visite de chaque PDV dans la période (la vue brute émet
   * une ligne par visite, tri déjà appliqué côté SQL).
   */
  async function fetchPerfectStoreManques(f: DashFilters = {}, limit = 50): Promise<PerfectStoreManqueItem[]> {
    const { data, error } = await (supabase.rpc as any)('perfect_store_manques_filtre', {
      ...dashFilterParams(f),
      p_limit: limit,
    })
    if (error) {
      console.warn('perfect_store_manques_filtre indisponible', error.message)
      noterErreur('manques', error)
      return []
    }
    effacerErreur('manques')
    return (data || []) as PerfectStoreManqueItem[]
  }

  /** PDV au statut perdu ou en baisse sur la période (null en cas d'échec : voir erreurs.pertes). */
  async function fetchPertes(f: DashFilters = {}, opts: { type?: TypePerte | '', page?: number, perPage?: number } = {}): Promise<PertesPerfectStore | null> {
    const perPage = opts.perPage || 10
    const { data, error } = await (supabase.rpc as any)('perfect_store_pertes_filtre', {
      ...dashFilterParams(f),
      p_type: opts.type || null,
      p_limit: perPage,
      p_offset: (Math.max(opts.page || 1, 1) - 1) * perPage,
    })
    if (error) {
      console.warn('perfect_store_pertes_filtre indisponible (migration 20261222100000 ?)', error.message)
      noterErreur('pertes', error)
      return null
    }
    effacerErreur('pertes')
    return data as PertesPerfectStore
  }

  /** Mobile et fiche PDV : pertes des 90 derniers jours sur les PDV de l'utilisateur. Lève en cas d'échec. */
  async function fetchMesPertes(opts: { pdvId?: string, limit?: number, offset?: number } = {}): Promise<PertesPerfectStore> {
    const { data, error } = await (supabase.rpc as any)('mes_pertes_perfect_store', {
      p_pdv_id: opts.pdvId || null,
      p_limit: opts.limit ?? 50,
      p_offset: opts.offset ?? 0,
    })
    if (error) throw error
    return data as PertesPerfectStore
  }

  /** Notes minimales par famille (EVAP 60 %, IMP 70 %). Vide si la table manque encore. */
  async function fetchSeuilsCategorie(): Promise<SeuilCategorie[]> {
    const { data, error } = await supabase.from('seuil_disponibilite_categorie' as any).select('seuil_min, categorie_produit(code)')
    if (error) {
      console.warn('seuil_disponibilite_categorie indisponible (migration 20261229110000 ?)', error.message)
      return []
    }
    return (data || []).map((r: any) => ({
      code: (Array.isArray(r.categorie_produit) ? r.categorie_produit[0] : r.categorie_produit)?.code ?? '',
      seuil_min: r.seuil_min == null ? null : Number(r.seuil_min),
    })).filter((r: SeuilCategorie) => r.code)
  }

  /**
   * Carte Perfect Store d'une visite (application mobile) : niveau atteint,
   * notes par famille, et ce qui manque pour le niveau suivant. `null` si la
   * visite n'a pas de résultat (visite sans relevé). Les manques viennent de
   * perfect_store_comparaison appelée sur la visite elle-même ; si cet appel
   * échoue, la carte garde le niveau et les notes.
   */
  async function fetchCarteVisite(visiteId: string): Promise<CarteVisitePerfectStore | null> {
    const [res, niv, seuils] = await Promise.all([
      supabase.from('resultat_perfect_store' as any)
        .select('niveau, score_global, dispo_rayon_evap, dispo_rayon_imp, dispo_rayon_scm, visibilite, promotion')
        .eq('visite_id', visiteId).maybeSingle(),
      supabase.from('niveau_perfect_store' as any).select('code, rang'),
      fetchSeuilsCategorie(),
    ])
    if (res.error) throw res.error
    if (!res.data) return null
    const resultat = res.data as unknown as ResultatVisite
    const vise = niveauSuivant(resultat.niveau, ((niv.data || []) as any[]).map(n => ({ code: n.code, rang: Number(n.rang) })))
    let comparaison: ComparaisonPerte | null = null
    // Au plus haut niveau, on compare au niveau atteint : rien ne manque.
    const { data, error } = await (supabase.rpc as any)('perfect_store_comparaison', {
      p_visite_avant: visiteId, p_visite_apres: visiteId, p_niveau: vise ?? resultat.niveau,
    })
    if (error) console.warn('perfect_store_comparaison indisponible', error.message)
    else comparaison = (data as ComparaisonPerte) ?? null
    return carteVisite(resultat, seuils, vise, comparaison)
  }

  return {
    refs,
    dashboardError,
    erreurs,
    fetchRefs,
    scoreVisite,
    fetchGlobalKpi,
    fetchKpiParType,
    fetchCoverage,
    fetchStoresByTier,
    fetchPerfectStoreListe,
    fetchPerfectStoreEvolution,
    fetchPerfectStoreManques,
    fetchGlobalKpiFiltre,
    fetchCouvertureParCommercial,
    fetchPdvFraicheur,
    fetchSyntheseZones,
    fetchPerfectStoreParAgence,
    fetchPdvHistorique,
    fetchPdvComparaison,
    fetchPresenceSkus,
    fetchPertes,
    fetchMesPertes,
    fetchSeuilsCategorie,
    fetchCarteVisite,
  }
}
