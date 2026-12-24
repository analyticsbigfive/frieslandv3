<template>
  <div class="mobile-page">
    <!-- Loading -->
    <div v-if="loading" class="flex items-center justify-center py-20">
      <UIcon name="i-heroicons-arrow-path" class="w-8 h-8 animate-spin text-fc-red" />
    </div>

    <!-- Not found -->
    <div v-else-if="!pdv" class="text-center py-20 text-gray-400">
      <UIcon name="i-heroicons-map-pin" class="w-12 h-12 mx-auto mb-3 opacity-50" />
      <p>PDV introuvable</p>
    </div>

    <!-- Content -->
    <div v-else class="p-4 space-y-4">
      <!-- Header card -->
      <div class="mobile-card p-4">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="text-lg font-bold text-gray-900 dark:text-gray-100">{{ pdv.nom_pdv }}</h2>
            <p class="text-xs text-gray-400 mt-0.5">{{ pdv.pdv_id }}</p>
          </div>
          <div v-if="!editing && !authStore.isCommercial" class="flex shrink-0 items-center gap-2">
            <UButton
              :to="{ path: '/mobile/visites/new', query: { pdv_id: pdv.pdv_id } }"
              size="sm"
              icon="i-heroicons-clipboard-document-check"
              class="bg-fc-red"
            >
              Visiter
            </UButton>
            <UButton
              variant="soft"
              color="gray"
              size="sm"
              icon="i-heroicons-pencil"
              aria-label="Modifier le PDV"
              @click="startEditing"
            />
          </div>
        </div>
        <div class="flex gap-2 mt-3">
          <UBadge variant="subtle" color="red" size="xs">{{ pdv.canal }}</UBadge>
          <UBadge variant="subtle" color="gray" size="xs">{{ categoriePdvLabel(pdv.categorie_pdv) }}</UBadge>
          <UBadge v-if="pdv.sous_categorie_pdv" variant="subtle" color="green" size="xs">{{ typePdvLabel(pdv.sous_categorie_pdv) }}</UBadge>
        </div>
      </div>

      <!-- Read mode -->
      <template v-if="!editing">
        <!-- Location info -->
        <div class="mobile-card p-4 space-y-3">
          <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Localisation</h3>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <p class="text-xs text-gray-400">Zone</p>
              <p class="text-sm text-gray-900 dark:text-gray-100">{{ pdv.zone || '—' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-400">Quartier</p>
              <p class="text-sm text-gray-900 dark:text-gray-100">{{ pdv.quartier || '—' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-400">Région</p>
              <p class="text-sm text-gray-900 dark:text-gray-100">{{ pdv.region || '—' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-400">Adressage</p>
              <p class="text-sm text-gray-900 dark:text-gray-100">{{ pdv.adressage || '—' }}</p>
            </div>
            <div v-if="pdv.telephone" class="col-span-2">
              <p class="text-xs text-gray-400">Téléphone</p>
              <a :href="`tel:${pdv.telephone.replace(/\s+/g, '')}`" class="text-sm font-medium text-fc-red underline-offset-2 hover:underline">{{ pdv.telephone }}</a>
            </div>
          </div>
        </div>

        <!-- Statut Perfect Store perdu ou en baisse : corrections à faire -->
        <div v-if="perte" class="mobile-card p-4 space-y-3">
          <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Perfect Store : à corriger</h3>
          <PerteStatutPerfectStore :perte="perte" @creer="showCorrection = true" />
        </div>
        <ActionCommercialeModal
          v-if="perte && peutDeciderAction"
          v-model="showCorrection"
          :pdv-id="pdv.pdv_id"
          :pdv-nom="pdv.nom_pdv"
          :pdv-zone="pdv.zone"
          :perte="perte"
          @created="rechargerActionsEtPerte"
        />

        <!-- Actions commerciales (lot 3.5) -->
        <div class="mobile-card p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Actions commerciales</h3>
            <UButton v-if="peutDeciderAction" size="xs" icon="i-heroicons-plus" class="bg-fc-red" @click="showActionModal = true">Nouvelle action</UButton>
          </div>
          <ActionCommercialeList
            :actions="actionsOuvertes"
            :empty-text="authStore.isCommercial ? 'Aucune action ouverte sur ce PDV.' : 'Aucune action à réaliser sur ce PDV.'"
            @changed="rechargerActionsEtPerte"
          />
          <p v-if="actionsFermees.length" class="text-xs text-gray-400">{{ actionsFermees.length }} action{{ actionsFermees.length > 1 ? 's' : '' }} terminée{{ actionsFermees.length > 1 ? 's' : '' }}</p>
        </div>
        <ActionCommercialeModal
          v-if="peutDeciderAction"
          v-model="showActionModal"
          :pdv-id="pdv.pdv_id"
          :pdv-nom="pdv.nom_pdv"
          :pdv-zone="pdv.zone"
          @created="chargerActions"
        />

        <!-- PDV fermé : signalement avec photos de la devanture (terrain) -->
        <div v-if="peutSignalerFermeture" class="mobile-card p-4 space-y-2">
          <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Boutique fermée ?</h3>
          <p v-if="fermetureEnAttente" class="text-sm font-medium text-red-700 dark:text-red-300">
            Signalée fermée le {{ formatDateFr(fermetureEnAttente.declare_le, { day: '2-digit', month: 'short' }) }} :
            en attente de vérification.
          </p>
          <template v-else>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              Deux photos de la devanture, prises maintenant, sont obligatoires.
            </p>
            <UButton variant="outline" color="red" size="sm" icon="i-heroicons-lock-closed" block @click="showFermeture = true">
              Signaler le PDV fermé
            </UButton>
          </template>
        </div>
        <PdvFermetureModal
          v-if="peutSignalerFermeture"
          v-model="showFermeture"
          :pdv-id="pdv.pdv_id"
          :pdv-nom="pdv.nom_pdv"
          @signale="onFermetureSignalee"
        />

        <!-- GPS -->
        <div class="mobile-card p-4 space-y-3">
          <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Coordonnées GPS</h3>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <p class="text-xs text-gray-400">Latitude</p>
              <p class="text-sm text-gray-900 dark:text-gray-100">{{ pdv.geolocation_lat || '—' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-400">Longitude</p>
              <p class="text-sm text-gray-900 dark:text-gray-100">{{ pdv.geolocation_lng || '—' }}</p>
            </div>
          </div>
          <UButton
            v-if="pdv.geolocation_lat && pdv.geolocation_lng"
            variant="outline"
            size="sm"
            icon="i-heroicons-map-pin"
            block
            @click="openInMaps"
          >
            Ouvrir dans Google Maps
          </UButton>
        </div>
      </template>

      <!-- Edit mode -->
      <template v-else>
        <form @submit.prevent="handleSave" class="space-y-4">
          <div class="mobile-card p-4 space-y-4">
            <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Informations</h3>

            <UFormGroup label="Nom du PDV" required>
              <UInput v-model="form.nom_pdv" placeholder="Nom..." />
            </UFormGroup>

            <UFormGroup label="Canal" help="Déduit de la catégorie choisie">
              <UInput :model-value="derivedCanal" disabled />
            </UFormGroup>

            <UFormGroup label="Catégorie">
              <USelectMenu
                v-model="form.categorie_pdv"
                :options="categorieOptions"
                value-attribute="value"
                option-attribute="label"
                searchable
                placeholder="Catégorie..."
                @update:model-value="onCategorieChange"
              />
            </UFormGroup>

            <UFormGroup label="Sous-catégorie">
              <USelectMenu
                v-model="form.sous_categorie_pdv"
                :options="sousCategorieOptions"
                value-attribute="value"
                option-attribute="label"
                :disabled="!form.categorie_pdv"
                searchable
                placeholder="Type de PDV..."
              />
            </UFormGroup>
          </div>

          <div class="mobile-card p-4 space-y-4">
            <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Localisation</h3>

            <UFormGroup label="Zone">
              <UInput v-model="form.zone" placeholder="Zone..." />
            </UFormGroup>

            <UFormGroup label="Quartier">
              <UInput v-model="form.quartier" placeholder="Quartier..." />
            </UFormGroup>

            <UFormGroup label="Région">
              <UInput v-model="form.region" placeholder="Région..." />
            </UFormGroup>

            <UFormGroup label="Adressage">
              <UInput v-model="form.adressage" placeholder="Adresse..." />
            </UFormGroup>
          </div>

          <div v-if="peutModifierPosition" class="mobile-card p-4 space-y-4">
            <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Coordonnées GPS</h3>

            <UFormGroup label="Latitude">
              <UInput v-model="form.geolocation_lat" type="number" step="any" />
            </UFormGroup>

            <UFormGroup label="Longitude">
              <UInput v-model="form.geolocation_lng" type="number" step="any" />
            </UFormGroup>
          </div>
          <div v-else class="mobile-card p-4">
            <h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Coordonnées GPS</h3>
            <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
              La position du point de vente se met à jour pendant une visite, quand vous confirmez être devant.
            </p>
          </div>

          <div class="flex gap-3">
            <UButton
              variant="outline"
              block
              @click="cancelEditing"
            >
              Annuler
            </UButton>
            <UButton
              type="submit"
              block
              class="bg-fc-red"
              :loading="saving"
            >
              Enregistrer
            </UButton>
          </div>
        </form>
      </template>
    </div>

    <!-- Save Overlay -->
    <SaveOverlay
      :visible="showSaveOverlay"
      :status="saveOverlayStatus"
      :progress="saveOverlayProgress"
      saving-title="Mise à jour du PDV"
      saving-message="Enregistrement des modifications..."
      success-title="PDV mis à jour"
      success-message="Les modifications ont été enregistrées."
      @update:visible="showSaveOverlay = $event"
      @closed="onSaveOverlayClosed"
      @retry="handleSave"
    />
  </div>
</template>

<script setup lang="ts">
import type { ActionCommerciale } from '~/types'
import { estOuverte } from '~/utils/actionsCommerciales'
import type { PDV } from '~/types'
import { canWriteTerrain } from '~/utils/roles'
import type { PertePerfectStore } from '~/utils/pertesPerfectStore'
import { formatDateFr } from '~/utils/dates'

definePageMeta({ middleware: ['auth'], layout: 'mobile' })

const route = useRoute()
const pdvStore = usePDVStore()
const authStore = useAuthStore()
const { matchesPDVScope } = useUserScope()
const toast = useToast()

// Cascade Catégorie (level3) → Sous-catégorie (level4), depuis le référentiel type_pdv.
const { posTypes, fetchReferentiels } = useReferentiels()
const { typePdvLabel, categoriePdvLabel, fetchTypePdvLabels } = useTypePdvLabels()
// Options {label: nom_fr, value: nom EN} : affichage français, valeur stockée
// inchangée (nom EN du référentiel, utilisé par le matching Perfect Store).
const categorieOptions = computed(() => {
  const byNom = new Map(posTypes.value.filter(p => p.level3_group).map(p => [p.level3_group, p.level3_fr]))
  return [...byNom.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
})
// Canal dérivé de la catégorie (categorie_pdv.canal), aligné sur le calcul
// Perfect Store — plus de saisie manuelle.
const derivedCanal = computed(() => {
  const pos = posTypes.value.find(p => p.level3_group === form.value.categorie_pdv)
  return canalLabelFromCode((pos as any)?.canal)
})
const sousCategorieOptions = computed(() => posTypes.value
  .filter(p => !form.value.categorie_pdv || p.level3_group === form.value.categorie_pdv)
  .map(p => ({ value: p.level4_type, label: p.level4_fr })))
function onCategorieChange() {
  if (!sousCategorieOptions.value.some(o => o.value === form.value.sous_categorie_pdv)) {
    form.value.sous_categorie_pdv = ''
  }
}

// Actions commerciales sur ce PDV (lot 3.5) : le commercial décide, le
// merchandiseur voit ce qu'il a à faire et marque « faite ».
const { listerPourPdv } = useActionsCommerciales()
const actionsCommerciales = ref<ActionCommerciale[]>([])
const showActionModal = ref(false)
const peutDeciderAction = computed(() => authStore.isCommercial || authStore.isSuperviseur)
const actionsOuvertes = computed(() => actionsCommerciales.value.filter(estOuverte))
const actionsFermees = computed(() => actionsCommerciales.value.filter(a => !estOuverte(a)))
async function chargerActions() {
  if (!pdv.value?.pdv_id) return
  try {
    actionsCommerciales.value = await listerPourPdv(pdv.value.pdv_id)
  }
  catch {
    actionsCommerciales.value = []
  }
}

// Perte de statut Perfect Store sur les 90 derniers jours. Hors ligne ou en
// cas d'échec, le bloc ne s'affiche pas : la fiche reste utilisable.
const { fetchMesPertes } = usePerfectStore()
const perte = ref<PertePerfectStore | null>(null)
const showCorrection = ref(false)
async function chargerPerte() {
  if (!pdv.value?.pdv_id) return
  try {
    perte.value = (await fetchMesPertes({ pdvId: pdv.value.pdv_id, limit: 1 })).items[0] ?? null
  }
  catch (err) {
    console.warn('Perte de statut indisponible', err)
    perte.value = null
  }
}
function rechargerActionsEtPerte() {
  void chargerActions()
  void chargerPerte()
}

// « PDV fermé » (migration 20261106120000) : rôles terrain seulement, deux
// photos de la devanture obligatoires. L'admin ou le superviseur décide.
const peutSignalerFermeture = computed(() => canWriteTerrain(authStore.profile?.role))
const showFermeture = ref(false)
const fermetureEnAttente = ref<{ id: string, declare_le: string } | null>(null)
const { enAttentePourPdv } = useFermeturePdv()
async function chargerFermeture() {
  if (!pdv.value?.pdv_id || !peutSignalerFermeture.value) return
  fermetureEnAttente.value = await enAttentePourPdv(pdv.value.pdv_id)
}
function onFermetureSignalee(resultat: 'envoye' | 'en_file') {
  // En file (hors ligne) : pas encore en base, l'écran le dit quand même.
  if (resultat === 'en_file') fermetureEnAttente.value = { id: '', declare_le: new Date().toISOString() }
  else void chargerFermeture()
}

// 1.0.17 : la position ne se tape plus à la main sur le terrain (l'ancienne
// était perdue). Superviseur et admin : pdv_gps_admin garde l'historique.
const peutModifierPosition = computed(() => authStore.isSuperviseur)

const loading = ref(true)
const editing = ref(false)
const saving = ref(false)
const pdv = ref<PDV | null>(null)

// Save overlay state
const showSaveOverlay = ref(false)
const saveOverlayStatus = ref<'saving' | 'success' | 'error'>('saving')
const saveOverlayProgress = ref(0)

const form = ref({
  nom_pdv: '',
  canal: 'General trade',
  categorie_pdv: 'Point de vente détail',
  sous_categorie_pdv: 'Boutique C',
  zone: '',
  quartier: '',
  region: '',
  adressage: '',
  geolocation_lat: null as number | null,
  geolocation_lng: null as number | null,
})

onMounted(async () => {
  try {
    fetchReferentiels()
    fetchTypePdvLabels()
    if (!authStore.profile) {
      await authStore.fetchProfile()
    }

    const data = await pdvStore.fetchPDVById(route.params.id as string)
    pdv.value = matchesPDVScope(data as PDV) ? data as PDV : null
    if (pdv.value) {
      rechargerActionsEtPerte()
      void chargerFermeture()
    }
  }
  catch {
    pdv.value = null
  }
  finally {
    loading.value = false
  }
})

function startEditing() {
  if (!pdv.value) return
  form.value = {
    nom_pdv: pdv.value.nom_pdv,
    canal: pdv.value.canal,
    categorie_pdv: pdv.value.categorie_pdv,
    sous_categorie_pdv: pdv.value.sous_categorie_pdv,
    zone: pdv.value.zone,
    quartier: pdv.value.quartier,
    region: pdv.value.region,
    adressage: pdv.value.adressage || '',
    geolocation_lat: pdv.value.geolocation_lat,
    geolocation_lng: pdv.value.geolocation_lng,
  }
  editing.value = true
}

function cancelEditing() {
  editing.value = false
}

async function handleSave() {
  if (!pdv.value) return
  saving.value = true
  showSaveOverlay.value = true
  saveOverlayStatus.value = 'saving'
  saveOverlayProgress.value = 0

  // Animate progress
  const start = Date.now()
  const animDuration = 800
  function tick() {
    const t = Math.min((Date.now() - start) / animDuration, 1)
    saveOverlayProgress.value = t * 80
    if (t < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  try {
    const { geolocation_lat, geolocation_lng, ...champs } = form.value
    await pdvStore.updatePDV(pdv.value.pdv_id, {
      ...champs,
      ...(peutModifierPosition.value ? { geolocation_lat, geolocation_lng } : {}),
      canal: derivedCanal.value,
    } as any)
    const updated = await pdvStore.fetchPDVById(pdv.value.pdv_id)
    pdv.value = updated as PDV
    editing.value = false
    saveOverlayProgress.value = 100
    saveOverlayStatus.value = 'success'
  }
  catch (err: any) {
    saveOverlayStatus.value = 'error'
    toast.add({ title: 'Erreur', description: err.message, color: 'red' })
  }
  finally {
    saving.value = false
  }
}

function onSaveOverlayClosed() {
  // Overlay fermé après succès
}

function openInMaps() {
  if (!pdv.value?.geolocation_lat || !pdv.value?.geolocation_lng) return
  window.open(
    `https://www.google.com/maps?q=${pdv.value.geolocation_lat},${pdv.value.geolocation_lng}`,
    '_blank',
  )
}
</script>
