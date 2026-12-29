<template>
  <div class="mobile-page">
    <div class="p-4">
      <p class="text-[11px] font-semibold uppercase tracking-[0.12em] text-fc-red">Autres écrans</p>
      <h2 class="mt-1 text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">Retrouver les outils</h2>

      <nav class="mt-5 space-y-2" aria-label="Autres écrans mobiles">
        <NuxtLink
          v-for="item in [...roleItems, ...secondaryItems]"
          :key="item.to"
          :to="item.to"
          class="flex min-h-16 items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 transition hover:border-red-100 hover:bg-red-50/40 active:scale-[0.99] dark:border-gray-700 dark:bg-gray-800 dark:hover:border-red-900/50 dark:hover:bg-red-950/20"
        >
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-fc-red dark:bg-red-950/30 dark:text-red-200">
            <UIcon :name="item.icon" class="h-5 w-5" aria-hidden="true" />
          </span>
          <span class="min-w-0 flex-1">
            <strong class="block text-sm font-semibold text-gray-900 dark:text-gray-100">{{ item.label }}</strong>
            <span class="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">{{ item.description }}</span>
          </span>
          <UIcon name="i-heroicons-chevron-right" class="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
        </NuxtLink>
      </nav>
    </div>
  </div>
</template>

<script setup lang="ts">
import { analysePathForRole } from '~/utils/roles'
import { estMerchandiserProgramme } from '~/utils/agences'
import { TEXTES_GPS } from '~/utils/aideGpsTablette'

definePageMeta({ middleware: ['auth'], layout: 'mobile' })

const authStore = useAuthStore()
const { estNatif } = usePlateforme()

const roleItems = computed(() => {
  const items = [
    { label: 'Actions commerciales', description: authStore.isCommercial ? 'Actions décidées pour vos merchandiseurs' : 'Actions qui vous sont assignées', to: '/mobile/actions', icon: 'i-heroicons-clipboard-document-check' },
  ]
  items.push({ label: 'Perfect Store', description: 'État des lieux de votre périmètre, PDV au statut perdu ou en baisse, et quoi corriger', to: '/mobile/perfect-store', icon: 'i-heroicons-arrow-trending-down' })
  if (authStore.isCommercial || authStore.isSuperviseur) {
    items.unshift({ label: "Visites de l'équipe", description: 'Suivi des merchandiseurs du périmètre', to: '/mobile/equipe', icon: 'i-heroicons-users' })
  }
  // Tournées et objectifs : rôles terrain (le commercial n'a pas de tournée,
  // l'onglet Routing lui est déjà masqué).
  if (!authStore.isCommercial) {
    items.push(
      { label: 'Calendrier des tournées', description: 'Tournées passées et à venir, PDV de chaque jour', to: '/mobile/tournees', icon: 'i-heroicons-calendar' },
      { label: 'Objectifs du mois', description: 'PDV à visiter par canal, semaine et mois', to: '/mobile/objectifs', icon: 'i-heroicons-flag' },
    )
    // Merchandisers d'agence : binôme SSF et quartiers de chaque jour (planning de la semaine).
    if (estMerchandiserProgramme(authStore.profile?.employeur)) {
      items.push({ label: 'Ma semaine (SSF)', description: 'Votre lieu et votre SSF, chaque jour', to: '/mobile/semaine', icon: 'i-heroicons-user-group' })
    }
  }
  // Le commercial a le coaching en onglet du bas : pas de doublon ici.
  if (authStore.isSuperviseur) {
    items.push({ label: 'Field coaching', description: 'Questionnaire de suivi des activités de prospection', to: '/mobile/coaching', icon: 'i-heroicons-academic-cap' })
  }
  // Analyse filtrée : surface WEB uniquement. Dans l'APK, native-scope.global.ts
  // renvoie tout /admin vers /mobile — proposer le lien y serait une impasse.
  const analyse = analysePathForRole(authStore.profile?.role)
  if (analyse && !estNatif.value) {
    items.push({ label: 'Analyse & performance', description: 'Tableaux de bord filtrables, gaps et alertes', to: analyse, icon: 'i-heroicons-chart-bar' })
  }
  return items
})

const secondaryItems = [
  { label: TEXTES_GPS.menuPlus, description: TEXTES_GPS.menuPlusDescription, to: '/mobile/aide-gps', icon: 'i-heroicons-map-pin' },
  { label: 'Calendrier', description: 'Visites récentes et navigation par mois', to: '/mobile/calendar', icon: 'i-heroicons-calendar-days' },
  { label: 'Contacts', description: 'Annuaire, téléphone et email', to: '/mobile/contacts', icon: 'i-heroicons-users' },
  { label: 'Carte', description: 'Routing, PDV proches et rayon', to: '/mobile/map', icon: 'i-heroicons-map' },
  { label: 'Confidentialité', description: 'Politique de confidentialité et données collectées', to: '/politique-de-confidentialite', icon: 'i-heroicons-shield-check' },
  { label: 'Supprimer mon compte', description: 'Demander la suppression du compte et des données associées', to: '/suppression-de-compte', icon: 'i-heroicons-trash' },
]
</script>
