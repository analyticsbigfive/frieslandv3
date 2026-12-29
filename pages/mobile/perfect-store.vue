<template>
  <div class="mobile-page">
    <div class="space-y-3 p-4">
      <!-- État des lieux du périmètre, puis la liste des PDV à reprendre. -->
      <EtatDesLieuxPerfectStore />

      <h2 class="pt-1 text-sm font-bold text-gray-900 dark:text-gray-100">Statuts perdus ou en baisse</h2>
      <p class="text-sm text-gray-600 dark:text-gray-300">
        PDV qui ont perdu leur statut Perfect Store, ou baissé de niveau, sur les 90 derniers jours.
      </p>

      <ChargementContenu v-if="loading" variante="lignes" :nombre="4" libelle="Chargement des points de vente…" />

      <AdminErreurBloc v-else-if="erreur" compact titre="La liste n'a pas pu être chargée." :erreur="erreur" @reessayer="charger()" />

      <p v-else-if="!pertes.length" class="py-12 text-center text-sm text-gray-600 dark:text-gray-300">
        Aucun PDV n'a perdu son statut. Rien à corriger.
      </p>

      <template v-else>
        <p class="text-xs font-medium text-gray-600 dark:text-gray-300">
          {{ compte(totaux.perdus, 'statut perdu', 'statuts perdus') }} · {{ compte(totaux.baisses, 'niveau en baisse', 'niveaux en baisse') }}
        </p>
        <article v-for="p in pertes" :key="p.pdv_id" class="mobile-card space-y-3 p-4">
          <NuxtLink :to="`/mobile/pdv/${p.pdv_id}`" class="flex items-start justify-between gap-2">
            <span class="min-w-0">
              <span class="block text-sm font-bold text-gray-900 dark:text-gray-100">{{ p.nom_pdv || 'Point de vente sans nom' }}</span>
              <span class="block text-xs text-gray-600 dark:text-gray-300">{{ [typePdvLabel(p.type_pdv), p.quartier || p.zone].filter(Boolean).join(' · ') }}</span>
            </span>
            <UIcon name="i-heroicons-chevron-right" class="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
          </NuxtLink>
          <PerteStatutPerfectStore :perte="p" @creer="ouvrirAction" />
        </article>
        <UButton v-if="pertes.length < totaux.perdus + totaux.baisses" block variant="outline" :loading="suite" @click="charger(true)">
          Afficher la suite
        </UButton>
      </template>
    </div>

    <ActionCommercialeModal
      v-if="choisie"
      v-model="showAction"
      :pdv-id="choisie.pdv_id"
      :pdv-nom="choisie.nom_pdv || undefined"
      :pdv-zone="choisie.zone"
      :perte="choisie"
      @created="charger()"
    />
  </div>
</template>

<script setup lang="ts">
import type { PertePerfectStore } from '~/utils/pertesPerfectStore'
import { compte } from '~/utils/pluriel'

definePageMeta({ middleware: ['auth'], layout: 'mobile' })

const PAR_PAGE = 20
const { fetchMesPertes } = usePerfectStore()
const { typePdvLabel, fetchTypePdvLabels } = useTypePdvLabels()

const pertes = ref<PertePerfectStore[]>([])
const totaux = reactive({ perdus: 0, baisses: 0 })
const loading = ref(true)
const suite = ref(false)
const erreur = ref<unknown>(null)
const choisie = ref<PertePerfectStore | null>(null)
const showAction = ref(false)

async function charger(plus = false) {
  if (plus) suite.value = true
  try {
    const r = await fetchMesPertes({ limit: PAR_PAGE, offset: plus ? pertes.value.length : 0 })
    pertes.value = plus ? [...pertes.value, ...r.items] : r.items
    totaux.perdus = r.perdus
    totaux.baisses = r.baisses
    erreur.value = null
  }
  catch (err) {
    erreur.value = err
  }
  finally {
    loading.value = false
    suite.value = false
  }
}

function ouvrirAction(p: PertePerfectStore) {
  choisie.value = p
  showAction.value = true
}

onMounted(() => {
  void fetchTypePdvLabels()
  void charger()
})
</script>
