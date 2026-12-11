<template>
  <div class="mobile-page">
    <!-- Date header -->
    <div class="px-4 pt-4 pb-2">
      <section class="mobile-card p-4" aria-label="Progression du routing du jour">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="text-xs text-gray-400 uppercase tracking-wide">Mon routing</p>
            <p class="text-lg font-bold text-gray-900 dark:text-gray-100">{{ todayLabel }}</p>
          </div>
          <UButton
            variant="ghost"
            icon="i-heroicons-arrow-path"
            size="sm"
            :loading="routingStore.loading"
            aria-label="Actualiser le routing"
            @click="refreshRouting"
          />
        </div>

        <!-- Progress bar -->
        <template v-if="routingStore.todayRouting">
          <!-- 1.0.17 : objectif du jour (visite libre 3/20, pushcarts x/20), pas les seules étapes. -->
          <ProgressionJour :progression="routingStore.progressionJour" />
          <UBadge :color="routingStatusColor" variant="soft" size="xs" class="mt-2">
            {{ routingStatusLabel }}
          </UBadge>
        </template>
      </section>
    </div>

    <!-- No routing -->
    <div v-if="!routingStore.loading && !routingStore.todayRouting" class="px-4 py-12 text-center">
      <div class="w-20 h-20 mx-auto mb-4 bg-red-50 rounded-2xl flex items-center justify-center">
        <UIcon name="i-heroicons-map" class="w-10 h-10 text-fc-red opacity-50" />
      </div>
      <p class="font-semibold text-gray-700 dark:text-gray-200">Aucun routing prévu</p>
      <p class="mx-auto mt-1 max-w-[280px] text-sm text-gray-500 dark:text-gray-400">Votre superviseur n'a pas encore assigné de visites pour aujourd'hui.</p>
    </div>

    <!-- Loading skeleton -->
    <div v-else-if="routingStore.loading" class="px-4 py-4 space-y-3">
      <div v-for="i in 4" :key="i" class="mobile-card p-4 animate-pulse">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-full bg-gray-200" />
          <div class="flex-1 space-y-2">
            <div class="h-4 bg-gray-200 rounded w-2/3" />
            <div class="h-3 bg-gray-100 rounded w-1/3" />
          </div>
        </div>
      </div>
    </div>

    <!-- PDV routing list -->
    <div v-else class="px-4 py-2 space-y-3">
      <div
        v-for="rp in routingStore.routingPDVList"
        :key="rp.id"
        class="mobile-card overflow-hidden border-l-4 transition-all"
        :class="borderClass(rp)"
      >
        <div class="p-4">
          <div class="flex items-start gap-3">
            <!-- Step number -->
            <div
              class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
              :class="stepCircleClass(rp)"
            >
              <template v-if="rp.status === 'completed'">
                <UIcon name="i-heroicons-check" class="w-5 h-5" />
              </template>
              <template v-else-if="rp.status === 'skipped'">
                <UIcon name="i-heroicons-minus" class="w-5 h-5" />
              </template>
              <template v-else>
                {{ rp.position_order }}
              </template>
            </div>

            <!-- PDV Info -->
            <div class="flex-1 min-w-0">
              <h3 class="font-bold text-gray-900 dark:text-gray-100 text-sm">{{ libellePdv(rp) }}</h3>
              <!-- Type de PDV : canal Atom (Pushcart, Superette…) ou sous-catégorie brute -->
              <BadgeTypePdv :sous-categorie="rp.pdv?.sous_categorie_pdv" class="mt-1" />
              <p class="text-xs text-gray-400 mt-0.5">
                {{ rp.pdv?.zone || '' }}{{ rp.pdv?.quartier ? ` — ${rp.pdv.quartier}` : '' }}
              </p>
              <p v-if="rp.pdv?.adressage" class="text-xs text-gray-400">{{ rp.pdv.adressage }}</p>
              <!-- Repères pour trouver la boutique : photo de la devanture, itinéraire GPS. -->
              <div
                v-if="(rp.status === 'pending' || rp.status === 'in_progress') && (photoVisible(rp) || lienItineraire(rp.pdv))"
                class="mt-2 flex items-center gap-2"
              >
                <button
                  v-if="photoVisible(rp)"
                  type="button"
                  class="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100 ring-1 ring-gray-200 dark:bg-gray-800 dark:ring-gray-700"
                  :aria-label="`Voir la photo de ${libellePdv(rp)}`"
                  @click="ouvrirPhoto(rp)"
                >
                  <img
                    :src="photoPdv(rp.pdv) || ''"
                    alt=""
                    loading="lazy"
                    class="h-full w-full object-cover"
                    @error="photosEnErreur.add(rp.id)"
                  >
                </button>
                <UButton
                  v-if="lienItineraire(rp.pdv)"
                  size="xs"
                  variant="soft"
                  color="blue"
                  icon="i-heroicons-map"
                  @click="ouvrirItineraire(rp)"
                >
                  Itinéraire
                </UButton>
              </div>
              <!-- Visite ajoutée (visite libre, pushcart trouvé) qui ne compte pas : on dit pourquoi. -->
              <p v-for="r in remarquesVisiteLibre(rp.objectifs)" :key="r" class="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">{{ r }}</p>
              <span
                v-if="!pdvAGps(rp)"
                class="mt-1 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300"
              >
                <UIcon name="i-heroicons-map-pin" class="h-3 w-3" />
                Sans GPS — position enregistrée au démarrage
              </span>

              <!-- Objectifs -->
              <div v-if="hasObjectifs(rp)" class="flex flex-wrap gap-1 mt-2">
                <UBadge v-if="rp.objectifs.releve_stock" variant="soft" color="blue" size="xs">Stock</UBadge>
                <UBadge v-if="rp.objectifs.encaissement" variant="soft" color="green" size="xs">Encaissement</UBadge>
                <UBadge v-if="rp.objectifs.photos" variant="soft" color="purple" size="xs">Photos</UBadge>
                <UBadge v-if="rp.objectifs.merchandising" variant="soft" color="amber" size="xs">Merchandising</UBadge>
                <UBadge v-if="rp.objectifs.prospection" variant="soft" color="cyan" size="xs">Prospection</UBadge>
                <span v-if="rp.objectifs.custom" class="text-xs text-gray-500 dark:text-gray-400">{{ rp.objectifs.custom }}</span>
              </div>

              <!-- Timestamps -->
              <div v-if="rp.arrived_at || rp.completed_at" class="flex gap-3 mt-2 text-[10px] text-gray-400">
                <span v-if="rp.arrived_at">Arrivée {{ formatTime(rp.arrived_at) }}</span>
                <span v-if="rp.completed_at">Terminé {{ formatTime(rp.completed_at) }}</span>
              </div>

              <p v-if="rp.status === 'skipped' && etapeFermee(rp.result_notes)" class="mt-1 text-xs font-medium text-red-700 dark:text-red-300">
                Signalé fermé, photos envoyées : en attente de vérification.
              </p>

              <!-- Geofence validated -->
              <div v-if="rp.geofence_validated" class="mt-1">
                <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">GPS validé</span>
              </div>
            </div>

            <!-- Status badge -->
            <UBadge v-if="rp.status === 'skipped' && etapeFermee(rp.result_notes)" color="red" variant="soft" size="xs">
              Fermé
            </UBadge>
            <UBadge v-else :color="pdvStatusColor(rp.status)" variant="soft" size="xs">
              {{ pdvStatusLabel(rp.status) }}
            </UBadge>
          </div>

          <!-- Action buttons -->
          <div v-if="rp.status === 'pending' || rp.status === 'in_progress'" class="mt-4 flex gap-2">
            <template v-if="rp.status === 'pending'">
              <UButton
                size="sm"
                class="flex-1 bg-fc-red hover:bg-fc-red/90"
                icon="i-heroicons-play"
                :loading="isValidating && activeRpId === rp.id"
                @click="handleStartMission(rp)"
              >
                Démarrer
              </UButton>
              <UDropdown :items="missionMenuItems(rp)" :popper="{ placement: 'bottom-end' }">
                <UButton size="sm" variant="soft" color="gray" icon="i-heroicons-ellipsis-horizontal" aria-label="Autres actions pour ce PDV" />
              </UDropdown>
            </template>
            <template v-if="rp.status === 'in_progress'">
              <UButton
                size="sm"
                class="flex-1 bg-emerald-600 hover:bg-emerald-700"
                icon="i-heroicons-clipboard-document-check"
                @click="handleStartVisite(rp)"
              >
                Remplir la visite
              </UButton>
              <UDropdown :items="missionMenuItems(rp)" :popper="{ placement: 'bottom-end' }">
                <UButton size="sm" variant="soft" color="gray" icon="i-heroicons-ellipsis-horizontal" aria-label="Autres actions pour ce PDV" />
              </UDropdown>
            </template>
          </div>
        </div>
      </div>

      <!-- Pages suivantes : chargées à l'approche du bas de liste -->
      <div v-if="!routingStore.toutCharge" ref="finListe" class="py-4 text-center">
        <UButton
          variant="soft"
          color="gray"
          size="sm"
          :loading="routingStore.chargementPage"
          @click="routingStore.chargerPageRouting()"
        >
          Afficher la suite ({{ routingStore.totalCount - routingStore.routingPDVList.length }} PDV restants)
        </UButton>
      </div>
    </div>

    <!-- Geofence alert modal -->
    <UModal v-model="showGeofenceAlert">
      <div class="p-6 text-center">
        <div class="w-16 h-16 mx-auto mb-4 bg-red-50 rounded-full flex items-center justify-center">
          <UIcon name="i-heroicons-map-pin" class="w-8 h-8 text-red-500" />
        </div>
        <h3 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-2">Hors zone</h3>
        <p class="text-sm text-gray-500 dark:text-gray-400 mb-6">{{ geofenceAlertMessage }}</p>
        <div class="flex justify-center gap-3">
          <UButton variant="ghost" @click="showGeofenceAlert = false">Fermer</UButton>
          <UButton
            v-if="geofenceRp" class="bg-fc-red hover:bg-fc-red/90" icon="i-heroicons-arrow-path"
            :loading="isValidating" @click="reessayerDemarrage"
          >
            Réessayer
          </UButton>
        </div>
      </div>
    </UModal>

    <!-- Photo de la devanture en grand -->
    <UModal v-model="showPhoto">
      <div class="p-4 space-y-3">
        <div class="flex items-start justify-between gap-3">
          <h3 class="font-bold text-gray-900 dark:text-gray-100">{{ photoRp ? libellePdv(photoRp) : '' }}</h3>
          <UButton aria-label="Fermer" color="gray" variant="ghost" size="xs" icon="i-heroicons-x-mark" @click="showPhoto = false" />
        </div>
        <img
          v-if="photoRp && photoPdv(photoRp.pdv)"
          :src="photoPdv(photoRp.pdv) || ''"
          :alt="`Devanture de ${libellePdv(photoRp)}`"
          class="max-h-[70vh] w-full rounded-lg bg-gray-100 object-contain dark:bg-gray-800"
        >
        <p v-if="photoRp?.pdv?.adressage" class="text-sm text-gray-500 dark:text-gray-400">{{ photoRp.pdv.adressage }}</p>
        <UButton
          v-if="photoRp && lienItineraire(photoRp.pdv)"
          block
          variant="soft"
          color="blue"
          icon="i-heroicons-map"
          @click="ouvrirItineraire(photoRp)"
        >
          Itinéraire
        </UButton>
      </div>
    </UModal>

    <!-- PDV fermé : photos de la devanture obligatoires -->
    <PdvFermetureModal
      v-if="fermetureRp"
      v-model="showFermeture"
      :pdv-id="fermetureRp.pdv_id"
      :pdv-nom="libellePdv(fermetureRp)"
      :routing-pdv-id="fermetureRp.id"
    />

    <!-- Skip reason modal -->
    <UModal v-model="showSkipModal">
      <div class="p-6 space-y-4">
        <h3 class="text-lg font-bold text-gray-900 dark:text-gray-100">Passer ce PDV</h3>
        <UFormGroup label="Raison du passage" hint="Optionnel">
          <UTextarea v-model="skipReason" placeholder="Inaccessible, gérant absent..." :rows="2" />
        </UFormGroup>
        <p class="text-xs text-gray-500 dark:text-gray-400">
          Boutique fermée ? Utilisez plutôt « PDV fermé (photos) » dans le menu du PDV : photos de la devanture obligatoires.
        </p>
        <div class="flex justify-end gap-3">
          <UButton variant="ghost" @click="showSkipModal = false">Annuler</UButton>
          <UButton color="amber" @click="confirmSkip">Confirmer</UButton>
        </div>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { libellePdv } from '~/utils/libellePdv'
