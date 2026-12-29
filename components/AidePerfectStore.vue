<template>
  <div>
    <UButton icon="i-heroicons-question-mark-circle" color="gray" variant="solid" aria-haspopup="dialog" :disabled="!criteres" @click="ouvrir">
      Comment c'est calculé
    </UButton>

    <USlideover v-model="ouvert" :ui="{ width: 'w-screen max-w-lg' }">
      <div v-if="criteres" class="flex h-full flex-col">
        <div class="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 class="text-lg font-semibold text-slate-900 dark:text-white">Comment le Perfect Store est calculé</h2>
          <UButton color="gray" variant="ghost" icon="i-heroicons-x-mark" aria-label="Fermer l'aide" @click="ouvert = false" />
        </div>

        <div class="flex-1 space-y-7 overflow-y-auto px-5 py-5 text-sm leading-6 text-slate-700 dark:text-slate-200">
          <section>
            <h3 class="aide-titre">1. Les contrôles à chaque visite</h3>
            <dl class="mt-2 space-y-3">
              <div v-for="p in piliers" :key="p.titre">
                <dt class="font-semibold text-slate-900 dark:text-white">{{ p.titre }}</dt>
                <dd>{{ p.texte }} <span class="text-slate-600 dark:text-slate-300">{{ p.note }}</span></dd>
              </div>
            </dl>
          </section>

          <section>
            <h3 class="aide-titre">2. Un exemple de disponibilité</h3>
            <p v-if="erreurExemple" class="mt-2">
              L'exemple n'a pas pu être chargé.
              <UButton variant="link" :padded="false" @click="chargerExemple">Réessayer</UButton>
            </p>
            <p v-else-if="!quantites" class="mt-2" role="status">Chargement de l'exemple…</p>
            <template v-else-if="exemple">
              <p class="mt-2">En {{ exemple.nom }}, si ces références atteignent leur quantité minimum :</p>
              <table class="mt-2 w-full text-left">
                <thead>
                  <tr class="border-b border-slate-200 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    <th scope="col" class="py-1.5 pr-3 font-semibold">Références</th>
                    <th scope="col" class="py-1.5 pr-3 text-right font-semibold">Notes</th>
                    <th scope="col" class="py-1.5 text-right font-semibold">Disponibilité</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="s in exemple.situations" :key="s.texte" class="border-b border-slate-100 dark:border-slate-800">
                    <th scope="row" class="py-1.5 pr-3 font-normal">{{ s.texte }}</th>
                    <td class="py-1.5 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">{{ texteNotes(s.categories) }}</td>
                    <td class="py-1.5 text-right">{{ s.ok ? 'Atteinte' : 'Insuffisante' }}</td>
                  </tr>
                </tbody>
              </table>
              <p class="mt-2 text-slate-600 dark:text-slate-300">
                Note minimale : {{ texteSeuilsDisponibilite(criteres) }}. Avec la disponibilité atteinte, c'est la visibilité qui donne le niveau.
              </p>
            </template>
            <p v-else class="mt-2">Aucune quantité minimum n'est définie : aucun exemple possible.</p>
          </section>

          <section>
            <h3 class="aide-titre">3. Le choix du niveau</h3>
            <ol class="mt-2 list-decimal space-y-1 pl-5">
              <li v-for="e in etapes" :key="e">{{ e }}</li>
            </ol>
            <p class="mt-3 font-semibold text-slate-900 dark:text-white">Pourquoi un point de vente reste non conforme</p>
            <ul class="mt-1 list-disc space-y-1 pl-5">
              <li v-for="r in RAISONS_NON_CONFORME" :key="r">{{ r }}</li>
            </ul>
          </section>

          <section>
            <h3 class="aide-titre">4. Les éléments optionnels</h3>
            <p class="mt-2">Un élément « Optionnel » est relevé pendant la visite, mais il ne bloque jamais un niveau, même si des niveaux sont cochés pour lui.</p>
          </section>

          <section>
            <h3 class="aide-titre">5. Après un changement de standard</h3>
            <p class="mt-2">Les nouvelles visites suivent tout de suite les nouvelles règles. Les visites déjà enregistrées gardent leur ancien niveau jusqu'au recalcul : Paramètres › Standards Perfect Store › « Recalculer toutes les visites ».</p>
          </section>
        </div>
      </div>
    </USlideover>
  </div>
</template>

<script setup lang="ts">
// Aide « Comment c'est calculé » des pages Critères et Standards (24/12/2026).
// Textes : utils/aidePerfectStore.ts ; chiffres : les standards en base.
import { RAISONS_NON_CONFORME, etapesNiveau, piliersPerfectStore } from '~/utils/aidePerfectStore'
import { texteSeuilsDisponibilite, type CriteresPerfectStore } from '~/utils/criteresPerfectStore'
import { exempleDisponibilite, texteNotes, type QuantitesStandards } from '~/utils/disponibiliteStandards'

const props = defineProps<{ criteres: CriteresPerfectStore | null }>()

const { chargerQuantites } = useCriteresPerfectStore()
const ouvert = ref(false)
const quantites = ref<QuantitesStandards | null>(null)
const erreurExemple = ref(false)

const piliers = computed(() => (props.criteres ? piliersPerfectStore(props.criteres) : []))
const etapes = computed(() => (props.criteres ? etapesNiveau(props.criteres) : []))
const exemple = computed(() => (props.criteres && quantites.value ? exempleDisponibilite(props.criteres, quantites.value) : null))

function ouvrir() {
  ouvert.value = true
  void chargerExemple()
}

async function chargerExemple() {
  erreurExemple.value = false
  try {
    quantites.value = await chargerQuantites()
  }
  catch (err) {
    console.error('Aide Perfect Store : quantités non chargées', err)
    erreurExemple.value = !quantites.value
  }
}
</script>

<style scoped>
.aide-titre { @apply text-base font-semibold text-slate-900 dark:text-white; }
</style>
