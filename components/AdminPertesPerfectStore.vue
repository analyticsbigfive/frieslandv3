<template>
  <section class="admin-surface overflow-hidden" aria-labelledby="pertes-heading">
    <div class="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
      <h2 id="pertes-heading" class="text-lg font-semibold text-slate-900 dark:text-white">Statuts perdus ou en baisse</h2>
      <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
        Les points de vente passés à un niveau plus bas pendant la période, ce qui a changé et quoi corriger.
        Après un changement des standards, faites le recalcul complet : sinon de fausses pertes apparaissent.
      </p>
      <div v-if="pertes" class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <div class="inline-flex flex-wrap rounded-md border border-slate-300 bg-white p-0.5 dark:border-slate-600 dark:bg-slate-800" role="group" aria-label="Type d'évolution affiché">
          <button
            v-for="o in options"
            :key="o.type || 'tous'"
            type="button"
            class="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors"
            :class="type === o.type
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700'"
            :aria-pressed="type === o.type"
            @click="choisirType(o.type)"
          >
            {{ o.libelle }} <span class="tabular-nums opacity-80">{{ o.total }}</span>
          </button>
        </div>
        <span class="text-sm text-slate-600 dark:text-slate-300">
          {{ compte(pertes.progressions, 'point de vente en progression', 'points de vente en progression') }}, sur {{ compte(pertes.evalues, 'évalué') }}
        </span>
      </div>
    </div>

    <ChargementContenu v-if="loading && !pertes" variante="lignes" :nombre="4" libelle="Chargement des statuts perdus…" class="px-5 py-4" />
    <AdminErreurBloc v-else-if="erreurs.pertes" titre="Les statuts perdus n’ont pas pu être chargés." :erreur="erreurs.pertes" :en-cours="loading" @reessayer="charger(page)" />
    <p v-else-if="!pertes?.items.length" class="px-5 py-10 text-center text-sm text-slate-600 dark:text-slate-300">
      Aucun point de vente n’a baissé sur cette période et ce périmètre.
    </p>
    <template v-else>
      <ul class="divide-y divide-slate-200 dark:divide-slate-700" :class="loading ? 'opacity-60' : ''">
        <li v-for="p in pertes.items" :key="p.pdv_id" class="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
          <div class="min-w-0">
            <p class="font-semibold text-slate-900 dark:text-white">{{ p.nom_pdv || 'Point de vente sans nom' }}</p>
            <p class="text-xs text-slate-600 dark:text-slate-300">{{ [typePdvLabel(p.type_pdv), p.zone, p.quartier].filter(Boolean).join(' · ') }}</p>
            <div class="mt-2 flex flex-wrap gap-1">
              <UButton size="xs" color="gray" variant="ghost" @click="emit('visite', p)">Dernière visite</UButton>
              <UButton v-if="peutOuvrir('/admin/pdv/historique')" size="xs" color="gray" variant="ghost" :to="{ path: '/admin/pdv/historique', query: { pdv_id: p.pdv_id } }">Historique</UButton>
            </div>
          </div>
          <PerteStatutPerfectStore :perte="p" @creer="ouvrirAction" />
        </li>
      </ul>
      <div v-if="totalAffiche > PAR_PAGE" class="border-t border-slate-200 px-5 py-3 dark:border-slate-700">
        <AdminPagination :total="totalAffiche" :page="page" :page-size="PAR_PAGE" :loading="loading" :item-label="pluriel(totalAffiche, 'point de vente', 'points de vente')" @update:page="charger" />
      </div>
    </template>

    <ActionCommercialeModal
      v-if="choisie"
      v-model="showAction"
      :pdv-id="choisie.pdv_id"
      :pdv-nom="choisie.nom_pdv || undefined"
      :pdv-zone="choisie.zone"
      :perte="choisie"
      @created="charger(page)"
    />
  </section>
</template>

<script setup lang="ts">
import type { PertePerfectStore, PertesPerfectStore, TypePerte } from '~/utils/pertesPerfectStore'
import { compte, pluriel } from '~/utils/pluriel'

const props = defineProps<{
  filtres: { division?: string, territoire?: string, area?: string, distributeur?: string, dateDebut?: string, dateFin?: string }
}>()
const emit = defineEmits<{ (e: 'visite', p: PertePerfectStore): void }>()

const PAR_PAGE = 10
const { fetchPertes, erreurs } = usePerfectStore()
const { typePdvLabel } = useTypePdvLabels()
const { peutOuvrir } = useAdminNavigation()

const pertes = ref<PertesPerfectStore | null>(null)
const type = ref<TypePerte | ''>('')
const page = ref(1)
const loading = ref(true)
const choisie = ref<PertePerfectStore | null>(null)
const showAction = ref(false)

const options = computed(() => [
  { type: '' as const, libelle: 'Tous', total: (pertes.value?.perdus ?? 0) + (pertes.value?.baisses ?? 0) },
  { type: 'perdu' as const, libelle: 'Statut perdu', total: pertes.value?.perdus ?? 0 },
  { type: 'baisse' as const, libelle: 'Niveau en baisse', total: pertes.value?.baisses ?? 0 },
])
const totalAffiche = computed(() => options.value.find(o => o.type === type.value)?.total ?? 0)

// Filtre changé pendant un chargement : seule la dernière réponse compte.
let demande = 0
async function charger(p = 1) {
  const moi = ++demande
  loading.value = true
  const r = await fetchPertes(props.filtres, { type: type.value, page: p, perPage: PAR_PAGE })
  if (moi !== demande) return
  pertes.value = r
  page.value = p
  loading.value = false
}
function choisirType(t: TypePerte | '') {
  type.value = t
  void charger()
}
function ouvrirAction(p: PertePerfectStore) {
  choisie.value = p
  showAction.value = true
}

defineExpose({ charger })
</script>