import { remarquesVisiteLibre } from '~/utils/visiteLibre'
import { etapeFermee } from '~/utils/fermeturePdv'
import { photoPdv, lienItineraire } from '~/utils/reperePdv'
import type { RoutingPDV } from '~/types'

// La tournée est un geste d'écriture (démarrage de mission, saut de PDV,
// clôture) : réservée aux rôles terrain. L'onglet est déjà masqué pour le
// commercial (utils/roles.ts:mobileNavItems), mais l'URL restait atteignable.
definePageMeta({ middleware: ['auth', 'terrain-write'], layout: 'mobile' })

const user = useSupabaseUser()
const authStore = useAuthStore()
const routingStore = useRoutingStore()
const { startMission, skipMission, completeMission, isValidating, validationError } = useRouting()

const showGeofenceAlert = ref(false)
const geofenceAlertMessage = ref('')
const showSkipModal = ref(false)
const skipReason = ref('')
const skipTarget = ref<RoutingPDV | null>(null)
const activeRpId = ref('')

const todayLabel = computed(() =>
  new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long' })
)

const routingStatusColor = computed(() => {
  const s = routingStore.todayRouting?.status
  if (s === 'completed') return 'green'
  if (s === 'in_progress') return 'blue'
  return 'amber'
})

const routingStatusLabel = computed(() => {
  const s = routingStore.todayRouting?.status
  if (s === 'completed') return 'Terminé'
  if (s === 'in_progress') return 'En cours'
  return 'En attente'
})

