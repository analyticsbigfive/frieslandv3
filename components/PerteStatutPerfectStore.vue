<template>
  <!-- Statut Perfect Store perdu ou en baisse sur un PDV : le passage, ce qui a
       changé, ce qu'il faut corriger, et l'action. Admin et app mobile. -->
  <div class="space-y-3 text-sm">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <UBadge :color="perte.type_perte === 'perdu' ? 'red' : 'orange'" variant="subtle" size="xs">{{ libelleTypePerte(perte.type_perte) }}</UBadge>
      <strong class="font-semibold text-slate-900 dark:text-white">{{ libellePassage(perte) }}</strong>
      <span class="text-xs text-slate-600 dark:text-slate-300">depuis la visite du {{ formatDateFr(perte.date_perte) }}</span>
    </div>

    <div v-if="changements.length">
      <p class="text-xs font-semibold text-slate-600 dark:text-slate-300">Ce qui a changé depuis le {{ formatDateFr(perte.date_reference) }}</p>
      <ul class="mt-1 list-disc space-y-0.5 pl-5 text-slate-700 dark:text-slate-200">
        <li v-for="c in changements" :key="c">{{ c }}</li>
      </ul>
    </div>

    <div>
      <p class="text-xs font-semibold text-slate-600 dark:text-slate-300">À corriger pour redevenir {{ niveauPerte(perte.niveau_avant) }}</p>
      <ul v-if="corrections.length" class="mt-1 space-y-1">
        <li v-for="c in corrections" :key="c" class="flex items-start gap-1.5 text-slate-900 dark:text-white">
          <UIcon name="i-heroicons-wrench-screwdriver" class="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          <span>{{ c }}</span>
        </li>
      </ul>
      <p v-else class="mt-1 text-slate-600 dark:text-slate-300">
        Aucun critère manquant : les standards ont pu changer depuis le calcul des scores. Relancez le recalcul.
      </p>
    </div>

    <p v-if="perte.action_ouverte" class="text-xs font-medium text-slate-700 dark:text-slate-200">
      Correction déjà créée : {{ statutActionLabel(perte.action_ouverte.statut).toLowerCase() }}<template v-if="perte.action_ouverte.echeance">, pour le {{ formatDateFr(perte.action_ouverte.echeance) }}</template>.
    </p>
    <UButton v-else-if="peutCreer && corrections.length" size="xs" icon="i-heroicons-plus" class="bg-fc-red" @click="emit('creer', perte)">
      Créer l'action corrective
    </UButton>
  </div>
</template>

<script setup lang="ts">
import { changementsPerte, correctionsPerte, libellePassage, libelleTypePerte, niveauPerte, type PertePerfectStore } from '~/utils/pertesPerfectStore'
import { statutActionLabel } from '~/utils/actionsCommerciales'
import { formatDateFr } from '~/utils/dates'

const props = defineProps<{ perte: PertePerfectStore }>()
const emit = defineEmits<{ (e: 'creer', perte: PertePerfectStore): void }>()

const authStore = useAuthStore()
// Miroir de action_commerciale_insert : le merchandiser lit, il ne crée pas.
const peutCreer = computed(() => canConsulterEquipe(authStore.profile?.role))
const changements = computed(() => changementsPerte(props.perte.comparaison))
const corrections = computed(() => correctionsPerte(props.perte.comparaison))
</script>
