<template>
  <div class="space-y-6">
    <AdminPageHeader>
      <template #actions>
        <AidePerfectStore :criteres="criteres" />
        <UButton
          icon="i-heroicons-arrow-down-tray"
          :loading="generation"
          :disabled="loading || !!erreur"
          @click="telecharger"
        >
          Télécharger la présentation
        </UButton>
        <UButton
          v-if="peutModifier"
          to="/admin/perfect-store/standards"
          icon="i-heroicons-adjustments-horizontal"
          color="gray"
          variant="solid"
        >
          Modifier les standards
        </UButton>
      </template>
    </AdminPageHeader>

    <AdminErreurBloc v-if="erreur" titre="Les critères Perfect Store n'ont pas pu être chargés." :erreur="erreur" :en-cours="loading" @reessayer="charger" />

    <ChargementContenu v-else-if="loading" variante="cartes" libelle="Chargement des critères…" />

    <div v-else-if="criteres" class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <aside class="xl:sticky xl:top-24 xl:order-last xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto" aria-label="Récapitulatif">
        <RecapPerfectStore v-model:segment="segmentChoisi" :criteres="criteres" />
      </aside>
      <div class="min-w-0 space-y-6">
      <section class="admin-surface p-5" aria-labelledby="regle-heading">
        <h2 id="regle-heading" class="text-lg font-semibold text-slate-900 dark:text-white">Ce qu'il faut pour être Perfect Store</h2>
        <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          À chaque visite, le point de vente est comparé aux conditions de chaque niveau. Il obtient le plus haut niveau dont
          <strong class="font-semibold text-slate-800 dark:text-slate-100">toutes</strong> les conditions sont remplies.
        </p>
        <ol class="mt-4 grid gap-4 sm:grid-cols-2">
          <li v-for="(p, i) in piliers" :key="p.titre" class="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
            <p class="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs tabular-nums text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">{{ i + 1 }}</span>
              {{ p.titre }}
            </p>
            <p class="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-200">{{ p.texte }}</p>
            <p v-if="p.note" class="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">{{ p.note }}</p>
          </li>
        </ol>
        <ul class="mt-4 space-y-1 text-sm text-slate-700 dark:text-slate-200">
          <li>En dessous de Basic, le point de vente est <strong class="font-semibold">non conforme</strong>.</li>
          <li>Une visite sans relevé (ni produits ni visibilité) n'est pas évaluée. Un type de point de vente sans quantité minimale (segment et grade non rattachés) ou sans grille de visibilité n'atteint aucun niveau.</li>
          <li>Le score global (moyenne de la disponibilité, de la visibilité et, si elle s'applique, de la promotion) sert au suivi : il ne décide pas du niveau.</li>
        </ul>
      </section>

      <section class="admin-surface overflow-hidden" aria-labelledby="niveaux-heading">
        <div class="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 id="niveaux-heading" class="text-lg font-semibold text-slate-900 dark:text-white">Seuils</h2>
          <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            La disponibilité est la même à tous les niveaux : chaque famille doit atteindre sa note minimale.
            C'est la visibilité qui donne le niveau<template v-if="exigees"> ; la visibilité et la promotion sont exigées en entier</template>.
          </p>
        </div>
        <dl class="flex flex-wrap gap-x-10 gap-y-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700" aria-label="Note minimale de disponibilité par famille">
          <div v-for="s in criteres.seuilsCategorie" :key="s.code">
            <dt class="text-xs font-semibold text-slate-600 dark:text-slate-300">Disponibilité {{ s.code }}, note minimale</dt>
            <dd class="mt-0.5 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {{ s.seuil_min == null ? 'Aucune : ne bloque pas' : pctCritere(s.seuil_min) }}
            </dd>
          </div>
          <p v-if="!criteres.seuilsCategorie.some(s => s.seuil_min != null)" class="w-full text-sm text-amber-800 dark:text-amber-200">
            Aucune note minimale n'est définie : aucun point de vente ne peut être Perfect Store.
          </p>
        </dl>
        <div class="overflow-x-auto">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">Niveau</th>
                <th scope="col" class="!text-right">Visibilité exigée</th>
                <th scope="col" class="!text-right">Promotion exigée, si elle s'applique</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="n in criteres.niveaux" :key="n.cle">
                <th scope="row" class="!font-semibold text-slate-900 dark:text-white">
                  <span class="inline-flex items-center gap-2">
                    <span class="h-3 w-3 shrink-0 rounded-sm" :style="{ backgroundColor: n.couleur }" aria-hidden="true" />
                    {{ n.libelle }}
                  </span>
                </th>
                <td class="text-right tabular-nums">{{ pctCritere(n.visibiliteMin) }}</td>
                <td class="text-right tabular-nums">{{ pctCritere(n.promotionMin) }}</td>
              </tr>
              <tr v-if="!criteres.niveaux.length">
                <td colspan="3" class="py-8 text-center text-slate-600 dark:text-slate-300">Aucun niveau défini dans les standards.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="criteres.assortiments.length" class="admin-surface overflow-hidden" aria-labelledby="assortiment-heading">
        <div class="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 id="assortiment-heading" class="text-lg font-semibold text-slate-900 dark:text-white">Assortiment (information)</h2>
          <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Compté pour {{ listeFrancaise(segmentsAssortiment(criteres)) }}. Depuis le 29/12/2026, il ne bloque plus aucun niveau : il indique seulement combien de références le point de vente devrait avoir.
            <template v-if="criteres.heros.length">Références phares : {{ listeFrancaise(criteres.heros.map(h => h.nom)) }}.</template>
          </p>
        </div>
        <div class="overflow-x-auto">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">Type de point de vente</th>
                <th scope="col" class="!text-center">Grade</th>
                <th scope="col" class="!text-right">Références présentes, minimum</th>
                <th scope="col" class="!text-right">Références cibles</th>
                <th scope="col" class="!text-center">Références phares</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="a in criteres.assortiments" :key="`${a.segment}-${a.grade}`">
                <th scope="row" class="!font-medium text-slate-900 dark:text-white">{{ a.segment }}</th>
                <td class="text-center">{{ a.grade }}</td>
                <td class="text-right font-semibold tabular-nums">{{ a.min_sku_presents }}</td>
                <td class="text-right tabular-nums">{{ a.sku_cibles ?? '—' }}</td>
                <td class="text-center">
                  {{ a.heros_obligatoires ? 'Attendues' : 'Non suivies' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="admin-surface overflow-hidden" aria-labelledby="visibilite-heading">
        <div class="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 id="visibilite-heading" class="text-lg font-semibold text-slate-900 dark:text-white">Visibilité et promotion exigées</h2>
          <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Les éléments à trouver à chaque niveau, selon le type de point de vente. Un élément facultatif est relevé mais ne bloque jamais le niveau.
          </p>
          <div class="mt-4 flex flex-wrap gap-2" role="group" aria-label="Type de point de vente">
            <UButton
              v-for="s in criteres.segments"
              :key="s.segment"
              size="sm"
              :color="s.segment === segmentChoisi ? 'primary' : 'gray'"
              :variant="s.segment === segmentChoisi ? 'solid' : 'outline'"
              :aria-pressed="s.segment === segmentChoisi"
              @click="segmentChoisi = s.segment"
            >
              {{ s.libelle }}
            </UButton>
          </div>
        </div>
        <div v-if="segment" class="overflow-x-auto">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">Élément</th>
                <th v-for="c in NIVEAUX_CROISSANTS" :key="c" scope="col" class="!text-center">{{ libelleNiveau(c) }}</th>
              </tr>
            </thead>
            <tbody v-for="groupe in groupes" :key="groupe.cle">
              <tr class="bg-slate-50 dark:bg-slate-700/40">
                <th colspan="5" scope="colgroup" class="!py-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {{ groupe.libelle }}
                </th>
              </tr>
              <tr v-for="el in groupe.elements" :key="el.nom">
                <th scope="row" class="!font-normal text-slate-900 dark:text-white">
                  {{ el.nom }}
                  <UBadge v-if="el.facultatif" size="xs" variant="soft" color="amber" class="ml-2">Facultatif</UBadge>
                </th>
                <td v-for="c in NIVEAUX_CROISSANTS" :key="c" class="text-center">
                  <template v-if="el.niveaux.includes(c)">
                    <UIcon
                      :name="el.facultatif ? 'i-heroicons-minus-circle' : 'i-heroicons-check-circle-20-solid'"
                      :class="el.facultatif ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'"
                      class="h-5 w-5"
                      aria-hidden="true"
                    />
                    <span class="sr-only">{{ el.facultatif ? 'Relevé, ne bloque pas' : 'Exigé' }}</span>
                  </template>
                  <template v-else>
                    <span class="text-slate-400 dark:text-slate-500" aria-hidden="true">—</span>
                    <span class="sr-only">Non exigé</span>
                  </template>
                </td>
              </tr>
            </tbody>
            <tbody>
              <tr class="border-t-2 border-slate-200 dark:border-slate-700">
                <th scope="row" class="!font-semibold text-slate-900 dark:text-white">Éléments exigés</th>
                <td v-for="c in NIVEAUX_CROISSANTS" :key="c" class="text-center font-semibold tabular-nums">
                  {{ segment.exigences[c].visibilite.length + segment.exigences[c].promotion.length }}
                </td>
              </tr>
            </tbody>
          </table>
          <p class="border-t border-slate-200 px-5 py-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
            Les éléments de promotion ne comptent que si une promotion s'applique pendant la visite.
          </p>
        </div>
        <p v-else class="px-5 py-8 text-center text-sm text-slate-600 dark:text-slate-300">
          Aucune grille de visibilité n'est paramétrée.
        </p>
      </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// Récapitulatif des critères Perfect Store (01/12/2026), en lecture seule,
// lu dans les standards en vigueur (utils/criteresPerfectStore.ts). La même
// synthèse figure dans le Weekly Meeting. Modifier : Paramètres › Standards.
import { NIVEAUX_PS } from '~/utils/chartPalette'
import { exigeesEnEntier, piliersPerfectStore } from '~/utils/aidePerfectStore'
import {
  NIVEAUX_CROISSANTS, listeFrancaise, pctCritere, segmentsAssortiment,
  type CleNiveau, type CriteresPerfectStore, type Emplacement,
} from '~/utils/criteresPerfectStore'
import { nomFichierStandards } from '~/utils/standardsPptx'
import { messageUtilisateur } from '~/utils/supabaseErrors'

definePageMeta({ middleware: ['auth', 'admin'], layout: 'admin' })

const { charger: chargerCriteres, genererPresentation } = useCriteresPerfectStore()
const { canAccessPath } = useAccessControl()

const criteres = ref<CriteresPerfectStore | null>(null)
const loading = ref(true)
const erreur = ref<unknown>(null)
const segmentChoisi = ref('')

const peutModifier = computed(() => canAccessPath('/admin/perfect-store/standards'))
const libelleNiveau = (c: CleNiveau) => NIVEAUX_PS.find(n => n.cle === c)?.court ?? c

const segment = computed(() => criteres.value?.segments.find(s => s.segment === segmentChoisi.value) ?? null)

const EMPLACEMENTS: { cle: Emplacement, libelle: string }[] = [
  { cle: 'exterieure', libelle: 'Visibilité extérieure' },
  { cle: 'interieure', libelle: 'Visibilité intérieure' },
  { cle: 'promotion', libelle: 'Promotion' },
]
const groupes = computed(() => EMPLACEMENTS
  .map(g => ({ ...g, elements: segment.value?.elements.filter(e => e.emplacement === g.cle) ?? [] }))
  .filter(g => g.elements.length))

const exigees = computed(() => !!criteres.value && exigeesEnEntier(criteres.value))
const piliers = computed(() => (criteres.value ? piliersPerfectStore(criteres.value) : []))

async function charger() {
  loading.value = true
  erreur.value = null
  try {
    criteres.value = await chargerCriteres()
    if (!criteres.value.segments.some(s => s.segment === segmentChoisi.value)) {
      segmentChoisi.value = criteres.value.segments[0]?.segment ?? ''
    }
  }
  catch (err) {
    console.error('Critères Perfect Store : chargement impossible', err)
    erreur.value = err
  }
  finally {
    loading.value = false
  }
}

// PowerPoint au format du Weekly Meeting, avec les standards du moment.
const toast = useToast()
const generation = ref(false)
async function telecharger() {
  generation.value = true
  try {
    const jour = new Date()
    const url = URL.createObjectURL(await genererPresentation(jour))
    const a = document.createElement('a')
    a.href = url
    a.download = nomFichierStandards(jour)
    a.click()
    URL.revokeObjectURL(url)
  }
  catch (err) {
    console.error('Standards Perfect Store : présentation impossible', err)
    toast.add({ title: 'Présentation non générée', description: messageUtilisateur(err), color: 'red' })
  }
  finally {
    generation.value = false
  }
}

onMounted(charger)
</script>