function borderClass(rp: RoutingPDV) {
  if (rp.status === 'completed') return 'border-emerald-500'
  if (rp.status === 'in_progress') return 'border-amber-500'
  if (rp.status === 'skipped') return 'border-gray-300'
  return 'border-gray-200 dark:border-gray-600'
}

function stepCircleClass(rp: RoutingPDV) {
  if (rp.status === 'completed') return 'bg-emerald-500 text-white'
  if (rp.status === 'in_progress') return 'bg-amber-500 text-white'
  if (rp.status === 'skipped') return 'bg-gray-300 text-white'
  return 'bg-gray-100 text-gray-600'
}

function pdvStatusColor(s: string): any {
  return { pending: 'gray', in_progress: 'amber', completed: 'green', skipped: 'orange' }[s] || 'gray'
}

function pdvStatusLabel(s: string) {
  return { pending: 'En attente', in_progress: 'En cours', completed: 'Fait', skipped: 'Passé' }[s] || s
}

function hasObjectifs(rp: RoutingPDV) {
  const o = rp.objectifs
  return o && (o.releve_stock || o.encaissement || o.photos || o.merchandising || o.prospection || o.custom)
}

function missionMenuItems(rp: RoutingPDV) {
  // « PDV fermé » : seule voie pour déclarer la boutique fermée, photos de la
  // devanture obligatoires (PdvFermetureModal).
  const fermee = {
    label: 'PDV fermé (photos)',
    icon: 'i-heroicons-lock-closed',
    click: () => ouvrirFermeture(rp),
  }
  if (rp.status === 'pending') {
    return [[{
      label: 'Passer ce PDV',
      icon: 'i-heroicons-forward',
      click: () => handleSkip(rp),
    }, fermee]]
  }

  return [[{
    label: 'Terminer directement',
    icon: 'i-heroicons-check',
    click: () => handleCompleteDirect(rp),
  }, fermee]]
}

