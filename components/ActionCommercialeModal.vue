<template>
  <UModal v-model="isOpen" :ui="{ width: 'max-w-lg' }">
    <div class="p-6">
      <div class="mb-5">
        <h3 class="text-lg font-bold text-gray-900 dark:text-gray-100">{{ perte ? 'Correction Perfect Store' : 'Nouvelle action' }}</h3>
        <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {{ pdvNom || pdvId }}<span v-if="visiteId"> · à partir de la visite consultée</span>
        </p>
      </div>

      <form class="space-y-4" @submit.prevent="handleSave">
        <div v-if="perte" class="rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-700/50">
          <p class="font-semibold text-gray-900 dark:text-gray-100">{{ libellePassage(perte) }}</p>
          <ul class="mt-1 list-disc space-y-0.5 pl-5 text-gray-700 dark:text-gray-200">
            <li v-for="c in corrections" :key="c">{{ c }}</li>
          </ul>
          <p class="mt-2 text-xs text-gray-600 dark:text-gray-300">Une photo sera demandée pour la marquer « Faite ».</p>
        </div>
        <UFormGroup v-else label="Type d'action" required>
          <USelectMenu
            v-model="form.type_code"
            :options="typesProposes"
            value-attribute="code"
            option-attribute="libelle"
            placeholder="Choisir…"
            size="lg"
          />
        </UFormGroup>

        <UFormGroup label="Merchandiser assigné">
          <USelectMenu
            v-model="form.assigne_a"
            :options="merchandiseurs"
            value-attribute="id"
            option-attribute="nom"
            searchable
            searchable-placeholder="Rechercher…"
            placeholder="Personne (optionnel)"
            size="lg"
          />
        </UFormGroup>

        <UFormGroup label="Échéance">
          <UInput v-model="form.echeance" type="date" size="lg" />
        </UFormGroup>

        <UFormGroup label="Commentaire">
          <UTextarea v-model="form.commentaire" :rows="3" placeholder="Consigne pour le merchandiseur…" />
        </UFormGroup>

        <p v-if="errorMessage" class="text-sm text-red-600">{{ errorMessage }}</p>

        <div class="flex justify-end gap-2 pt-2">
          <UButton variant="ghost" color="gray" type="button" @click="isOpen = false">Annuler</UButton>
          <UButton type="submit" class="bg-fc-red" :loading="saving" :disabled="!perte && !form.type_code">Créer l'action</UButton>
        </div>
      </form>
    </div>
  </UModal>
</template>

<script setup lang="ts">
import type { ActionCommerciale } from '~/types'
import { profileTerritories } from '~/composables/useUserScope'
import { TYPE_CORRECTION, correctionsPerte, libellePassage, type PertePerfectStore } from '~/utils/pertesPerfectStore'

const props = defineProps<{
  modelValue: boolean
  pdvId: string
  pdvNom?: string
  pdvZone?: string | null
  visiteId?: string | null
  /** Statut Perfect Store perdu : l'action reprend ses corrections. */
  perte?: PertePerfectStore | null
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void
  (e: 'created', action: ActionCommerciale): void
}>()

const isOpen = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v),
})

const authStore = useAuthStore()
const toast = useToast()
const { typesActifs, chargerTypes, creer, merchandiseursPour } = useActionsCommerciales()
// Une correction se crée depuis un statut perdu, qui en fournit le contenu.
const typesProposes = computed(() => typesActifs.value.filter(t => t.code !== TYPE_CORRECTION))
const corrections = computed(() => correctionsPerte(props.perte?.comparaison ?? null))
const { estDeMonEquipe, charger: chargerEquipe } = useMonEquipe()

const merchandiseurs = ref<{ id: string; nom: string }[]>([])
const saving = ref(false)
const errorMessage = ref('')
const form = reactive({
  type_code: '',
  assigne_a: null as string | null,
  echeance: '',
  commentaire: '',
})

watch(isOpen, async (open) => {
  if (!open) return
  errorMessage.value = ''
  await chargerTypes()
  if (!form.type_code && typesProposes.value.length) form.type_code = typesProposes.value[0].code
  const zones = props.pdvZone ? [props.pdvZone] : profileTerritories(authStore.profile)
  try {
    const liste = await merchandiseursPour(zones)
    await chargerEquipe()
    // Mon équipe assignée d'abord : c'est le choix attendu neuf fois sur dix.
    merchandiseurs.value = [...liste].sort((a, b) => {
      const ea = estDeMonEquipe(a.id) ? 0 : 1
      const eb = estDeMonEquipe(b.id) ? 0 : 1
      return ea - eb || (a.nom || '').localeCompare(b.nom || '', 'fr')
    })
  }
  catch {
    merchandiseurs.value = []
  }
}, { immediate: true })

async function handleSave() {
  if (!props.perte && !form.type_code) return
  saving.value = true
  errorMessage.value = ''
  try {
    const action = await creer({
      pdv_id: props.pdvId,
      visite_id: props.perte?.visite_id || props.visiteId || null,
      type_code: props.perte ? TYPE_CORRECTION : form.type_code,
      assigne_a: form.assigne_a,
      echeance: form.echeance || null,
      commentaire: form.commentaire,
      ...(props.perte ? { corrections: corrections.value, niveau_avant: props.perte.niveau_avant, niveau_apres: props.perte.niveau_apres } : {}),
    })
    toast.add({ title: 'Action créée', color: 'green' })
    emit('created', action)
    form.commentaire = ''
    form.echeance = ''
    isOpen.value = false
  }
  catch (err: any) {
    errorMessage.value = props.perte && err?.code === '23505'
      ? 'Une correction est déjà ouverte sur ce point de vente.'
      : err?.message || 'Création impossible'
  }
  finally {
    saving.value = false
  }
}
</script>
