<template>
  <!-- Accueil mobile : nombre de PDV au statut perdu ou en baisse. Rien si
       zéro, hors ligne ou en cas d'échec. -->
  <NuxtLink
    v-if="total"
    to="/mobile/perfect-store"
    class="mobile-card mt-2 flex min-h-12 items-center gap-3 p-3 text-left transition active:scale-[0.99]"
  >
    <UIcon name="i-heroicons-arrow-trending-down" class="h-5 w-5 shrink-0 text-fc-red" aria-hidden="true" />
    <span class="min-w-0 flex-1">
      <strong class="block text-sm font-semibold text-gray-900 dark:text-gray-100">{{ compte(total, 'PDV', 'PDV') }} à corriger</strong>
      <span class="block text-xs text-gray-600 dark:text-gray-300">Statut Perfect Store perdu ou en baisse</span>
    </span>
    <UIcon name="i-heroicons-chevron-right" class="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
  </NuxtLink>
</template>

<script setup lang="ts">
import { compte } from '~/utils/pluriel'

const { fetchMesPertes } = usePerfectStore()
const total = ref(0)

onMounted(async () => {
  try {
    const p = await fetchMesPertes({ limit: 1 })
    total.value = p.perdus + p.baisses
  }
  catch (err) {
    console.warn('Pertes Perfect Store indisponibles', err)
  }
})
</script>