// Repères terrain : photo de la devanture (agrandie au toucher), itinéraire GPS.
const photosEnErreur = reactive(new Set<string>())
const photoRp = ref<RoutingPDV | null>(null)
const showPhoto = ref(false)
function photoVisible(rp: RoutingPDV) {
  return !!photoPdv(rp.pdv) && !photosEnErreur.has(rp.id)
}
function ouvrirPhoto(rp: RoutingPDV) {
  photoRp.value = rp
  showPhoto.value = true
}
function ouvrirItineraire(rp: RoutingPDV) {
  const url = lienItineraire(rp.pdv)
  if (url) window.open(url, '_blank')
}

const fermetureRp = ref<RoutingPDV | null>(null)
const showFermeture = ref(false)
function ouvrirFermeture(rp: RoutingPDV) {
  fermetureRp.value = rp
  showFermeture.value = true
}

function formatTime(ts: string) {
  return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

// PDV déjà repéré (première visite faite ou position admin) : pas de
// « démarrer quand même », seulement réessayer une fois sur place.
const geofenceRp = ref<RoutingPDV | null>(null)
async function handleStartMission(rp: RoutingPDV) {
  activeRpId.value = rp.id
  const ok = await startMission(rp)

  if (!ok && validationError.value) {
    geofenceRp.value = rp
    geofenceAlertMessage.value = validationError.value
    showGeofenceAlert.value = true
  }
  else if (ok) {
    showGeofenceAlert.value = false
    geofenceRp.value = null
  }
  activeRpId.value = ''
}
function reessayerDemarrage() {
  if (geofenceRp.value) void handleStartMission(geofenceRp.value)
}

function handleSkip(rp: RoutingPDV) {
  skipTarget.value = rp
  skipReason.value = ''
  showSkipModal.value = true
}

async function confirmSkip() {
  if (skipTarget.value) {
    await skipMission(skipTarget.value, skipReason.value || undefined)
    showSkipModal.value = false
    skipTarget.value = null
  }
}

function handleStartVisite(rp: RoutingPDV) {
  // Navigate to visite creation with pre-selected PDV + routing context
  navigateTo({
    path: '/mobile/visites/new',
    query: {
      pdv_id: rp.pdv_id,
      routing_pdv_id: rp.id,
    },
  })
}

async function handleCompleteDirect(rp: RoutingPDV) {
  await completeMission(rp)
}

async function refreshRouting() {
  if (!authStore.profile) await authStore.fetchProfile()
  if (user.value?.id) {
    await routingStore.fetchTodayRouting(user.value.id)
  }
}

function pdvAGps(rp: RoutingPDV) {
  return rp.pdv?.geolocation_lat != null && rp.pdv?.geolocation_lng != null
}

// Défilement infini : la page suivante se charge quand le bas de liste approche.
// Tant que le bas reste visible après un chargement (pages courtes, grand
// écran), on enchaîne : l'observateur ne se redéclenche que sur un changement.
const finListe = ref<HTMLElement | null>(null)
let observateur: IntersectionObserver | null = null
let finVisible = false
async function chargerTantQueVisible() {
  while (finVisible && !routingStore.toutCharge && !routingStore.chargementPage) {
    const avant = routingStore.routingPDVList.length
    await routingStore.chargerPageRouting()
    await nextTick()
    if (routingStore.routingPDVList.length === avant) break
  }
}
watch(finListe, (el) => {
  observateur?.disconnect()
  finVisible = false
  if (!el || typeof IntersectionObserver === 'undefined') return
  observateur = new IntersectionObserver((entrees) => {
    finVisible = entrees.some(e => e.isIntersecting)
    void chargerTantQueVisible()
  }, { rootMargin: '400px' })
  observateur.observe(el)
})

onMounted(async () => {
  await refreshRouting()
})

onBeforeUnmount(() => observateur?.disconnect())
</script>
