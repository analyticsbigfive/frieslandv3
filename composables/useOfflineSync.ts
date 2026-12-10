import type { OfflineQueueItem } from '~/types'

const isOnline = ref(true)
const isSyncing = ref(false)
const queue = ref<OfflineQueueItem[]>([])
const lastSyncAt = ref<number | null>(null)
const lastSyncError = ref<string | null>(null)

let offlineSyncInitialized = false
let processQueueRunner: null | (() => Promise<void>) = null
let retryTimer: number | null = null

async function saveQueueToStorage() {
  if (!import.meta.client) return
  const { saveQueue } = useOfflineData()
  await saveQueue(queue.value)
}

// Storage renvoie 409 / « Duplicate » / « already exists » selon la version.
function estDejaPresent(error: any): boolean {
  const status = Number(error?.statusCode ?? error?.status)
  return status === 409 || /duplicate|already exists/i.test(String(error?.message || error?.error || ''))
}

async function initializeOfflineQueue() {
  if (!import.meta.client || offlineSyncInitialized) {
    return
  }

  offlineSyncInitialized = true
  isOnline.value = navigator.onLine

  // Load from IndexedDB
  const { loadQueue } = useOfflineData()
  try {
    queue.value = await loadQueue()
  }
  catch {
    queue.value = []
  }
  // `processing` n'est qu'un état transitoire en mémoire, mais la file est
  // enregistrée pendant une synchro (addToQueue du tracking toutes les 5 min).
  // Si l'app a été tuée à ce moment-là, l'élément doit repartir, sinon il n'est
  // plus jamais retenté ni compté.
  let repris = false
  for (const item of queue.value) {
    if (item.status === 'processing') {
      item.status = 'pending'
      repris = true
    }
  }
  if (repris) await saveQueueToStorage()

  // One-time migration from localStorage
  try {
    const legacyQueue = localStorage.getItem('offline-queue')
    if (legacyQueue) {
      const legacyItems: OfflineQueueItem[] = JSON.parse(legacyQueue)
      if (legacyItems.length > 0 && queue.value.length === 0) {
        queue.value = legacyItems
        await saveQueueToStorage()
      }
      localStorage.removeItem('offline-queue')
    }
  }
  catch {
    // Ignore localStorage migration errors
  }

  window.addEventListener('online', () => {
    isOnline.value = true
    void processQueueRunner?.()
  })

  window.addEventListener('offline', () => {
    isOnline.value = false
  })

  const resumeSync = () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      void processQueueRunner?.()
    }
  }
  document.addEventListener('visibilitychange', resumeSync)
  window.addEventListener('pageshow', resumeSync)
  if (retryTimer) window.clearInterval(retryTimer)
  retryTimer = window.setInterval(() => {
    if (navigator.onLine && queue.value.some(item => item.status === 'pending' || item.status === 'error')) {
      void processQueueRunner?.()
    }
  }, 30000)
}

// Vide la file (mémoire + disque) sans passer par useOfflineSync() : appelée
// depuis logout(), après des await, là où les composables Nuxt
// (useSupabaseClient) ne sont plus disponibles.
export function viderFileHorsLigne() {
  queue.value = []
  void saveQueueToStorage()
}

