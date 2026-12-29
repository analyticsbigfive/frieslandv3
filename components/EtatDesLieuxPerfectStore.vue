<template>
  <!-- État des lieux Perfect Store du périmètre de l'utilisateur (application
       mobile). Mêmes définitions que le tableau de bord : la base applique la
       RLS, un commercial ne compte donc que ses points de vente. Rien si la
       base ne répond pas (hors ligne). -->
  <section v-if="etat" class="mobile-card space-y-3 p-4" aria-labelledby="titre-etat-ps">
    <div>
      <h2 id="titre-etat-ps" class="text-sm font-bold text-gray-900 dark:text-gray-100">État des lieux</h2>
      <p class="text-xs text-gray-600 dark:text-gray-300">Votre périmètre, sur les {{ JOURS }} derniers jours.</p>
    </div>

    <dl class="grid grid-cols-2 gap-x-4 gap-y-3">
      <div v-for="c in chiffres" :key="c.libelle">
        <dt class="text-xs text-gray-600 dark:text-gray-300">{{ c.libelle }}</dt>
        <dd class="text-xl font-bold tabular-nums text-gray-900 dark:text-gray-100">{{ nombre(c.valeur) }}</dd>
        <dd v-if="c.detail" class="text-xs text-gray-600 dark:text-gray-300">{{ c.detail }}</dd>
      </div>
    </dl>

    <div v-if="etat.niveaux.length">
      <p class="text-xs font-semibold text-gray-600 dark:text-gray-300">Niveau à la dernière visite</p>
      <ul class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <li v-for="n in etat.niveaux" :key="n.libelle" class="inline-flex items-baseline gap-1.5">
          <span v-if="n.couleur" class="h-2.5 w-2.5 shrink-0 self-center rounded-full" :style="{ backgroundColor: n.couleur }" aria-hidden="true" />
          <strong class="font-semibold tabular-nums text-gray-900 dark:text-gray-100">{{ nombre(n.nb) }}</strong>
          <span class="text-gray-600 dark:text-gray-300">{{ n.libelle }}</span>
        </li>
      </ul>
    </div>

    <div v-if="etat.familles.length">
      <p class="text-xs font-semibold text-gray-600 dark:text-gray-300">Disponibilité moyenne par famille</p>
      <ul class="mt-1 divide-y divide-gray-100 text-sm dark:divide-gray-700">
        <li v-for="f in etat.familles" :key="f.code" class="flex items-center justify-between gap-2 py-1.5">
          <span class="font-medium text-gray-900 dark:text-gray-100">{{ f.code }}</span>
          <span class="flex items-center gap-1 tabular-nums" :class="f.sousSeuil ? 'font-semibold text-red-700 dark:text-red-300' : 'text-gray-900 dark:text-gray-100'">
            <UIcon v-if="f.sousSeuil" name="i-heroicons-exclamation-circle" class="h-4 w-4 shrink-0" aria-hidden="true" />
            {{ pct(f.note) }}
            <span class="text-xs font-normal text-gray-600 dark:text-gray-300">{{ f.seuil == null ? '(information)' : `/ min. ${pct(f.seuil)}` }}</span>
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { etatDesLieux, type EtatDesLieux } from '~/utils/reportingPerfectStore'

// Même fenêtre que la liste des statuts perdus ou en baisse de la page.
const JOURS = 90

const { fetchGlobalKpiFiltre, fetchSeuilsCategorie } = usePerfectStore()
const etat = ref<EtatDesLieux | null>(null)

const nombre = (v: number) => Number(v).toLocaleString('fr-FR')
const pct = (v: number) => `${Math.round(Number(v)).toLocaleString('fr-FR')} %`
const jourLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Acquis, additionnels et à corriger manquent tant que la base ne les calcule pas.
const chiffres = computed(() => {
  const e = etat.value
  if (!e) return []
  return [
    { libelle: 'Points de vente évalués', valeur: e.evalues, detail: '' },
    { libelle: 'Conformes à la dernière visite', valeur: e.conformes, detail: '' },
    ...(e.acquis == null ? [] : [
      { libelle: 'Perfect Stores acquis', valeur: e.acquis, detail: e.additionnels ? `dont ${nombre(e.additionnels)} sur la période` : '' },
      { libelle: 'À corriger', valeur: e.aCorriger ?? 0, detail: 'acquis, sans niveau à la dernière visite' },
    ]),
  ]
})

onMounted(async () => {
  try {
    const fin = new Date()
    const debut = new Date(fin)
    debut.setDate(debut.getDate() - JOURS)
    const [kpi, seuils] = await Promise.all([
      fetchGlobalKpiFiltre({ dateDebut: jourLocal(debut), dateFin: jourLocal(fin) }),
      fetchSeuilsCategorie(),
    ])
    etat.value = kpi ? etatDesLieux(kpi, seuils) : null
  }
  catch (err) {
    console.warn('État des lieux Perfect Store indisponible', err)
  }
})
</script>
