<template>
  <section class="admin-surface overflow-hidden" aria-labelledby="recap-heading">
    <div class="border-b border-slate-200 px-4 py-3 dark:border-slate-700">
      <div class="flex items-center justify-between gap-2">
        <h2 id="recap-heading" class="text-base font-semibold text-slate-900 dark:text-white">Récapitulatif</h2>
        <UButton
          class="xl:hidden"
          color="gray"
          variant="ghost"
          size="sm"
          :icon="deplie ? 'i-heroicons-chevron-up' : 'i-heroicons-chevron-down'"
          :aria-expanded="deplie"
          aria-controls="recap-contenu"
          @click="deplie = !deplie"
        >
          {{ deplie ? 'Masquer' : 'Afficher' }}
        </UButton>
      </div>
    </div>

    <div id="recap-contenu" class="px-4 py-4" :class="deplie ? '' : 'hidden xl:block'">
      <USelectMenu
        v-model="segment"
        :options="options"
        value-attribute="value"
        option-attribute="label"
        aria-label="Type de point de vente du récapitulatif"
      />

      <template v-if="recap">
        <p class="mt-4 text-sm text-slate-700 dark:text-slate-200">
          Disponibilité, à tous les niveaux :
          <span class="font-semibold tabular-nums text-slate-900 dark:text-white">{{ recap.disponibilite }}</span>
        </p>
        <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">La visibilité donne le niveau :</p>
        <ol class="mt-3 space-y-3">
          <li v-for="l in recap.lignes" :key="l.cle" class="border-l-4 pl-3" :style="{ borderColor: l.couleur }">
            <p class="text-sm font-semibold text-slate-900 dark:text-white">{{ l.libelle }}</p>
            <p class="mt-0.5 text-sm text-slate-700 dark:text-slate-200">
              <template v-if="l.ajoutes.length">{{ l.cle === 'BASIC' ? '' : '+ ' }}{{ l.ajoutes.join(', ') }}</template>
              <template v-else>{{ l.cle === 'BASIC' ? 'Aucun élément exigé' : 'Aucun élément en plus' }}</template>
            </p>
            <p v-if="l.retires.length" class="mt-0.5 text-xs text-slate-600 dark:text-slate-300">Plus demandé : {{ l.retires.join(', ') }}</p>
            <p v-if="l.promotion.length" class="mt-0.5 text-xs text-slate-600 dark:text-slate-300">Si promotion : {{ l.promotion.join(', ') }}</p>
          </li>
        </ol>

        <p v-for="g in recap.sansQuantite" :key="g" class="mt-4 rounded-md bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
          {{ g }} : aucune quantité minimum, donc aucun niveau possible.
        </p>

        <div class="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
          <h3 class="text-sm font-semibold text-slate-900 dark:text-white">Points de vente par niveau</h3>
          <p v-if="erreurComptes" class="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Nombre de points de vente non chargé.
            <UButton variant="link" size="xs" :padded="false" @click="chargerComptes">Réessayer</UButton>
          </p>
          <p v-else-if="recap.total === null" class="mt-1 text-xs text-slate-600 dark:text-slate-300" role="status">Comptage en cours…</p>
          <template v-else>
            <dl class="mt-2 space-y-1 text-sm">
              <div v-for="l in [...recap.lignes].reverse()" :key="l.cle" class="flex items-center justify-between gap-2">
                <dt class="flex items-center gap-2">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: l.couleur }" aria-hidden="true" />{{ l.libelle }}
                </dt>
                <dd class="font-semibold tabular-nums">{{ nombre(l.nbPdv) }}</dd>
              </div>
              <div class="flex items-center justify-between gap-2">
                <dt class="flex items-center gap-2">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-sm bg-slate-300 dark:bg-slate-600" aria-hidden="true" />Non conforme
                </dt>
                <dd class="font-semibold tabular-nums">{{ nombre(recap.nonConformes) }}</dd>
              </div>
            </dl>
            <p class="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
              {{ nombre(recap.total) }} points de vente évalués, selon leur dernière visite.
            </p>
          </template>
        </div>
      </template>
      <p v-else class="mt-4 text-sm text-slate-600 dark:text-slate-300">Aucune grille de visibilité pour ce type.</p>
    </div>
  </section>
</template>

<script setup lang="ts">
// Colonne de droite des pages Critères et Standards (24/12/2026).
// Calculs : utils/recapPerfectStore.ts.
import type { CriteresPerfectStore } from '~/utils/criteresPerfectStore'
import type { QuantitesStandards } from '~/utils/disponibiliteStandards'
import { construireRecap, type CompteNiveau } from '~/utils/recapPerfectStore'

const props = defineProps<{ criteres: CriteresPerfectStore }>()
const segment = defineModel<string>('segment', { required: true })

const { chargerQuantites, compterNiveaux } = useCriteresPerfectStore()
const deplie = ref(false)
const quantites = ref<QuantitesStandards | null>(null)
const comptes = ref<CompteNiveau[] | null>(null)
const erreurComptes = ref(false)

const options = computed(() => props.criteres.segments.map(s => ({ value: s.segment, label: s.libelle })))
const recap = computed(() => construireRecap(props.criteres, segment.value, quantites.value, comptes.value))
const nombre = (v: number | null) => (v ?? 0).toLocaleString('fr-FR')

async function chargerComptes() {
  erreurComptes.value = false
  try {
    comptes.value = await compterNiveaux()
  }
  catch (err) {
    // Les règles restent affichées sans le nombre de points de vente.
    console.error('Récapitulatif Perfect Store : comptage impossible', err)
    erreurComptes.value = true
  }
}

onMounted(() => {
  void chargerComptes()
  chargerQuantites().then((q) => { quantites.value = q })
    .catch(err => console.error('Récapitulatif Perfect Store : quantités non chargées', err))
})

defineExpose({ chargerComptes })
</script>
