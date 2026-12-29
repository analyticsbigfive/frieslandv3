<template>
  <!-- Résultat Perfect Store d'une visite, dans l'application mobile : niveau
       atteint, note de chaque famille face à sa note minimale, visibilité et
       ce qui manque pour le niveau suivant. Rien si la visite n'est pas
       évaluée ou si la base ne répond pas (hors ligne). -->
  <section v-if="carte" class="space-y-3 rounded-xl bg-white p-4 shadow-sm dark:bg-gray-800" aria-labelledby="titre-carte-ps">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h3 id="titre-carte-ps" class="text-sm font-semibold text-gray-900 dark:text-gray-100">Perfect Store</h3>
        <p class="mt-1 flex items-center gap-2 text-base font-bold text-gray-900 dark:text-gray-100">
          <span v-if="carte.couleur" class="h-2.5 w-2.5 shrink-0 rounded-full" :style="{ backgroundColor: carte.couleur }" aria-hidden="true" />
          {{ carte.niveau }}
        </p>
      </div>
      <UBadge :color="carte.atteint ? 'green' : 'red'" variant="subtle" size="xs">
        {{ carte.atteint ? 'Niveau atteint' : carte.nonEvaluable ? 'Non évaluable' : 'Aucun niveau' }}
      </UBadge>
    </div>

    <p v-if="carte.nonEvaluable" class="text-sm text-gray-600 dark:text-gray-300">
      Aucune quantité minimale n'est définie pour ce type de point de vente : la disponibilité ne peut pas être notée.
    </p>

    <!-- Disponibilité : une ligne par famille notée. -->
    <div v-if="carte.familles.length">
      <p class="flex items-center justify-between text-xs font-semibold text-gray-600 dark:text-gray-300">
        <span>Disponibilité</span>
        <span v-if="carte.disponibiliteOk != null" :class="carte.disponibiliteOk ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-300'">
          {{ carte.disponibiliteOk ? 'Atteinte' : 'Insuffisante' }}
        </span>
      </p>
      <ul class="mt-1 divide-y divide-gray-100 dark:divide-gray-700">
        <li v-for="f in carte.familles" :key="f.code" class="py-1.5 text-sm">
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium text-gray-900 dark:text-gray-100">{{ f.code }}</span>
            <span class="flex items-center gap-1 tabular-nums" :class="f.sousSeuil ? 'font-semibold text-red-700 dark:text-red-300' : 'text-gray-900 dark:text-gray-100'">
              <UIcon v-if="f.sousSeuil" name="i-heroicons-exclamation-circle" class="h-4 w-4 shrink-0" aria-hidden="true" />
              {{ pct(f.note) }}
              <span class="text-xs font-normal text-gray-600 dark:text-gray-300">{{ f.seuil == null ? '(information)' : `/ min. ${pct(f.seuil)}` }}</span>
            </span>
          </div>
          <p v-if="f.produitsManquants.length" class="mt-0.5 text-xs text-gray-600 dark:text-gray-300">
            Sous la quantité minimale : {{ f.produitsManquants.join(', ') }}
          </p>
        </li>
      </ul>
    </div>

    <!-- Visibilité et promotion, sur le niveau visé. -->
    <div v-if="carte.visibilite != null || carte.visibiliteManquants.length" class="text-sm">
      <p class="flex items-center justify-between text-xs font-semibold text-gray-600 dark:text-gray-300">
        <span>Visibilité{{ carte.niveauVise ? ` pour ${carte.niveauVise}` : '' }}</span>
        <span v-if="carte.visibilite != null" class="tabular-nums text-gray-900 dark:text-gray-100">{{ pct(carte.visibilite) }}</span>
      </p>
      <p v-if="carte.visibiliteManquants.length" class="mt-1 text-gray-900 dark:text-gray-100">
        Manque : {{ carte.visibiliteManquants.join(', ') }}
      </p>
    </div>
    <div v-if="carte.promotion != null || carte.promotionManquants.length" class="text-sm">
      <p class="flex items-center justify-between text-xs font-semibold text-gray-600 dark:text-gray-300">
        <span>Promotion en cours</span>
        <span v-if="carte.promotion != null" class="tabular-nums text-gray-900 dark:text-gray-100">{{ pct(carte.promotion) }}</span>
      </p>
      <p v-if="carte.promotionManquants.length" class="mt-1 text-gray-900 dark:text-gray-100">
        Manque : {{ carte.promotionManquants.join(', ') }}
      </p>
    </div>

    <!-- À faire : les mêmes phrases que pour une correction Perfect Store. -->
    <div v-if="carte.niveauVise && carte.corrections.length" class="border-t border-gray-100 pt-3 dark:border-gray-700">
      <p class="text-xs font-semibold text-gray-600 dark:text-gray-300">À faire pour devenir {{ carte.niveauVise }}</p>
      <ul class="mt-1 space-y-1 text-sm">
        <li v-for="c in carte.corrections" :key="c" class="flex items-start gap-1.5 text-gray-900 dark:text-gray-100">
          <UIcon name="i-heroicons-wrench-screwdriver" class="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          <span>{{ c }}</span>
        </li>
      </ul>
    </div>
    <p v-else-if="!carte.niveauVise" class="border-t border-gray-100 pt-3 text-sm text-gray-600 dark:border-gray-700 dark:text-gray-300">
      Niveau le plus haut atteint : rien à corriger.
    </p>
  </section>
</template>

<script setup lang="ts">
import type { CarteVisitePerfectStore } from '~/utils/reportingPerfectStore'

/** `visiteId` : identifiant technique de la visite (colonne `id`, pas `visite_id`). */
const props = defineProps<{ visiteId: string }>()

const { fetchCarteVisite } = usePerfectStore()
const carte = ref<CarteVisitePerfectStore | null>(null)

const pct = (v: number) => `${Math.round(Number(v)).toLocaleString('fr-FR')} %`

async function charger() {
  try {
    carte.value = props.visiteId ? await fetchCarteVisite(props.visiteId) : null
  }
  catch (err) {
    // Hors ligne ou droits insuffisants : la carte ne s'affiche pas, le reste de la visite oui.
    console.warn('Résultat Perfect Store de la visite indisponible', err)
    carte.value = null
  }
}

watch(() => props.visiteId, charger, { immediate: true })
</script>
