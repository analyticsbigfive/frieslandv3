<template>
  <div class="space-y-6">
    <AdminPageHeader>
      <template #actions>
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

    <template v-else-if="criteres">
      <section class="admin-surface p-5" aria-labelledby="regle-heading">
        <h2 id="regle-heading" class="text-lg font-semibold text-slate-900 dark:text-white">Ce qu'il faut pour être Perfect Store</h2>
        <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          À chaque visite, le point de vente est comparé aux conditions de chaque niveau. Il obtient le plus haut niveau dont
          <strong class="font-semibold text-slate-800 dark:text-slate-100">toutes</strong> les conditions sont remplies.
        </p>
        <ol class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
          <li>Une visite sans relevé (ni produits ni visibilité) n'est pas évaluée. Un type de point de vente sans seuil de disponibilité (segment et grade non rattachés) ou sans grille de visibilité n'atteint aucun niveau.</li>
          <li>Le score global (moyenne de la disponibilité, de la visibilité et, si elle s'applique, de la promotion) sert au suivi : il ne décide pas du niveau.</li>
        </ul>
      </section>

      <section class="admin-surface overflow-hidden" aria-labelledby="niveaux-heading">
        <div class="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 id="niveaux-heading" class="text-lg font-semibold text-slate-900 dark:text-white">Seuils des niveaux</h2>
          <p class="mt-1 text-sm text-slate-600 dark:text-slate-300">Le seuil de disponibilité monte avec le niveau<template v-if="exigeesEnEntier"> ; la visibilité et la promotion sont exigées en entier</template>.</p>
        </div>
        <div class="overflow-x-auto">
          <table class="admin-table">
            <thead>
              <tr>
                <th scope="col">Niveau</th>
                <th scope="col" class="!text-right">Disponibilité minimale</th>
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
                <td class="text-right font-semibold tabular-nums">{{ pctCritere(n.dispoMin) }}</td>
                <td class="text-right tabular-nums">{{ pctCritere(n.visibiliteMin) }}</td>
                <td class="text-right tabular-nums">{{ pctCritere(n.promotionMin) }}</td>
              </tr>
              <tr v-if="!criteres.niveaux.length">
                <td colspan="4" class="py-8 text-center text-slate-600 dark:text-slate-300">Aucun niveau défini dans les standards.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="criteres.assortiments.length" class="admin-surface overflow-hidden" aria-labelledby="assortiment-heading">
        <div class="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 id="assortiment-heading" class="text-lg font-semibold text-slate-900 dark:text-white">Assortiment</h2>
          <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Contrôlé pour {{ listeFrancaise(segmentsAssortiment(criteres)) }} seulement, et le même à tous les niveaux : s'il n'est pas atteint, le point de vente n'est même pas Basic.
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
                  <UBadge :color="a.heros_obligatoires ? 'green' : 'gray'" variant="soft" size="xs">
                    {{ a.heros_obligatoires ? 'Obligatoires' : 'Non bloquantes' }}
                  </UBadge>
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
    </template>
  </div>
</template>

<script setup lang="ts">
// Récapitulatif des critères Perfect Store (01/12/2026), en lecture seule,
// lu dans les standards en vigueur (utils/criteresPerfectStore.ts). La même
// synthèse figure dans le Weekly Meeting. Modifier : Paramètres › Standards.
import { NIVEAUX_PS } from '~/utils/chartPalette'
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

// Visibilité et promotion à 100 % à tous les niveaux (règle du fichier Big Five) :
// le texte le dit simplement ; sinon il renvoie aux seuils du tableau.
const exigeesEnEntier = computed(() => !!criteres.value?.niveaux.length && criteres.value.niveaux.every(n =>
  (n.visibiliteMin == null || n.visibiliteMin >= 100) && (n.promotionMin == null || n.promotionMin >= 100)))

const piliers = computed(() => {
  const c = criteres.value
  if (!c) return []
  const seuils = [...c.niveaux].reverse().map(n => `${n.libelle} ${pctCritere(n.dispoMin)}`).join(', ')
  return [
    {
      titre: 'Disponibilité',
      texte: `Chaque référence relevée doit atteindre la quantité minimale fixée pour le type de point de vente ; en supermarché (MT), il faut aussi le nombre de facings minimum. Seuil par niveau : ${seuils}.`,
      note: 'Une seule unité en rayon, c\'est une présence, pas une disponibilité. La note est la moyenne des familles EVAP, IMP et SCM, chaque référence pesant selon son poids.',
    },
    {
      titre: 'Assortiment',
      texte: c.assortiments.length
        ? `${listeFrancaise(segmentsAssortiment(c))} : un nombre minimum de références présentes${c.heros.length ? `, dont ${listeFrancaise(c.heros.map(h => h.nom))}` : ''}.`
        : 'Aucun standard d\'assortiment paramétré : ce critère ne s\'applique pas.',
      note: c.assortiments.length ? 'Même exigence à tous les niveaux : sans elle, aucun niveau.' : '',
    },
    {
      titre: 'Visibilité',
      texte: `${exigeesEnEntier.value ? 'Tous les éléments exigés au niveau visé doivent être présents (100 %).' : 'Les éléments exigés au niveau visé doivent être présents, au moins au seuil de visibilité du niveau.'} La liste dépend du type de point de vente : voir le tableau plus bas.`,
      note: 'Les éléments facultatifs ne bloquent pas.',
    },
    {
      titre: 'Promotion',
      texte: `Contrôlée seulement quand une promotion s'applique pendant la visite : ${exigeesEnEntier.value ? 'tous les éléments de promotion exigés doivent alors être présents' : 'les éléments de promotion exigés doivent alors atteindre le seuil du niveau'}.`,
      note: 'Sans promotion en cours, ce critère est ignoré.',
    },
  ]
})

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
