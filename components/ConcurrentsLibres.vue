<template>
  <div class="space-y-3 rounded-xl bg-white p-4 shadow-sm dark:bg-gray-800">
    <div>
      <h4 class="text-sm font-bold text-gray-700 dark:text-gray-300">Autre(s) concurrent(s)</h4>
      <p class="mt-0.5 text-xs text-gray-400">
        Un concurrent qui n'est pas dans les listes ci-dessus. Le nom, la catégorie
        et la photo sont obligatoires : ils permettent de le retrouver agrégé dans le
        tableau de bord et de vérifier le signalement.
      </p>
    </div>

    <div
      v-for="(c, idx) in model"
      :key="idx"
      class="space-y-3 rounded-lg border border-gray-100 p-3 dark:border-gray-700"
    >
      <div class="flex items-start gap-2">
        <div class="flex-1 space-y-1">
          <label class="text-sm font-medium text-gray-600">Nom du concurrent *</label>
          <UInput
            :model-value="c.nom"
            placeholder="Ex. Cowmilk"
            size="lg"
            @update:model-value="majChamp(idx, 'nom', $event)"
          />
        </div>
        <UButton
          class="mt-6"
          color="red"
          variant="ghost"
          icon="i-heroicons-trash"
          :aria-label="`Retirer le concurrent ${idx + 1}`"
          @click="retirer(idx)"
        />
      </div>

      <div class="space-y-1">
        <p class="text-sm font-medium text-gray-600">Catégorie *</p>
        <div class="grid grid-cols-4 gap-2" role="radiogroup" :aria-label="`Catégorie du concurrent ${idx + 1}`">
          <button
            v-for="cat in categories"
            :key="cat.key"
            type="button"
            role="radio"
            :aria-checked="c.categorie === cat.key"
            class="rounded-lg border px-2 py-2 text-sm font-semibold transition active:scale-[0.98]"
            :class="c.categorie === cat.key
              ? 'border-fc-blue bg-fc-blue text-white'
              : 'border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700'"
            @click="majChamp(idx, 'categorie', cat.key)"
          >
            {{ cat.label }}
          </button>
        </div>
      </div>

      <ConcurrentActivite
        :en-activite="c.en_activite"
        :action="c.action_concurrence"
        @update:en-activite="majChamp(idx, 'en_activite', $event)"
        @update:action="majChamp(idx, 'action_concurrence', $event)"
      />

      <div class="space-y-1">
        <p class="text-sm font-medium text-gray-600">Photo *</p>
        <div class="flex items-center gap-3">
          <img
            v-if="c.photo_url"
            :src="apercus[c.photo_url] || c.photo_url"
            :alt="`Photo du concurrent ${c.nom || idx + 1}`"
            class="h-16 w-16 rounded-lg object-cover"
          />
          <input
            :id="`photo-concurrent-${idx}`"
            type="file"
            accept="image/*"
            capture="environment"
            class="hidden"
            @change="choisirPhoto(idx, $event)"
          />
          <UButton
            variant="outline"
            size="sm"
            icon="i-heroicons-camera"
            :loading="indexEnUpload === idx"
            @click="ouvrirSelecteur(idx)"
          >
            {{ c.photo_url ? 'Remplacer' : 'Prendre la photo' }}
          </UButton>
        </div>
        <p v-if="enFile.has(c.photo_url || '')" class="text-xs text-amber-600">
          Photo gardée sur l'appareil : elle sera envoyée dès que le réseau le permettra.
        </p>
      </div>
    </div>

    <UButton variant="soft" size="sm" icon="i-heroicons-plus" @click="ajouter">
      Signaler un concurrent
    </UButton>
  </div>
</template>

<script setup lang="ts">
import type { ConcurrentSignale } from '~/types'

const props = defineProps<{ modelValue?: ConcurrentSignale[] }>()
const emit = defineEmits<{ 'update:modelValue': [ConcurrentSignale[]] }>()

const supabase = useSupabaseClient()
const { compressImage } = useImageUpload()
const { isOnline, addToQueue } = useOfflineSync()
const toast = useToast()
const indexEnUpload = ref<number | null>(null)

// Catégorie = famille du relevé de concurrence (EVAP, IMP, SCM, UHT).
const categories = FAMILLES_CONCURRENCE.map(f => ({ key: f.key, label: f.key.toUpperCase() }))

// Photos prises sans réseau : aperçu local (l'adresse publique ne répond pas
// encore) et mention « en file », par adresse de photo.
const apercus = reactive<Record<string, string>>({})
const enFile = reactive(new Set<string>())

const model = computed(() => props.modelValue || [])

function ecrire(liste: ConcurrentSignale[]) {
  emit('update:modelValue', liste)
}

function ajouter() {
  ecrire([...model.value, { nom: '', categorie: '', en_activite: false, action_concurrence: '' }])
}

function retirer(idx: number) {
  ecrire(model.value.filter((_, i) => i !== idx))
}

function majChamp(idx: number, cle: keyof ConcurrentSignale, valeur: unknown) {
  ecrire(model.value.map((c, i) => (i === idx ? { ...c, [cle]: valeur } : c)))
}

function ouvrirSelecteur(idx: number) {
  document.getElementById(`photo-concurrent-${idx}`)?.click()
}

// La photo est obligatoire, donc elle ne doit jamais bloquer une visite hors
// ligne. Comme pour la devanture d'un PDV (1.0.17), son adresse se calcule
// sans réseau : le concurrent la porte tout de suite, et le fichier part dans
// la file si l'envoi direct est impossible.
async function choisirPhoto(idx: number, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  indexEnUpload.value = idx
  try {
    const chemin = `concurrence/${Date.now()}-${crypto.randomUUID()}.jpg`
    const url = supabase.storage.from('visite-images').getPublicUrl(chemin).data.publicUrl
    const fichier = await compressImage(file)

    let photoEnFile = !isOnline.value
    if (!photoEnFile) {
      const { error } = await supabase.storage
        .from('visite-images')
        .upload(chemin, fichier, { contentType: 'image/jpeg', upsert: false })
      if (error) photoEnFile = true
    }
    if (photoEnFile) {
      addToQueue({ type: 'image', data: { concurrentPhoto: true, path: chemin, file: fichier } })
      apercus[url] = URL.createObjectURL(fichier)
      enFile.add(url)
      toast.add({ title: 'Photo gardée sur l\'appareil', description: 'Elle sera envoyée dès que le réseau le permettra.', color: 'amber' })
    }
    majChamp(idx, 'photo_url', url)
  }
  catch {
    toast.add({ title: 'Photo non enregistrée', description: 'Reprenez la photo.', color: 'red' })
  }
  finally {
    indexEnUpload.value = null
  }
}

onBeforeUnmount(() => {
  Object.values(apercus).forEach(u => URL.revokeObjectURL(u))
})
</script>
