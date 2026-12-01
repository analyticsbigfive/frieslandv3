// stores/visites.ts
import { defineStore, skipHydrate } from 'pinia'
import { markRaw } from 'vue'
import type { Visite, DashboardStats } from '~/types'
import { isTimeoutError } from '~/utils/supabaseErrors'
import { conditionFiltreSituation, estSituationIndisponible, type FiltreSituation, type RecapSituationTournee } from '~/utils/situationTournee'

export const useVisitesStore = defineStore('visites', () => {
  const supabase = skipHydrate(markRaw(useSupabaseClient()))

  const visites = ref<Visite[]>([])
  const currentVisite = ref<Visite | null>(null)
  const loading = ref(false)
  const total = ref(0)
  const stats = ref<DashboardStats | null>(null)
  /**
   * Échecs du dernier chargement des statistiques, par partie (null si chargée).
   * `stats` est rempli de zéros en cas d'échec pour que la page s'affiche :
   * sans ce relevé, un échec se lisait « 0 visite ».
   */
  const statsErreurs = ref<{ global: unknown; parc: unknown; performance: unknown; parJour: unknown; distribution: unknown }>({
    global: null, parc: null, performance: null, parJour: null, distribution: null,
  })

  // Stats cache: TTL 5 minutes + deduplication
  const statsCacheTTL = 5 * 60 * 1000
  let statsCacheTimestamp = 0
  // false = dernier chargement « léger » (compteurs seuls, tableaux non rafraîchis).
  let statsComplet = false
  let statsPromise: Promise<void> | null = null

  // Filters
  const filters = ref({
    dateFrom: '',
    dateTo: '',
    commercial: '',
    email: '',
    pdv_id: '',
    zone: '',
    region: '',
    // Agence (profiles.employeur) et direction de l'auteur de la visite. La
    // page traduit ces choix en `auteurs` (comptes concernés) avant chaque chargement.
    agence: '',
    direction: '',
    auteurs: null as { ids: string[]; emails: string[] } | null,
    // Situation dans la tournée du jour (migration 20261105120000).
    situation: '' as FiltreSituation,
    page: 1,
    perPage: 50,
  })

  const SELECT_VISITE = '*, pdv:pdv_id(pdv_id, nom_pdv, zone, quartier, region, canal, sous_categorie_pdv, image_url, distributor_name)'
  // situation_tournee : colonne calculée (migration 20261105120000). Tant
  // qu'elle n'est pas appliquée, la lecture la demande une fois, essuie le
  // refus (42703) et repasse sans : la liste ne doit pas casser pour un badge.
  const SELECT_VISITE_SITUATION = `${SELECT_VISITE}, situation_tournee`
  const situationDisponible = ref(true)
  const selectVisite = () => (situationDisponible.value ? SELECT_VISITE_SITUATION : SELECT_VISITE)

  /** Applique les filtres courants à une requête, sans pagination. */
  function appliquerFiltres(query: any) {
    if (filters.value.dateFrom) {
      query = query.gte('date_visite', filters.value.dateFrom)
    }
    if (filters.value.dateTo) {
      // Borne stricte au jour suivant, et non `<= 23:59:59` : une visite
      // horodatée à 23:59:59.4 tombait hors de la plage ici alors que les RPC
      // du dashboard (qui font `< fin + 1 jour`) la comptaient. Deux écrans,
      // deux totaux, sur la même période.
      // toIsoJour sérialise sur les composantes locales : toISOString()
      // reculerait d'un jour pour tout fuseau à l'est de Greenwich.
      const lendemain = new Date(filters.value.dateTo + 'T00:00:00')
      lendemain.setDate(lendemain.getDate() + 1)
      query = query.lt('date_visite', toIsoJour(lendemain))
    }
    if (filters.value.commercial) {
      query = query.ilike('commercial', `%${filters.value.commercial}%`)
    }
    if (filters.value.email) {
      query = query.eq('email', filters.value.email)
    }
    if (filters.value.pdv_id) {
      query = query.eq('pdv_id', filters.value.pdv_id)
    }
    if (filters.value.auteurs) {
      // Beaucoup de visites jusqu'au 31/08/2026 n'ont pas de user_id : on les
      // rattache à leur auteur par l'e-mail (même casse que profiles.email).
      const { ids, emails } = filters.value.auteurs
      const conditions = [
        ids.length ? `user_id.in.(${ids.join(',')})` : '',
        emails.length ? `and(user_id.is.null,email.in.(${emails.map(e => `"${e.replace(/["\\]/g, '\\$&')}"`).join(',')}))` : '',
      ].filter(Boolean)
      // Aucun compte dans cette agence : aucune visite, plutôt que toutes.
      query = conditions.length ? query.or(conditions.join(',')) : query.is('id', null)
    }
    const situation = situationDisponible.value ? conditionFiltreSituation(filters.value.situation) : null
    if (situation === 'null') query = query.is('situation_tournee', null)
    else if (situation) query = query.in('situation_tournee', situation)
    return query
  }

  /** Lance `lire`, et le relance sans situation_tournee si la base ne la connaît pas encore. */
  async function avecRepliSituation<T extends { error: unknown }>(lire: () => PromiseLike<T>): Promise<T> {
    // Lu avant l'appel : le récap, lancé en même temps, peut avoir déjà
    // baissé le drapeau quand cette réponse arrive.
    const avecSituation = situationDisponible.value
    const r = await lire()
    if (!r.error || !avecSituation || !estSituationIndisponible(r.error)) return r
    console.warn('visites.situation_tournee indisponible (migration 20261105120000 non appliquée) : liste sans la situation dans la tournée.')
    situationDisponible.value = false
    return lire()
  }

  async function fetchVisites() {
    loading.value = true

    try {
      const from = (filters.value.page - 1) * filters.value.perPage
      const to = from + filters.value.perPage - 1
      const { data, count, error } = await avecRepliSituation(() => appliquerFiltres(supabase
        .from('visites')
        .select(selectVisite(), { count: 'exact' })
        .order('date_visite', { ascending: false }))
        .range(from, to))

      if (error) throw error
      visites.value = (data || []) as Visite[]
      total.value = count || 0
    }
    catch (err) {
      console.error('Erreur chargement visites:', err)
    }
    finally {
      loading.value = false
    }
  }

  /**
   * Toutes les visites correspondant aux filtres, sans pagination.
   * L'export lisait `visites` (la page affichée, 50 lignes) : depuis que
   * l'onglet est borné à un mois par défaut, un mois chargé produisait un
   * fichier tronqué sans le dire. Plafond de sécurité à 5000 lignes, signalé
   * à l'appelant plutôt que coupé en silence.
   *
   * Lu par pages de 1000 : PostgREST plafonne chaque réponse à 1000 lignes
   * (utils/fetchAll.ts), un simple .limit(5000) en rendait 1000 sans le dire.
   * Une ligne de plus que la limite est lue pour savoir si le fichier est tronqué.
   */
  async function fetchVisitesForExport(limite = 5000, onProgression?: (lues: number) => void): Promise<{ rows: Visite[]; tronque: boolean }> {
    const PAGE = 1000
    const rows: Visite[] = []
    for (let from = 0; from <= limite; from += PAGE) {
      const { data, error } = await avecRepliSituation(() => appliquerFiltres(supabase
        .from('visites')
        // Sans situation_tournee : absente du fichier Excel, et colonne
        // calculée évaluée ligne par ligne (jusqu'à 5000 appels par export).
        .select(SELECT_VISITE)
        .order('date_visite', { ascending: false })
        .order('id', { ascending: true }))
        .range(from, Math.min(from + PAGE - 1, limite)))
      if (error) throw error
      rows.push(...((data || []) as Visite[]))
      onProgression?.(Math.min(rows.length, limite))
      if (!data || data.length < PAGE) break
    }
    return { rows: rows.slice(0, limite), tronque: rows.length > limite }
  }

  /**
   * Récap par merchandiser sur la période (recap_situation_tournee) : visites
   * prévues, ajoutées le jour même, hors tournée dont PDV créé sur place.
   * Null tant que la migration 20261105120000 n'est pas appliquée.
   */
  const recapSituation = ref<RecapSituationTournee[] | null>(null)
  const recapSituationChargement = ref(false)
  async function fetchRecapSituation(debut: string, fin: string) {
    if (!situationDisponible.value) {
      recapSituation.value = null
      return
    }
    recapSituationChargement.value = true
    try {
      const { data, error } = await supabase.rpc('recap_situation_tournee', { p_debut: debut || null, p_fin: fin || null })
      if (error) {
        if (estSituationIndisponible(error)) {
          situationDisponible.value = false
          recapSituation.value = null
          return
        }
        throw error
      }
      recapSituation.value = (data || []) as RecapSituationTournee[]
    }
    finally {
      recapSituationChargement.value = false
    }
  }

  async function fetchVisiteById(id: string) {
    const { data, error } = await supabase
      .from('visites')
      .select('*, pdv:pdv_id(nom_pdv, zone, quartier, region)')
      .eq('visite_id', id)
      .single()

    if (error) throw error
    currentVisite.value = data as Visite
    return data
  }

  async function fetchVisiteByDatabaseId(id: string) {
    const { data, error } = await supabase
      .from('visites')
      .select('*, pdv:pdv_id(pdv_id, nom_pdv, zone, quartier, region, canal, sous_categorie_pdv, image_url)')
      .eq('id', id)
      .single()

    if (error) throw error
    currentVisite.value = data as Visite
    return data as Visite
  }

  async function createVisite(visite: Partial<Visite>) {
    const { data, error } = await supabase
      .from('visites')
      .insert(visite)
      .select()
      .single()

    if (error) throw error
    return data
  }

  async function updateVisite(id: string, updates: Partial<Visite>) {
    const { data, error } = await supabase
      .from('visites')
      .update(updates)
      .eq('visite_id', id)
      .select()
      .single()

    if (error) throw error
    return data
  }

  async function deleteVisite(id: string) {
    // .select() : une suppression refusée par la RLS ne renvoie pas d'erreur,
    // seulement 0 ligne.
    const { data, error } = await supabase
      .from('visites')
      .delete()
      .eq('visite_id', id)
      .select('id')

    if (error) throw error
    if (!data?.length) throw new Error('Visite non supprimée : seul un administrateur peut supprimer une visite')
    visites.value = visites.value.filter(v => v.visite_id !== id)
  }

  // leger : seulement les compteurs (v_stats_visites + nombre de PDV), pour le
  // bandeau du layout admin chargé à chaque page. Les tableaux (performance des
  // commerciaux, visites par jour, distribution) coûtent ~7 s de base de données
  // et ne servent qu'à la page Activité, qui appelle sans `leger`.
  async function fetchStats(options: { force?: boolean; leger?: boolean } = {}) {
    // Return cached if still valid (un cache léger ne satisfait pas un appel complet)
    if (!options.force && stats.value && Date.now() - statsCacheTimestamp < statsCacheTTL && (statsComplet || options.leger)) {
      return
    }

    // Deduplicate concurrent calls
    if (statsPromise) {
      return statsPromise
    }

    statsPromise = (async () => {
      try {
        // All 5 queries in parallel — each with individual error handling
        // En mode léger, les tableaux gardent leur dernière valeur connue.
        const precedent = (cle: 'performance_commerciaux' | 'visites_par_jour' | 'distribution_pdv') =>
          Promise.resolve({ data: (stats.value?.[cle] || []) as any[], error: null })
        const [statsResult, perfResult, jourResult, distResult, countResult] = await Promise.all([
          supabase.from('v_stats_visites').select('*').single().then(r => r).catch(() => ({ data: null, error: 'view missing' })),
          options.leger ? precedent('performance_commerciaux') : supabase.from('v_performance_commerciaux').select('*').limit(20).then(r => r).catch(() => ({ data: null, error: 'view missing' })),
          options.leger ? precedent('visites_par_jour') : supabase.from('v_visites_par_jour').select('*').limit(30).then(r => r).catch(() => ({ data: null, error: 'view missing' })),
          options.leger ? precedent('distribution_pdv') : supabase.from('v_distribution_pdv').select('*').then(r => r).catch(() => ({ data: null, error: 'view missing' })),
          supabase.from('pdv').select('*', { count: 'exact', head: true }).eq('is_active', true),
        ])

        // Log warnings for missing views
        const viewErrors: string[] = []
        if (statsResult.error) viewErrors.push('v_stats_visites')
        if (perfResult.error) viewErrors.push('v_performance_commerciaux')
        if (jourResult.error) viewErrors.push('v_visites_par_jour')
        if (distResult.error) viewErrors.push('v_distribution_pdv')

        if (viewErrors.length > 0) {
          const firstError = [statsResult, perfResult, jourResult, distResult].find(r => r.error)?.error
          if (isTimeoutError(firstError as any)) {
            // Base saturée, pas un problème de schéma : ne pas envoyer l'admin
            // relancer des migrations (vu en prod le 24 sept. 2026).
            console.warn('Vues de statistiques : délai dépassé côté Supabase (base saturée) :', viewErrors.join(', '))
          }
          else {
            console.warn('Vues SQL manquantes ou inaccessibles:', viewErrors.join(', '))
          }
        }

        const statsData = statsResult.data as any
        const perfData = (perfResult.data || []) as any[]
        const jourData = (jourResult.data || []) as any[]
        const distData = (distResult.data || []) as any[]
        const totalPDV = (countResult as any).count

        // Fallback: si v_stats_visites manquante, calculer les stats de base
        let fallbackStats: any = null
        let erreurRepli: unknown = null
        if (!statsData) {
          const { count, error: errCount } = await supabase.from('visites').select('*', { count: 'exact', head: true })
          erreurRepli = errCount
          const { count: monthCount } = await supabase.from('visites')
            .select('*', { count: 'exact', head: true })
            .gte('date_visite', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString())
          fallbackStats = {
            total_visites: count || 0,
            visites_month: monthCount || 0,
            commerciaux_actifs: 0,
            visites_today: 0,
            visites_week: 0,
          }
        }

        // Fallback: si v_distribution_pdv manquante, calculer depuis pdv
        let fallbackDist: any[] = distData
        if (!distData.length && !distResult.error) {
          // Data is just empty
        }
        else if (distResult.error) {
          const { data: pdvData } = await supabase
            .from('pdv')
            .select('sous_categorie_pdv')
            .eq('is_active', true)
          if (pdvData) {
            const grouped = new Map<string, number>()
            pdvData.forEach((p: any) => {
              const key = p.sous_categorie_pdv || 'Autre'
              grouped.set(key, (grouped.get(key) || 0) + 1)
            })
            fallbackDist = [...grouped.entries()]
              .map(([type, count]) => ({ type, count }))
              .sort((a, b) => b.count - a.count)
          }
        }

        const src = statsData || fallbackStats || {}

        stats.value = {
          total_visites: src.total_visites || 0,
          total_pdv: totalPDV || 0,
          total_commerciaux: src.commerciaux_actifs || 0,
          visites_today: src.visites_today || 0,
          visites_week: src.visites_week || 0,
          visites_month: src.visites_month || 0,
          taux_evap: src.taux_evap || 0,
          taux_imp: src.taux_imp || 0,
          taux_scm: src.taux_scm || 0,
          taux_uht: src.taux_uht || 0,
          taux_yaourt: src.taux_yaourt || 0,
          taux_prix_evap: 0,
          taux_prix_imp: 0,
          taux_prix_scm: 0,
          performance_commerciaux: perfData.map((p: any) => ({
            nom: p.nom,
            email: p.email,
            total_visites: p.total_visites,
            visites_mois: p.visites_mois,
            taux_completion: 0,
          })),
          visites_par_jour: jourData.map((j: any) => ({
            date: j.date,
            count: j.count,
          })),
          distribution_pdv: (fallbackDist.length ? fallbackDist : distData).map((d: any) => ({
            type: d.type,
            count: d.count,
          })),
        }

        // Une erreur sous forme de texte (« view missing ») n'est pas montrable :
        // objet vide = message générique de messageUtilisateur().
        const montrable = (e: unknown) => (e == null ? null : typeof e === 'string' ? {} : e)
        statsErreurs.value = {
          global: statsResult.error && erreurRepli ? montrable(erreurRepli) : null,
          parc: montrable((countResult as any).error),
          performance: options.leger ? statsErreurs.value.performance : montrable(perfResult.error),
          parJour: options.leger ? statsErreurs.value.parJour : montrable(jourResult.error),
          distribution: distResult.error && !fallbackDist.length ? montrable(distResult.error) : null,
        }

        statsCacheTimestamp = Date.now()
        statsComplet = !options.leger
      }
      catch (err) {
        console.error('Erreur chargement stats:', err)
        statsErreurs.value = { global: err, parc: err, performance: err, parJour: err, distribution: err }
        // Initialize with empty stats so the page still renders
        if (!stats.value) {
          stats.value = {
            total_visites: 0,
            total_pdv: 0,
            total_commerciaux: 0,
            visites_today: 0,
            visites_week: 0,
            visites_month: 0,
            taux_evap: 0,
            taux_imp: 0,
            taux_scm: 0,
            taux_uht: 0,
            taux_yaourt: 0,
            taux_prix_evap: 0,
            taux_prix_imp: 0,
            taux_prix_scm: 0,
            performance_commerciaux: [],
            visites_par_jour: [],
            distribution_pdv: [],
          }
        }
      }
      finally {
        statsPromise = null
      }
    })()

    return statsPromise
  }

  return {
    visites,
    currentVisite,
    loading,
    total,
    stats,
    statsErreurs,
    filters,
    situationDisponible,
    recapSituation,
    recapSituationChargement,
    fetchRecapSituation,
    fetchVisites,
    fetchVisitesForExport,
    fetchVisiteById,
    fetchVisiteByDatabaseId,
    createVisite,
    updateVisite,
    deleteVisite,
    fetchStats,
  }
})