export function useOfflineSync() {
  const supabase = useSupabaseClient()
  const user = useSupabaseUser()

  // Éléments de l'utilisateur connecté (et ceux d'avant la 1.0.9, sans ownerId).
  const estAMoi = (item: OfflineQueueItem) => !item.ownerId || item.ownerId === user.value?.id

  // initializeOfflineQueue is async but we fire-and-forget on first call
  void initializeOfflineQueue()

  function addToQueue(item: Omit<OfflineQueueItem, 'id' | 'timestamp' | 'retries' | 'status'>) {
    const queueItem: OfflineQueueItem = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      retries: 0,
      status: 'pending',
      ownerId: user.value?.id,
      ...item,
    }

    queue.value.push(queueItem)
    void saveQueueToStorage()

    if (isOnline.value) {
      void processQueue()
    }
  }

  async function processQueue() {
    if (isSyncing.value || !isOnline.value || !user.value) {
      return
    }

    isSyncing.value = true
    lastSyncError.value = null

    const pendingItems = queue.value.filter(item => (item.status === 'pending' || item.status === 'error') && estAMoi(item))

    for (const item of pendingItems) {
      try {
        item.status = 'processing'

        if (item.type === 'visite') {
          const { error } = await supabase
            .from('visites')
            .upsert({ ...item.data, sync_status: 'synced' }, { onConflict: 'visite_id' })

          if (error) {
            throw error
          }
        }
        else if (item.type === 'field_coaching') {
          const { error } = await (supabase.from('field_coaching') as any)
            .upsert(item.data, { onConflict: 'id' })
          if (error) {
            throw error
          }
        }
        else if (item.type === 'pdv') {
          const { error } = await supabase
            .from('pdv')
            .upsert(item.data, { onConflict: 'pdv_id' })

          if (error) {
            throw error
          }
        }
        else if (item.type === 'image') {
          // Pas d'upsert : le bucket n'a pas de policy UPDATE, donc réécrire un
          // objet existant est refusé. Or le chemin est fixe : si un passage
          // précédent a déposé le fichier puis échoué au rattachement, il existe
          // déjà — on le considère comme envoyé et on passe au rattachement.
          const { error } = await supabase.storage
            .from('visite-images')
            .upload(item.data.path, item.data.file, { contentType: 'image/jpeg', upsert: false })

          if (error && !estDejaPresent(error)) {
            throw error
          }

          // Photo de la devanture d'un PDV créé hors ligne (1.0.17) : son
          // adresse est déjà dans pdv.image_url, rien à rattacher. Photo d'un
          // « PDV fermé » : le signalement, en file juste après, la réclame
          // par son chemin.
          // Photo d'un concurrent saisi librement (1.0.22) : son adresse est
          // déjà dans data.concurrence.autres[].photo_url de la visite.
          if (item.data.pdvId || item.data.fermetureId || item.data.concurrentPhoto) {
            queue.value = queue.value.filter(queuedItem => queuedItem.id !== item.id)
            continue
          }

          const { data: urlData } = supabase.storage
            .from('visite-images')
            .getPublicUrl(item.data.path)
          const { data: visite, error: visiteError } = await (supabase
            .from('visites') as any)
            .select('image_urls')
            .eq('visite_id', item.data.visiteId)
            .maybeSingle()

          if (visiteError) throw visiteError
          const currentUrls = Array.isArray(visite?.image_urls) ? visite.image_urls : []
          if (!currentUrls.includes(urlData.publicUrl)) {
            const { data: updatedRows, error: updateError } = await (supabase
              .from('visites') as any)
              .update({ image_urls: [...currentUrls, urlData.publicUrl] })
              .eq('visite_id', item.data.visiteId)
              .select('visite_id')
            if (updateError) throw updateError
            if (!updatedRows?.length) {
              // The parent visit may still be in the queue. Keep this image pending
              // without consuming a retry so it is attempted after the parent.
              item.status = 'pending'
              continue
            }
          }
        }
        else if (item.type === 'routing_pdv') {
          // Statut d'une étape de tournée changé hors ligne (démarrée, faite,
          // passée). Mis en file APRÈS la visite qu'il référence (visite_id) :
          // la file est rejouée dans l'ordre, la visite arrive d'abord.
          const { error } = await (supabase.from('routing_pdv') as any)
            .update(item.data.update)
            .eq('id', item.data.id)

          if (error) {
            throw error
          }
        }
        else if (item.type === 'fermeture_pdv') {
          // « PDV fermé » signalé hors ligne. Mis en file APRÈS ses photos :
          // declarer_pdv_ferme refuse tant qu'elles ne sont pas reçues, l'essai
          // suivant passera. Id fixé dans l'app : un rejeu ne crée pas de doublon.
          const { error } = await (supabase.rpc as any)('declarer_pdv_ferme', item.data)

          if (error) {
            throw error
          }
        }
        else if (item.type === 'positions_batch') {
          // Ids générés côté client : le rejeu d'un batch déjà reçu est
          // ignoré (on conflict do nothing), le renvoi est donc sans risque.
          const { error } = await supabase
            .from('position_tournee')
            .upsert(item.data, { onConflict: 'id', ignoreDuplicates: true })

          if (error) {
            throw error
          }
        }

        queue.value = queue.value.filter(queuedItem => queuedItem.id !== item.id)
      }
      catch (err) {
        item.retries += 1
        item.status = item.retries >= 3 ? 'error' : 'pending'
        lastSyncError.value = item.retries >= 3
          ? 'Une donnée n’a pas pu être synchronisée après plusieurs tentatives.'
          : 'La synchronisation sera réessayée automatiquement.'
        console.error(`Erreur sync item ${item.id}:`, err)
      }
    }

    await saveQueueToStorage()
    if (queue.value.length === 0) lastSyncAt.value = Date.now()
    isSyncing.value = false
  }

  function clearQueue() {
    queue.value = []
    void saveQueueToStorage()
  }

  function retryFailed() {
    queue.value
      .filter(item => item.status === 'error')
      .forEach((item) => {
        item.status = 'pending'
        item.retries = 0
      })

    void saveQueueToStorage()
    void processQueue()
  }

  processQueueRunner = processQueue

  const pendingCount = computed(() =>
    queue.value.filter(item => item.status === 'pending' || item.status === 'processing').length
  )

  // Tout ce qui n'est pas encore sur le serveur pour l'utilisateur connecté,
  // erreurs comprises : c'est ce que la déconnexion ferait perdre.
  const unsyncedCount = computed(() => queue.value.filter(estAMoi).length)

  const errorCount = computed(() =>
    queue.value.filter(item => item.status === 'error').length
  )

  const pendingVisitCount = computed(() => queue.value.filter(item => item.type === 'visite' && item.status === 'pending').length)
  const pendingImageCount = computed(() => queue.value.filter(item => item.type === 'image' && item.status === 'pending').length)
  const errorVisitCount = computed(() => queue.value.filter(item => item.type === 'visite' && item.status === 'error').length)
  const errorImageCount = computed(() => queue.value.filter(item => item.type === 'image' && item.status === 'error').length)

  return {
    isOnline,
    isSyncing,
    lastSyncAt,
    lastSyncError,
    queue,
    pendingCount,
    unsyncedCount,
    errorCount,
    pendingVisitCount,
    pendingImageCount,
    errorVisitCount,
    errorImageCount,
    addToQueue,
    processQueue,
    clearQueue,
    retryFailed,
  }
}
