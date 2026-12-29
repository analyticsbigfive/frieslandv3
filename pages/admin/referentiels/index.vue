<template>
  <div class="space-y-6">
    <AdminPageHeader description="Les listes de référence du back-office et de l'application : territoires, distributeurs, catégories, produits, réglages du terrain.">
      <template #actions>
        <UButton v-if="!activeVue && !activeDef.lectureSeule" icon="i-heroicons-plus" @click="openCreate">Ajouter : {{ activeDef.label }}</UButton>
      </template>
    </AdminPageHeader>

    <div v-if="error" class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-100">
      {{ error }}
    </div>

    <div class="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <!-- Choix de la liste : une colonne groupée avec recherche (pas d'onglets
           dans les onglets). La liste choisie est dans l'URL (?liste=). -->
      <aside class="lg:sticky lg:top-20 lg:self-start" aria-label="Listes de référence">
        <div class="lg:hidden">
          <UFormGroup label="Liste" size="md">
            <USelect
              :model-value="activeId"
              :options="optionsMobile"
              option-attribute="label"
              value-attribute="value"
              size="md"
              @update:model-value="choisirListe"
            />
          </UFormGroup>
        </div>
        <div class="hidden lg:block admin-surface p-3">
          <UInput
            v-model="rechercheListe"
            icon="i-heroicons-magnifying-glass"
            placeholder="Rechercher une liste"
            aria-label="Rechercher une liste"
            size="sm"
            class="mb-3"
          />
          <nav class="max-h-[calc(100dvh-14rem)] space-y-4 overflow-y-auto pr-1">
            <div v-for="groupe in groupesListes" :key="groupe.key">
              <h2 class="mb-1 px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{{ groupe.label }}</h2>
              <ul class="space-y-0.5">
                <li v-for="d in groupe.entrees" :key="d.id">
                  <NuxtLink
                    :to="{ query: { liste: d.id } }"
                    class="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors"
                    :class="activeId === d.id
                      ? 'bg-brand-50 font-semibold text-brand-700 dark:bg-brand-950/50 dark:text-brand-200'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'"
                    :aria-current="activeId === d.id ? 'page' : undefined"
                  >
                    <span class="truncate">{{ d.label }}</span>
                    <span v-if="!('vue' in d)" class="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{{ (store[d.id] || []).length }}</span>
                  </NuxtLink>
                </li>
              </ul>
            </div>
            <p v-if="!groupesListes.length" class="px-2 text-sm text-slate-600">Aucune liste ne correspond.</p>
          </nav>
        </div>
      </aside>

      <div class="min-w-0 space-y-4">
    <div>
      <h2 class="text-lg font-semibold text-slate-900 dark:text-white">{{ activeVue ? activeVue.label : activeDef.label }}</h2>
      <p v-if="!activeVue && activeDef.aide" class="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">{{ activeDef.aide }}</p>
    </div>

    <!-- Écrans dédiés (grille, actions) : pas de table générique -->
    <AdminQuotasAtom v-if="activeVue?.id === 'quotas_atom'" />
    <AdminObjectifsDisponibilite v-else-if="activeVue?.id === 'objectifs_disponibilite'" />
    <AdminMaintenance v-else-if="activeVue?.id === 'maintenance'" />

    <template v-if="!activeVue">
    <!-- Toolbar -->
    <div class="admin-toolbar flex flex-wrap items-center justify-between gap-3">
      <UInput v-model="search" icon="i-heroicons-magnifying-glass" placeholder="Rechercher dans la liste" aria-label="Rechercher dans la liste" size="sm" class="w-full sm:w-80" />
      <p class="whitespace-nowrap text-sm tabular-nums text-slate-600 dark:text-slate-300">{{ filteredRows.length }} sur {{ (store[activeId] || []).length }}</p>
    </div>

    <!-- Table -->
    <div class="admin-surface overflow-x-auto">
      <table class="admin-table">
        <thead>
          <tr>
            <th v-for="col in activeDef.columns" :key="col.label" scope="col" :class="col.kind === 'num' ? '!text-right' : col.align === 'c' ? '!text-center' : ''">{{ col.label }}</th>
            <th scope="col" class="w-20"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in paginatedRefRows" :key="activeDef.rowKey(row)">
            <td v-for="col in activeDef.columns" :key="col.label" class="!py-2.5" :class="col.kind === 'num' ? 'text-right' : col.align === 'c' ? 'text-center' : 'text-slate-900 dark:text-white'">
              <template v-if="col.kind === 'badge'">
                <UBadge :color="col.color ? col.color(row) : 'gray'" variant="soft" size="xs">{{ col.cell(row) }}</UBadge>
              </template>
              <template v-else-if="col.kind === 'bool'">
                <UIcon
                  :name="col.cell(row) ? 'i-heroicons-check-circle-solid' : 'i-heroicons-minus-circle'"
                  class="h-5 w-5"
                  :class="col.cell(row) ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'"
                  aria-hidden="true"
                />
                <span class="sr-only">{{ col.cell(row) ? 'Oui' : 'Non' }}</span>
              </template>
              <span v-else-if="col.kind === 'mono'" class="font-mono text-xs text-slate-600 dark:text-slate-300">{{ col.cell(row) || '—' }}</span>
              <span v-else :class="col.kind === 'num' ? 'font-semibold tabular-nums' : (col.muted ? 'text-slate-600 dark:text-slate-300' : '')">{{ col.cell(row) }}</span>
            </td>
            <td class="!py-2.5 text-right">
              <UDropdown v-if="!activeDef.lectureSeule" :items="rowActions(row)" :popper="{ placement: 'bottom-end' }">
                <UButton color="gray" variant="ghost" size="xs" icon="i-heroicons-ellipsis-vertical" :aria-label="`Actions : ${designation(row)}`" />
              </UDropdown>
            </td>
          </tr>
          <tr v-if="!loading && !filteredRows.length">
            <td :colspan="activeDef.columns.length + 1" class="px-4 py-10 text-center text-sm text-slate-600 dark:text-slate-300">
              {{ search ? 'Aucune ligne ne correspond à cette recherche.' : (activeDef.lectureSeule ? 'Cette liste est vide.' : 'Cette liste est vide. Ajoutez un premier élément avec le bouton « Ajouter ».') }}
            </td>
          </tr>
        </tbody>
      </table>
      <div class="border-t border-slate-200 px-4 py-3 dark:border-slate-700">
        <AdminPagination
          :total="filteredRows.length"
          :page="refPage"
          :page-size="refPerPage"
          :item-label="pluriel(filteredRows.length, 'ligne')"
          @update:page="(p) => refPage = p"
        />
      </div>
      <div v-if="loading" class="p-8 text-center">
        <ChargementContenu variante="compact" libelle="Chargement des listes…" />
      </div>
    </div>
    </template>
      </div>
    </div>

    <!-- CRUD Modal -->
    <AdminFormModal
      v-model="showModal"
      :title="`${editing ? 'Modifier' : 'Ajouter'} : ${activeDef.label}`"
      :description="editing ? 'La modification s’applique dès l’enregistrement.' : `La nouvelle ligne s’ajoute à la liste « ${activeDef.label} ».`"
      icon="i-heroicons-circle-stack"
      width="sm:max-w-3xl"
      body-class="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2"
      required-note
    >
        <UFormGroup
          v-for="f in activeDef.fields"
          :key="f.key"
          :label="f.label"
          :required="f.required"
          :help="f.hint"
          size="md"
        >
          <USelectMenu
            v-if="f.type === 'select'"
            v-model="form[f.key]"
            :options="fieldOpts(f)"
            option-attribute="label"
            value-attribute="value"
            :disabled="editing && f.lockEdit"
            searchable
            searchable-placeholder="Rechercher…"
            :placeholder="f.label"
            size="md"
            class="w-full"
          />
          <USelectMenu
            v-else-if="f.type === 'bool'"
            v-model="form[f.key]"
            :options="[{ value: true, label: 'Oui' }, { value: false, label: 'Non' }]"
            option-attribute="label"
            value-attribute="value"
            size="md"
            class="w-full"
          />
          <UInput
            v-else-if="f.type === 'num'"
            v-model.number="form[f.key]"
            type="number"
            :step="f.step ?? 1"
            :min="f.min"
            :max="f.max"
            :disabled="editing && f.lockEdit"
            :placeholder="f.label"
            size="md"
            class="w-full"
          />
          <UInput
            v-else
            v-model="form[f.key]"
            :disabled="editing && f.lockEdit"
            :placeholder="f.label"
            size="md"
            class="w-full"
          />
        </UFormGroup>

      <template #footer>
        <UButton type="button" color="gray" variant="ghost" @click="showModal = false">
          Annuler
        </UButton>
        <UButton
          icon="i-heroicons-check"
          :loading="saving"
          :disabled="!canSave"
          @click="save"
        >
          {{ editing ? 'Enregistrer' : 'Ajouter' }}
        </UButton>
      </template>
    </AdminFormModal>

    <AdminConfirmation v-bind="confirmation" @confirmer="confirmer" @annuler="annuler" />
  </div>
</template>

<script setup lang="ts">
import { fetchAllRows } from '~/utils/fetchAll'
import { BASE_POIDS_SCORE } from '~/utils/perfectStore'
import { AGENCES_DEFAUT, DIRECTIONS, libelleDirection } from '~/utils/agences'
import { catalogueProduits, getSkus, getSkuLabel } from '~/utils/products'
import { messageUtilisateur } from '~/utils/supabaseErrors'
import { pluriel } from '~/utils/pluriel'

definePageMeta({ middleware: ['auth', 'admin'], layout: 'admin' })

const supabase = useSupabaseClient()
// Tables ajoutées après la génération des types Supabase : client non typé.
const table = (nom: string): any => (supabase as any).from(nom)
const toast = useToast()
const authStore = useAuthStore()
const { confirmation, demanderConfirmation, confirmer, annuler } = useConfirmation()

// Après une correction du routing mensuel : les règles du merchandiser sont
// refaites depuis ses cases actives, puis ses tournées des 7 jours à venir
// (mêmes opérations, revalidées par le serveur, que l'import de l'agence).
async function appliquerRoutingMensuel(userId: string) {
  const { operationsDepuisRouting }: any = await import('~/scripts/lib/imports/routing-mensuel.mjs')
  const toutes = (requete: () => any) => fetchAllRows<any>((from, to) => requete().range(from, to))
  const operations = await operationsDepuisRouting(supabase, userId, { toutes, auteurId: authStore.profile?.id || null })
  await $fetch('/api/admin/imports/routing-mensuel/appliquer', { method: 'POST', body: { operations } })
}
const LIEU_SEP = /[|;\n]+/
// « 5.3673, -4.0217 » (copié de Google Maps) → [lat, lng] ; null si illisible.
function lirePoint(texte: unknown): [number, number] | null {
  const m = String(texte || '').trim().match(/^(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)$/)
  if (!m) return null
  const lat = Number(m[1].replace(',', '.'))
  const lng = Number(m[2].replace(',', '.'))
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0) ? [lat, lng] : null
}

// -- Enumérations métier (Système B) --------------------------------------
const CANAUX = ['GT', 'MT']
const BASES = [
  { value: 'taux_revu', label: 'Taux revu (utilisé par le calcul)' },
  { value: 'taux_vente', label: 'Taux de vente (ancien, hors calcul)' },
]
const GRADES = ['A', 'B', 'C']
const DISPO_SEGMENTS = ['Boutique', 'Minimarket', 'Kiosque', 'Aboki', 'Pushcart', 'TableTop', 'Porridge']
// Valeurs enregistrées inchangées ; seuls les libellés affichés sont traduits.
const MT_SEGMENTS = [
  { value: 'Hypermarche', label: 'Hypermarché (grand format)' },
  { value: 'MoyenSuper', label: 'Supermarché moyen (catégorie B)' },
  { value: 'PetitSuper', label: 'Petit supermarché (catégorie C)' },
]
const VISI_SEGMENTS = [
  { value: 'boutique', label: 'Boutique' },
  { value: 'superette', label: 'Superette' },
  { value: 'mt', label: 'Supermarchés (MT)' },
  { value: 'table_top', label: 'Table-top' },
  { value: 'pushcart', label: 'Pushcart' },
  { value: 'porridge', label: 'Porridge' },
  { value: 'kiosque_aboki', label: 'Kiosque et aboki' },
]
const NIVEAUX = [
  { value: 'flagship', label: 'Flagship' },
  { value: 'vip', label: 'VIP' },
  { value: 'core', label: 'Core' },
  { value: 'basic', label: 'Basic' },
]
const PILIERS = [{ value: 'visibilite', label: 'Visibilité' }, { value: 'promotion', label: 'Promotion' }]
const EMPLACEMENTS = [
  { value: 'exterieure', label: 'Extérieur' },
  { value: 'interieure', label: 'Intérieur' },
  { value: 'promotion', label: 'Promotion' },
]
const ROLES = [
  { value: 'phare', label: 'Phare' },
  { value: 'soutien', label: 'Soutien' },
  { value: 'croissance', label: 'Croissance' },
  { value: 'nouveaute', label: 'Nouveauté' },
  { value: 'a_retirer', label: 'À retirer' },
]
const CANAUX_OPTS = CANAUX.map(v => ({ value: v, label: v === 'MT' ? 'Supermarchés (MT)' : 'Boutiques (GT)' }))
/** Libellé affiché d'une valeur enregistrée (liste de couples valeur / libellé). */
const libelleDe = (liste: { value: string, label: string }[], v: string | null | undefined) =>
  (v == null || v === '' ? '—' : liste.find(o => o.value === v)?.label || v)
const libelleCanal = (v: string | null | undefined) => libelleDe(CANAUX_OPTS, v)

// -- Data store ------------------------------------------------------------
const store = reactive<Record<string, any[]>>({})
const loading = ref(true)
const error = ref<string | null>(null)

// Lookup maps (FK resolution + select options) rebuilt after every fetch.
const byKey = (id: string, key: string) => {
  const m = new Map<any, any>()
  for (const r of store[id] || []) m.set(r[key], r)
  return m
}
const maps = reactive<Record<string, Map<any, any>>>({})
function rebuildMaps() {
  maps.region = byKey('region', 'code')
  maps.sous_region = byKey('sous_region', 'code')
  maps.territoire_code = byKey('territoire', 'code')
  maps.territoire_id = byKey('territoire', 'id')
  maps.zone_id = byKey('zone', 'id')
  maps.distributeur_id = byKey('distributeur', 'id')
  maps.categorie_pdv = byKey('categorie_pdv', 'id')
  maps.type_pdv = byKey('type_pdv', 'id')
  maps.categorie_produit = byKey('categorie_produit', 'id')
  maps.reference_produit = byKey('reference_produit', 'id')
  maps.marque_concurrente = byKey('marque_concurrente', 'id')
  maps.element_visibilite = byKey('element_visibilite', 'id')
  maps.zoneDistrib = new Map((store.zone_distributeur || []).map((r: any) => [r.zone_id, r.distributeur_id]))
  maps.quartierCount = (store.quartier || []).reduce((m: Map<any, number>, q: any) => m.set(q.zone_id, (m.get(q.zone_id) || 0) + 1), new Map())
  maps.ssf_id = byKey('ssf', 'id')
  maps.ssfQuartierCount = (store.ssf_quartier || []).reduce((m: Map<any, number>, q: any) => m.set(q.ssf_id, (m.get(q.ssf_id) || 0) + 1), new Map())
  maps.parametreTous = new Map((store.parametre_app || []).filter((r: any) => r.portee === 'tous').map((r: any) => [r.cle, r]))
}

// Couples zone / quartier tels qu'écrits dans les PDV (v_quartiers_pdv, plus
// de 1 000 lignes : lecture paginée à part, pour le choix des sous-zones SSF).
const quartiersPdv = ref<{ zone: string, quartier: string, nb_pdv: number }[]>([])
async function chargerQuartiersPdv() {
  try {
    quartiersPdv.value = await fetchAllRows<any>((from, to) => table('v_quartiers_pdv')
      .select('zone, quartier, nb_pdv').order('zone').order('quartier').range(from, to))
  }
  catch { quartiersPdv.value = [] }
}

// Texte comparable : majuscules, sans accents ni ponctuation (comme les imports).
const normaliser = (t: string) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase().replace(/[’']/g, ' ').replace(/[^A-Z0-9& ]/g, ' ').replace(/\s+/g, ' ').trim()
const codeDepuisLibelle = (t: string) => normaliser(t).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

// Option builders ----------------------------------------------------------
const opt = <T,>(rows: T[], value: (r: T) => any, label: (r: T) => string) =>
  rows.map(r => ({ value: value(r), label: label(r) }))
const JOURS_SEMAINE: Record<number, string> = { 0: 'Dimanche', 1: 'Lundi', 2: 'Mardi', 3: 'Mercredi', 4: 'Jeudi', 5: 'Vendredi', 6: 'Samedi' }
const CANAUX_ATOM = ['Superette', 'Boutique', 'Aboki & Kiosque', 'Pushcart', 'Porridge']
const regionOpts = () => opt(store.region || [], r => r.code, r => `${r.nom_affichage || r.nom} · ${r.code}`)
const sousRegionOpts = () => opt(store.sous_region || [], r => r.code, r => `${r.nom_affichage || r.nom} · ${r.code}`)
const territoireOpts = () => opt(store.territoire || [], r => r.code, r => `${r.nom} · ${r.code}`)
const territoireIdOpts = () => opt(store.territoire || [], r => r.id, r => `${r.nom} · ${r.code}`)
const distributeurIdOpts = () => opt(store.distributeur || [], r => r.id, r => r.nom)
const zoneIdOpts = () => opt(store.zone || [], r => r.id, r => `${r.code} · ${r.nom} · ${maps.territoire_code?.get(r.territoire_code)?.nom || r.territoire_code}`)
const categoriePdvOpts = () => opt(store.categorie_pdv || [], r => r.id, r => `${r.nom}${r.canal ? ' · ' + r.canal : ''}`)
const typePdvOpts = () => opt(store.type_pdv || [], r => r.id, r => r.nom)
const categorieProduitOpts = () => opt(store.categorie_produit || [], r => r.id, r => `${r.nom} (${r.code})`)
const referenceOpts = () => opt(store.reference_produit || [], r => r.id, r => `${r.nom} · ${catCodeOf(r.categorie_produit_id)}`)
const elementVisOpts = () => opt(store.element_visibilite || [], r => r.id, r => `${r.nom} · ${r.segment} · ${r.pilier}`)
const marqueConcurrenteOpts = () => opt(store.marque_concurrente || [], r => r.id, r => `${r.nom} · ${String(r.famille || '').toUpperCase()}`)
const marqueNomOf = (id: string) => { const m = maps.marque_concurrente?.get(id); return m ? `${m.nom} (${String(m.famille || '').toUpperCase()})` : '—' }
const marqueCodeOf = (id: string) => maps.marque_concurrente?.get(id)?.code || ''

const catCodeOf = (id: number) => maps.categorie_produit?.get(id)?.code || '—'
const refNameOf = (id: number) => maps.reference_produit?.get(id)?.nom || `#${id}`
const typePdvNameOf = (id: number) => maps.type_pdv?.get(id)?.nom || `#${id}`
const territoireNameOf = (id: number) => maps.territoire_id?.get(id)?.nom || `#${id}`
const distributeurNameOf = (id: number) => maps.distributeur_id?.get(id)?.nom || `#${id}`
// Une area (`zone`) n'est plus rendue via son `nom` (bloc de quartiers collés) :
// on l'affiche par code + territoire, et les quartiers vivent dans leur propre
// référentiel « Quartiers ». zoneNameOf reste pour le picker (options).
const zoneOf = (id: number) => maps.zone_id?.get(id)
const zoneCodeOf = (id: number) => { const z = zoneOf(id); return z ? `${z.code} · ${z.nom}` : `#${id}` }
const zoneTerrLabelOf = (id: number) => { const z = zoneOf(id); return z ? (maps.territoire_code?.get(z.territoire_code)?.nom || z.territoire_code) : '—' }
const zoneDistribOf = (id: number) => { const did = maps.zoneDistrib?.get(id); return did ? distributeurNameOf(did) : '—' }
const quartierCountOf = (id: number) => maps.quartierCount?.get(id) || 0
const elementVisNameOf = (id: number) => { const e = maps.element_visibilite?.get(id); return e ? `${e.nom} (${e.segment})` : `#${id}` }
const ssfNomOf = (id: number) => maps.ssf_id?.get(id)?.nom || `#${id}`
const ssfQuartierCountOf = (id: number) => maps.ssfQuartierCount?.get(id) || 0
const ssfOpts = () => opt((store.ssf || []).filter((r: any) => r.actif !== false), r => r.id, r => `${r.nom}${r.distributeur_id ? ' · ' + distributeurNameOf(r.distributeur_id) : ''}`)
const quartierPdvOpts = () => quartiersPdv.value.map(q => ({ value: `${q.zone}|${q.quartier}`, label: `${q.zone} › ${q.quartier} (${q.nb_pdv})` }))
const ORIGINES_SOUS_ZONE: Record<string, { label: string, color: string }> = {
  derive: { label: 'Déduite des visites', color: 'amber' },
  client: { label: 'Fichier client', color: 'green' },
  admin: { label: 'Saisie manuelle', color: 'blue' },
}
const origineSousZone = (source?: string) => (source?.startsWith('derive-') ? ORIGINES_SOUS_ZONE.derive
  : source?.startsWith('client-') ? ORIGINES_SOUS_ZONE.client : ORIGINES_SOUS_ZONE.admin)
const TYPES_ALIAS = [
  { value: 'merchandiser', label: 'Merchandiser (relié à l’e-mail du compte)' },
  { value: 'distributeur', label: 'Distributeur (relié au nom dans la liste des distributeurs)' },
  { value: 'ssf', label: 'Vendeur du distributeur, SSF (relié au nom dans la liste des SSF)' },
  { value: 'quartier', label: 'Point de visite (relié aux quartiers des PDV)' },
  { value: 'commercial', label: 'Commercial (relié à l’e-mail du compte)' },
]
const TYPES_ALIAS_COURTS: Record<string, string> = {
  merchandiser: 'Merchandiser', distributeur: 'Distributeur', ssf: 'Vendeur (SSF)', quartier: 'Point de visite', commercial: 'Commercial',
}
const MODES_ALIAS = [
  { value: 'exact', label: 'Texte exact' },
  { value: 'commence', label: 'Commence par' },
  { value: 'contient', label: 'Contient' },
]
// Portée d'un paramètre : tous, ou les comptes d'une agence (table agence).
const PORTEES = () => [
  { value: 'tous', label: 'Tous les utilisateurs' },
  ...(store.agence?.length ? store.agence : AGENCES_DEFAUT).map((a: any) => ({ value: a.code, label: `${a.nom} uniquement` })),
]
const libellePortee = (p: string) => PORTEES().find(x => x.value === p)?.label || p
// Comptes (merchandisers du routing mensuel, commerciaux des SSF).
const utilisateurs = ref<any[]>([])
const LIBELLES_ROLES: Record<string, string> = {
  admin: 'Administrateur', superviseur: 'Superviseur', commercial: 'Commercial', merchandiser: 'Merchandiser', agence: 'Agence',
}
const nomUtilisateur = (id: string | null) => (id ? utilisateurs.value.find(u => u.id === id)?.nom || 'Compte introuvable' : 'Aucun')
const merchandiserOpts = () => utilisateurs.value.filter(u => u.role === 'merchandiser' && u.is_active !== false)
  .map(u => ({ value: u.id, label: `${u.nom} · ${u.email}` }))
const commercialOpts = () => utilisateurs.value.filter(u => ['commercial', 'admin'].includes(u.role) && u.is_active !== false)
  .map(u => ({ value: u.id, label: `${u.nom}${u.role === 'admin' ? ' (administrateur)' : ''}` }))
const JOURS_OPTS = [1, 2, 3, 4, 5, 6, 0].map(j => ({ value: j, label: JOURS_SEMAINE[j] }))
const DIRECTION_OPTS = [{ value: '', label: 'Toutes' }, ...DIRECTIONS.map(d => ({ value: d.value, label: d.label }))]
const libelleGrille = (g: string) => (g === 'mt' ? 'Supermarchés (MT)' : 'Boutiques (GT)')
const ORIGINES_BINOME = (source?: string) => (source?.startsWith('client-') ? { label: 'Fichier agence', color: 'green' }
  : source === 'regle-existante' ? { label: 'Règle existante', color: 'amber' } : { label: 'Saisie manuelle', color: 'blue' })
const valeurParametre = (r: any) => (r.valeur == null ? 'Non défini' : `${r.valeur} ${r.unite || ''}`.trim())
const bornesParametre = (r: any) => (r.min == null && r.max == null ? '—' : `${r.min ?? '…'} → ${r.max ?? '…'} ${r.unite || ''}`.trim())

const tierColor = (v: string) => v === 'MT' ? 'purple' : 'blue'

// -- Référentiel definitions ----------------------------------------------
interface Col { label: string; cell: (r: any) => any; align?: 'c'; kind?: 'badge' | 'bool' | 'mono' | 'num'; color?: (r: any) => string; muted?: boolean }
interface Field { key: string; label: string; type: 'text' | 'num' | 'select' | 'bool'; opts?: () => any[]; required?: boolean; lockEdit?: boolean; step?: number; min?: number; max?: number; hint?: string }
interface Def {
  id: string; section: string; label: string; table: string; select: string
  order?: (q: any) => any
  /** Référentiel sans suppression : le code est structurel dans les visites, on désactive. */
  noDelete?: boolean
  /** Consultation seule : ni ajout ni modification (données écrites par l'app). */
  lectureSeule?: boolean
  /** Chargée (menus des autres listes) mais modifiée ailleurs : Paramètres › Standards ou › Versions de l'app. */
  ailleurs?: string
  columns: Col[]
  fields: Field[]
  blank: () => any
  fill: (row: any) => any
  rowKey: (row: any) => string
  search: (row: any) => string
  save: (form: any, editing: boolean) => Promise<{ error: any }>
  del: (row: any) => Promise<{ error: any }>
  valid: (f: any) => boolean
  /** Texte d'aide affiché sous la table. */
  aide?: string
}
/** Écran dédié (grille, actions) affiché à la place de la table générique. */
interface Vue { id: string, section: string, label: string, vue: true }

const defs: Def[] = [
  // ===== GÉOGRAPHIE =====
  {
    id: 'region', section: 'geo', label: 'Régions', table: 'region',
    select: 'id, code, nom, nom_affichage, pays_code', order: q => q.order('nom'),
    columns: [
      { label: 'Code', cell: r => r.code, kind: 'mono' },
      { label: 'Nom', cell: r => r.nom },
      { label: 'Affichage', cell: r => r.nom_affichage || '—', muted: true },
      { label: 'Pays', cell: r => r.pays_code || '—', muted: true },
    ],
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true, lockEdit: true },
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'nom_affichage', label: 'Nom affiché', type: 'text' },
      { key: 'pays_code', label: 'Code pays', type: 'text' },
    ],
    blank: () => ({ code: '', nom: '', nom_affichage: '', pays_code: '' }),
    fill: r => ({ ...r }),
    rowKey: r => r.code, search: r => `${r.code} ${r.nom} ${r.nom_affichage}`.toLowerCase(),
    valid: f => !!f.code && !!f.nom,
    save: (f, e) => e
      ? supabase.from('region').update({ nom: f.nom, nom_affichage: f.nom_affichage || null, pays_code: f.pays_code || null }).eq('code', f.code)
      : supabase.from('region').insert({ code: f.code, nom: f.nom, nom_affichage: f.nom_affichage || null, pays_code: f.pays_code || null }),
    del: r => supabase.from('region').delete().eq('code', r.code),
  },
  {
    id: 'sous_region', section: 'geo', label: 'Sous-régions', table: 'sous_region',
    select: 'id, code, nom, nom_affichage, region_code', order: q => q.order('nom'),
    columns: [
      { label: 'Code', cell: r => r.code, kind: 'mono' },
      { label: 'Nom', cell: r => r.nom },
      { label: 'Affichage', cell: r => r.nom_affichage || '—', muted: true },
      { label: 'Région', cell: r => maps.region?.get(r.region_code)?.nom || r.region_code || '—', muted: true },
    ],
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true, lockEdit: true },
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'nom_affichage', label: 'Nom affiché', type: 'text' },
      { key: 'region_code', label: 'Région', type: 'select', opts: regionOpts, required: true },
    ],
    blank: () => ({ code: '', nom: '', nom_affichage: '', region_code: '' }),
    fill: r => ({ ...r }),
    rowKey: r => r.code, search: r => `${r.code} ${r.nom} ${r.nom_affichage}`.toLowerCase(),
    valid: f => !!f.code && !!f.nom && !!f.region_code,
    save: (f, e) => e
      ? supabase.from('sous_region').update({ nom: f.nom, nom_affichage: f.nom_affichage || null, region_code: f.region_code }).eq('code', f.code)
      : supabase.from('sous_region').insert({ code: f.code, nom: f.nom, nom_affichage: f.nom_affichage || null, region_code: f.region_code }),
    del: r => supabase.from('sous_region').delete().eq('code', r.code),
  },
  {
    id: 'territoire', section: 'geo', label: 'Territoires', table: 'territoire',
    // Archivés (découpage d'avant le 28/10) masqués.
    select: 'id, code, nom, sous_region_code', order: q => q.eq('actif', true).order('nom'),
    columns: [
      { label: 'Code', cell: r => r.code, kind: 'mono' },
      { label: 'Nom', cell: r => r.nom },
      { label: 'Sous-région', cell: r => maps.sous_region?.get(r.sous_region_code)?.nom || r.sous_region_code || '—', muted: true },
    ],
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true, lockEdit: true },
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'sous_region_code', label: 'Sous-région', type: 'select', opts: sousRegionOpts, required: true },
    ],
    blank: () => ({ code: '', nom: '', sous_region_code: '' }),
    fill: r => ({ ...r }),
    rowKey: r => r.code, search: r => `${r.code} ${r.nom}`.toLowerCase(),
    valid: f => !!f.code && !!f.nom && !!f.sous_region_code,
    save: (f, e) => e
      ? supabase.from('territoire').update({ nom: f.nom, sous_region_code: f.sous_region_code }).eq('code', f.code)
      : supabase.from('territoire').insert({ code: f.code, nom: f.nom, sous_region_code: f.sous_region_code }),
    del: r => supabase.from('territoire').delete().eq('code', r.code),
  },
  {
    id: 'zone', section: 'geo', label: 'Zones commerciales (areas)', table: 'zone',
    select: 'id, code, nom, territoire_code', order: q => q.eq('actif', true).order('territoire_code').order('code'),
    columns: [
      { label: 'Code de la zone', cell: r => r.code || '—', kind: 'mono' },
      { label: 'Nom', cell: r => r.nom },
      { label: 'Territoire', cell: r => maps.territoire_code?.get(r.territoire_code)?.nom || r.territoire_code, muted: true },
      { label: 'Distributeur', cell: r => zoneDistribOf(r.id), muted: true },
      { label: 'Quartiers', cell: r => quartierCountOf(r.id), align: 'c', kind: 'num' },
    ],
    fields: [
      { key: 'code', label: 'Code de la zone', type: 'text', required: true },
      { key: 'nom', label: 'Nom de la zone', type: 'text', hint: 'Tel qu\'il figure dans le découpage sectoriel. Les quartiers se gèrent dans la liste « Quartiers ».' },
      { key: 'territoire_code', label: 'Territoire', type: 'select', opts: territoireOpts, required: true },
    ],
    blank: () => ({ code: '', nom: '', territoire_code: '' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.code} ${r.nom} ${maps.territoire_code?.get(r.territoire_code)?.nom || r.territoire_code}`.toLowerCase(),
    valid: f => !!f.code && !!f.territoire_code,
    save: (f, e) => e
      ? supabase.from('zone').update({ code: f.code || null, nom: f.nom || f.code, territoire_code: f.territoire_code }).eq('id', f.id)
      : supabase.from('zone').insert({ code: f.code || null, nom: f.nom || f.code, territoire_code: f.territoire_code }),
    del: r => supabase.from('zone').delete().eq('id', r.id),
  },
  {
    id: 'quartier', section: 'geo', label: 'Quartiers', table: 'quartier',
    // Quartiers des zones archivées masqués avec elles.
    select: 'id, zone_id, nom, ordre, zone!inner(actif)', order: q => q.eq('zone.actif', true).order('zone_id').order('ordre'),
    columns: [
      { label: 'Territoire', cell: r => zoneTerrLabelOf(r.zone_id), muted: true },
      { label: 'Zone commerciale', cell: r => zoneCodeOf(r.zone_id), kind: 'mono' },
      { label: 'Quartier', cell: r => r.nom },
      { label: 'Distributeur', cell: r => zoneDistribOf(r.zone_id), muted: true },
    ],
    fields: [
      { key: 'zone_id', label: 'Zone commerciale', type: 'select', opts: zoneIdOpts, required: true, lockEdit: true },
      { key: 'nom', label: 'Quartier', type: 'text', required: true },
      { key: 'ordre', label: 'Ordre', type: 'num', min: 1 },
    ],
    blank: () => ({ zone_id: null, nom: '', ordre: 1 }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${zoneCodeOf(r.zone_id)} ${r.nom} ${zoneTerrLabelOf(r.zone_id)}`.toLowerCase(),
    valid: f => !!f.zone_id && !!f.nom,
    save: (f, e) => e
      ? supabase.from('quartier').update({ nom: f.nom, ordre: f.ordre ?? 1 }).eq('id', f.id)
      : supabase.from('quartier').insert({ zone_id: f.zone_id, nom: f.nom, ordre: f.ordre ?? 1 }),
    del: r => supabase.from('quartier').delete().eq('id', r.id),
  },
  {
    id: 'territoire_alias', section: 'geo', label: 'Alias de territoire', table: 'territoire_alias',
    select: 'alias, territoire_code, created_at', order: q => q.order('alias'),
    columns: [
      { label: 'Libellé hors référentiel', cell: r => r.alias, kind: 'mono' },
      { label: 'Territoire réel', cell: r => maps.territoire_code?.get(r.territoire_code)?.nom || r.territoire_code },
      { label: 'Code', cell: r => r.territoire_code, muted: true },
    ],
    fields: [
      { key: 'alias', label: 'Libellé hors référentiel', type: 'text', required: true, lockEdit: true, hint: 'Tel qu\'il est écrit sur les PDV ou les comptes, ex. MARCORY TREICHVILLE.' },
      { key: 'territoire_code', label: 'Territoire réel', type: 'select', opts: territoireOpts, required: true },
    ],
    blank: () => ({ alias: '', territoire_code: '' }),
    fill: r => ({ ...r }),
    rowKey: r => r.alias, search: r => `${r.alias} ${r.territoire_code} ${maps.territoire_code?.get(r.territoire_code)?.nom || ''}`.toLowerCase(),
    valid: f => !!f.alias?.trim() && !!f.territoire_code,
    save: (f, e) => e
      ? supabase.from('territoire_alias').update({ territoire_code: f.territoire_code }).eq('alias', f.alias)
      : supabase.from('territoire_alias').insert({ alias: f.alias.trim().toUpperCase(), territoire_code: f.territoire_code }),
    del: r => supabase.from('territoire_alias').delete().eq('alias', r.alias),
  },
  // ===== DISTRIBUTION =====
  {
    id: 'distributeur', section: 'distrib', label: 'Distributeurs', table: 'distributeur',
    select: 'id, nom, national', order: q => q.order('nom'),
    columns: [
      { label: 'Distributeur', cell: r => r.nom },
      { label: 'Couverture', cell: r => r.national ? 'National' : 'Local', align: 'c', kind: 'badge', color: r => r.national ? 'purple' : 'blue' },
    ],
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true, hint: 'Renommer met aussi à jour les PDV et les règles de tournée qui portent l’ancien nom ; l’ancien nom reste reconnu dans les imports.' },
      { key: 'national', label: 'Couverture nationale', type: 'bool' },
    ],
    blank: () => ({ nom: '', national: false }),
    fill: r => ({ ...r, nomInitial: r.nom }),
    rowKey: r => String(r.id), search: r => r.nom.toLowerCase(),
    valid: f => !!f.nom,
    save: async (f, e) => {
      if (!e) return await table('distributeur').insert({ nom: f.nom.trim(), national: !!f.national })
      if (f.nom.trim() !== f.nomInitial) {
        const { error } = await (supabase.rpc as any)('renommer_distributeur', { p_id: f.id, p_nom: f.nom.trim() })
        if (error) return { error }
      }
      return await table('distributeur').update({ national: !!f.national }).eq('id', f.id)
    },
    del: r => supabase.from('distributeur').delete().eq('id', r.id),
  },
  {
    id: 'territoire_distributeur', section: 'distrib', label: 'Territoires des distributeurs', table: 'territoire_distributeur',
    select: 'territoire_id, distributeur_id, territoire!inner(actif)', order: q => q.eq('territoire.actif', true),
    columns: [
      { label: 'Territoire', cell: r => territoireNameOf(r.territoire_id) },
      { label: 'Distributeur', cell: r => distributeurNameOf(r.distributeur_id) },
    ],
    fields: [
      { key: 'territoire_id', label: 'Territoire', type: 'select', opts: territoireIdOpts, required: true, lockEdit: true },
      { key: 'distributeur_id', label: 'Distributeur', type: 'select', opts: distributeurIdOpts, required: true, lockEdit: true },
    ],
    blank: () => ({ territoire_id: null, distributeur_id: null }),
    fill: r => ({ ...r }),
    rowKey: r => `${r.territoire_id}-${r.distributeur_id}`,
    search: r => `${territoireNameOf(r.territoire_id)} ${distributeurNameOf(r.distributeur_id)}`.toLowerCase(),
    valid: f => !!f.territoire_id && !!f.distributeur_id,
    save: (f, _e) => supabase.from('territoire_distributeur').upsert({ territoire_id: f.territoire_id, distributeur_id: f.distributeur_id }, { onConflict: 'territoire_id,distributeur_id' }),
    del: r => supabase.from('territoire_distributeur').delete().eq('territoire_id', r.territoire_id).eq('distributeur_id', r.distributeur_id),
  },
  {
    id: 'zone_distributeur', section: 'distrib', label: 'Zones des distributeurs', table: 'zone_distributeur',
    select: 'zone_id, distributeur_id, zone!inner(actif)', order: q => q.eq('zone.actif', true),
    columns: [
      { label: 'Zone commerciale', cell: r => zoneCodeOf(r.zone_id), kind: 'mono' },
      { label: 'Territoire', cell: r => zoneTerrLabelOf(r.zone_id), muted: true },
      { label: 'Distributeur', cell: r => distributeurNameOf(r.distributeur_id) },
    ],
    fields: [
      { key: 'zone_id', label: 'Zone commerciale', type: 'select', opts: zoneIdOpts, required: true, lockEdit: true },
      { key: 'distributeur_id', label: 'Distributeur', type: 'select', opts: distributeurIdOpts, required: true, lockEdit: true },
    ],
    blank: () => ({ zone_id: null, distributeur_id: null }),
    fill: r => ({ ...r }),
    rowKey: r => `${r.zone_id}-${r.distributeur_id}`,
    search: r => `${zoneCodeOf(r.zone_id)} ${zoneTerrLabelOf(r.zone_id)} ${distributeurNameOf(r.distributeur_id)}`.toLowerCase(),
    valid: f => !!f.zone_id && !!f.distributeur_id,
    save: (f, _e) => supabase.from('zone_distributeur').upsert({ zone_id: f.zone_id, distributeur_id: f.distributeur_id }, { onConflict: 'zone_id,distributeur_id' }),
    del: r => supabase.from('zone_distributeur').delete().eq('zone_id', r.zone_id).eq('distributeur_id', r.distributeur_id),
  },
  // ===== POINTS DE VENTE =====
  {
    id: 'categorie_pdv', section: 'pdv', label: 'Catégories de PDV', table: 'categorie_pdv',
    select: 'id, nom, nom_fr, canal', order: q => q.order('nom'),
    columns: [
      { label: 'Catégorie (niveau 3)', cell: r => r.nom },
      { label: 'Libellé affiché', cell: r => r.nom_fr || '—', muted: true },
      { label: 'Canal', cell: r => libelleCanal(r.canal), align: 'c', kind: 'badge', color: r => tierColor(r.canal) },
    ],
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'nom_fr', label: 'Libellé affiché (français)', type: 'text', hint: 'Montré dans l’application et le back-office à la place du nom de référence.' },
      { key: 'canal', label: 'Canal', type: 'select', opts: () => CANAUX_OPTS, required: true },
    ],
    blank: () => ({ nom: '', nom_fr: '', canal: 'GT' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.nom} ${r.nom_fr || ''}`.toLowerCase(),
    valid: f => !!f.nom && !!f.canal,
    save: (f, e) => e
      ? supabase.from('categorie_pdv').update({ nom: f.nom, nom_fr: f.nom_fr || null, canal: f.canal }).eq('id', f.id)
      : supabase.from('categorie_pdv').insert({ nom: f.nom, nom_fr: f.nom_fr || null, canal: f.canal }),
    del: r => supabase.from('categorie_pdv').delete().eq('id', r.id),
  },
  {
    id: 'type_pdv', section: 'pdv', label: 'Types de PDV', table: 'type_pdv',
    select: 'id, nom, nom_fr, categorie_pdv_id', order: q => q.order('nom'),
    columns: [
      { label: 'Type (niveau 4)', cell: r => r.nom },
      { label: 'Libellé affiché', cell: r => r.nom_fr || '—', muted: true },
      { label: 'Catégorie (niveau 3)', cell: r => maps.categorie_pdv?.get(r.categorie_pdv_id)?.nom || '—', muted: true },
      { label: 'Canal', cell: r => libelleCanal(maps.categorie_pdv?.get(r.categorie_pdv_id)?.canal), align: 'c', kind: 'badge', color: r => tierColor(maps.categorie_pdv?.get(r.categorie_pdv_id)?.canal) },
    ],
    fields: [
      { key: 'nom', label: 'Type', type: 'text', required: true },
      { key: 'nom_fr', label: 'Libellé affiché (français)', type: 'text', hint: 'Montré dans l’application et le back-office à la place du nom de référence.' },
      { key: 'categorie_pdv_id', label: 'Catégorie', type: 'select', opts: categoriePdvOpts, required: true },
    ],
    blank: () => ({ nom: '', nom_fr: '', categorie_pdv_id: null }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.nom} ${r.nom_fr || ''}`.toLowerCase(),
    valid: f => !!f.nom && !!f.categorie_pdv_id,
    save: (f, e) => e
      ? supabase.from('type_pdv').update({ nom: f.nom, nom_fr: f.nom_fr || null, categorie_pdv_id: f.categorie_pdv_id }).eq('id', f.id)
      : supabase.from('type_pdv').insert({ nom: f.nom, nom_fr: f.nom_fr || null, categorie_pdv_id: f.categorie_pdv_id }),
    del: r => supabase.from('type_pdv').delete().eq('id', r.id),
  },
  {
    id: 'frequence_visite', section: 'pdv', label: 'Fréquence de visite', table: 'frequence_visite',
    select: 'id, zone, type_pdv, jours', order: q => q.order('zone', { nullsFirst: true }).order('type_pdv', { nullsFirst: true }),
    columns: [
      { label: 'Territoire', cell: r => r.zone || 'Tous', muted: true },
      { label: 'Type de PDV', cell: r => r.type_pdv || 'Tous', muted: true },
      { label: 'Jours entre deux visites', cell: r => r.jours, align: 'c', kind: 'num' },
    ],
    fields: [
      { key: 'zone', label: 'Territoire', type: 'select', opts: () => [{ value: '', label: 'Tous les territoires' }, ...territoireOpts().map(o => ({ value: o.label.split(' · ')[0], label: o.label }))], lockEdit: true, hint: 'Vide : tous les territoires. Quand plusieurs lignes s’appliquent, la plus précise (territoire et type) l’emporte.' },
      { key: 'type_pdv', label: 'Type de PDV', type: 'select', opts: () => [{ value: '', label: 'Tous les types' }, ...typePdvOpts().map(o => ({ value: o.label, label: o.label }))], lockEdit: true },
      { key: 'jours', label: 'Jours entre deux visites', type: 'num', required: true, min: 1, hint: '7 pour une visite par semaine. Au-delà, le PDV passe « en retard » dans la synthèse par zone.' },
    ],
    blank: () => ({ zone: '', type_pdv: '', jours: 7 }),
    fill: r => ({ ...r, zone: r.zone || '', type_pdv: r.type_pdv || '' }),
    rowKey: r => String(r.id), search: r => `${r.zone || 'tous'} ${r.type_pdv || 'tous'} ${r.jours}`.toLowerCase(),
    valid: f => typeof f.jours === 'number' && f.jours >= 1,
    save: (f, e) => e
      ? supabase.from('frequence_visite').update({ jours: f.jours }).eq('id', f.id)
      : supabase.from('frequence_visite').insert({ zone: f.zone || null, type_pdv: f.type_pdv || null, jours: f.jours }),
    // La ligne par défaut (tous / tous) n'est pas supprimable : sans elle, plus
    // aucun PDV n'a de fréquence et la fraîcheur devient incalculable.
    del: async (r) => (!r.zone && !r.type_pdv)
      ? { error: new Error('La fréquence par défaut ne peut pas être supprimée : modifiez sa valeur.') }
      : supabase.from('frequence_visite').delete().eq('id', r.id),
  },
  {
    // Une seule ligne, jamais supprimable et jamais créée à la main : seule sa
    // valeur se modifie. Sans elle, fenetre_suivi_mois() retomberait sur 12 —
    // les RPC continueraient de répondre, mais le réglage serait invisible.
    id: 'parametre_suivi', section: 'pdv', label: 'Fenêtre de suivi', table: 'parametre_suivi',
    select: 'cle, valeur, libelle, aide', order: q => q.order('cle'), noDelete: true,
    columns: [
      { label: 'Paramètre', cell: r => r.libelle },
      { label: 'Valeur (mois)', cell: r => r.valeur, align: 'c', kind: 'num' },
      { label: 'Effet', cell: r => r.aide, muted: true },
    ],
    fields: [
      { key: 'valeur', label: 'Fenêtre de suivi (mois)', type: 'num', required: true, min: 1, hint: 'Un PDV visité au moins une fois dans cette fenêtre compte dans les alertes. Au-delà, il bascule dans « à prospecter » sur la synthèse par zone.' },
    ],
    blank: () => ({ cle: 'fenetre_suivi_mois', valeur: 12 }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.cle), search: r => `${r.libelle} ${r.valeur}`.toLowerCase(),
    valid: f => typeof f.valeur === 'number' && f.valeur >= 1,
    save: (f, e) => e
      ? supabase.from('parametre_suivi').update({ valeur: f.valeur }).eq('cle', f.cle)
      : supabase.from('parametre_suivi').insert({ cle: f.cle, valeur: f.valeur, libelle: 'Fenêtre de suivi (mois)' }),
    del: async () => ({ error: new Error('Ce paramètre ne se supprime pas : modifiez sa valeur.') }),
  },
  {
    id: 'parametre_app', section: 'app', label: 'Paramètres terrain', table: 'parametre_app',
    select: 'cle, portee, valeur, libelle, description, unite, min, max, ordre', order: q => q.order('ordre').order('portee'),
    aide: 'Lus par l’application à son lancement et à chaque retour au premier plan (version 1.0.12 et suivantes). Une valeur propre à une agence (Atom BTL, FrieslandCampina…) prime sur « Tous » pour ses utilisateurs.',
    columns: [
      { label: 'Paramètre', cell: r => r.libelle },
      { label: 'Portée', cell: r => libellePortee(r.portee), kind: 'badge', color: r => (r.portee === 'tous' ? 'gray' : r.portee === 'friesland' ? 'blue' : 'purple') },
      { label: 'Valeur', cell: r => valeurParametre(r), align: 'c', kind: 'num' },
      { label: 'Bornes', cell: r => bornesParametre(r), align: 'c', muted: true },
      { label: 'Effet', cell: r => r.description, muted: true },
    ],
    fields: [
      { key: 'cle', label: 'Paramètre', type: 'select', opts: () => [...(maps.parametreTous?.values() || [])].map((r: any) => ({ value: r.cle, label: r.libelle })), required: true, lockEdit: true },
      { key: 'portee', label: 'Portée', type: 'select', opts: PORTEES, required: true, lockEdit: true },
      { key: 'valeur', label: 'Valeur', type: 'num', hint: 'Laissez vide pour ne rien imposer (pour l’objectif de visites : la taille de la tournée du jour).' },
    ],
    blank: () => ({ cle: null, portee: 'atom', valeur: null }),
    fill: r => ({ ...r }),
    rowKey: r => `${r.cle}|${r.portee}`, search: r => `${r.libelle} ${r.cle} ${r.portee}`.toLowerCase(),
    valid: (f) => {
      if (!f.cle || !f.portee) return false
      const base = maps.parametreTous?.get(f.cle) || f
      const v = f.valeur === '' || f.valeur == null ? null : Number(f.valeur)
      if (v == null) return true
      return Number.isFinite(v) && (base.min == null || v >= base.min) && (base.max == null || v <= base.max)
    },
    save: (f, e) => {
      const valeur = f.valeur === '' || f.valeur == null ? null : Number(f.valeur)
      if (e) return table('parametre_app').update({ valeur }).eq('cle', f.cle).eq('portee', f.portee)
      const base = maps.parametreTous?.get(f.cle) || {}
      return table('parametre_app').insert({
        cle: f.cle, portee: f.portee, valeur,
        libelle: `${base.libelle || f.cle} (${libellePortee(f.portee)})`,
        description: base.description || null, unite: base.unite || null, min: base.min ?? null, max: base.max ?? null,
        ordre: (base.ordre ?? 100) + 1,
      })
    },
    del: async r => (r.portee === 'tous'
      ? { error: new Error('Valeur de référence : modifiez-la plutôt que de la supprimer.') }
      : await table('parametre_app').delete().eq('cle', r.cle).eq('portee', r.portee)),
  },
  {
    id: 'canal_atom_sous_categorie', section: 'app', label: 'Canal des quotas', table: 'canal_atom_sous_categorie',
    select: 'sous_categorie, canal', order: q => q.order('sous_categorie'),
    aide: 'Canal de la grille de quotas (merchandisers des agences) pour chaque sous-catégorie de PDV. « Hors quota » : jamais proposé dans les tournées par quotas. Une sous-catégorie absente suit la règle par défaut (Boutique, Superette, Kiosque…).',
    columns: [
      { label: 'Sous-catégorie PDV', cell: r => r.sous_categorie },
      { label: 'Canal des quotas', cell: r => r.canal || 'Hors quota', kind: 'badge', color: r => (r.canal ? 'purple' : 'gray') },
    ],
    fields: [
      { key: 'sous_categorie', label: 'Sous-catégorie PDV', type: 'text', required: true, lockEdit: true, hint: 'Texte exact de la sous-catégorie des PDV.' },
      { key: 'canal', label: 'Canal des quotas', type: 'select', opts: () => [...CANAUX_ATOM.map(c => ({ value: c, label: c })), { value: 'hors', label: 'Hors quota' }], required: true },
    ],
    blank: () => ({ sous_categorie: '', canal: 'Boutique' }),
    fill: r => ({ ...r, canal: r.canal || 'hors' }),
    rowKey: r => r.sous_categorie, search: r => `${r.sous_categorie} ${r.canal || 'hors quota'}`.toLowerCase(),
    valid: f => !!String(f.sous_categorie || '').trim() && !!f.canal,
    save: (f, e) => {
      const canal = f.canal === 'hors' ? null : f.canal
      return e
        ? table('canal_atom_sous_categorie').update({ canal, updated_at: new Date().toISOString() }).eq('sous_categorie', f.sous_categorie)
        : table('canal_atom_sous_categorie').insert({ sous_categorie: String(f.sous_categorie).trim(), canal })
    },
    del: r => table('canal_atom_sous_categorie').delete().eq('sous_categorie', r.sous_categorie),
  },
  {
    id: 'type_action_commerciale', section: 'app', label: 'Types d’action', table: 'type_action_commerciale',
    select: 'code, libelle, ordre, actif', order: q => q.order('ordre'),
    noDelete: true,
    aide: 'Actions qu’un commercial peut décider après une visite (Actions commerciales).',
    columns: [
      { label: 'Action', cell: r => r.libelle },
      { label: 'Code', cell: r => r.code, kind: 'mono', muted: true },
      { label: 'Ordre', cell: r => r.ordre, align: 'c', kind: 'num' },
      { label: 'Active', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'libelle', label: 'Libellé', type: 'text', required: true },
      { key: 'ordre', label: 'Ordre', type: 'num', min: 0 },
      { key: 'actif', label: 'Active', type: 'bool', hint: 'Désactivée : n’est plus proposée ; les actions déjà créées sont conservées.' },
    ],
    blank: () => ({ libelle: '', ordre: 100, actif: true }),
    fill: r => ({ ...r }),
    rowKey: r => r.code, search: r => `${r.libelle} ${r.code}`.toLowerCase(),
    valid: f => !!String(f.libelle || '').trim(),
    save: (f, e) => e
      ? table('type_action_commerciale').update({ libelle: f.libelle, ordre: f.ordre ?? 100, actif: f.actif !== false }).eq('code', f.code)
      : table('type_action_commerciale').insert({ code: codeDepuisLibelle(f.libelle), libelle: f.libelle, ordre: f.ordre ?? 100, actif: f.actif !== false }),
    del: async () => ({ error: new Error('Suppression désactivée : désactivez le type.') }),
  },
  {
    id: 'engin_vente', section: 'app', label: 'Engins de vente', table: 'engin_vente',
    select: 'code, libelle, ordre, actif', order: q => q.order('ordre'),
    noDelete: true,
    aide: 'Engins proposés dans le coaching terrain des vendeurs.',
    columns: [
      { label: 'Engin', cell: r => r.libelle },
      { label: 'Code', cell: r => r.code, kind: 'mono', muted: true },
      { label: 'Ordre', cell: r => r.ordre, align: 'c', kind: 'num' },
      { label: 'Actif', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'libelle', label: 'Libellé', type: 'text', required: true },
      { key: 'ordre', label: 'Ordre', type: 'num', min: 0 },
      { key: 'actif', label: 'Actif', type: 'bool' },
    ],
    blank: () => ({ libelle: '', ordre: 100, actif: true }),
    fill: r => ({ ...r }),
    rowKey: r => r.code, search: r => `${r.libelle} ${r.code}`.toLowerCase(),
    valid: f => !!String(f.libelle || '').trim(),
    save: (f, e) => e
      ? table('engin_vente').update({ libelle: f.libelle, ordre: f.ordre ?? 100, actif: f.actif !== false }).eq('code', f.code)
      : table('engin_vente').insert({ code: codeDepuisLibelle(f.libelle), libelle: f.libelle, ordre: f.ordre ?? 100, actif: f.actif !== false }),
    del: async () => ({ error: new Error('Suppression désactivée : désactivez l’engin.') }),
  },
  {
    id: 'coaching_objectif', section: 'app', label: 'Objectifs de coaching', table: 'coaching_objectif',
    select: 'code, libelle, description, type_coaching, ordre, actif', order: q => q.order('ordre').order('libelle'),
    noDelete: true,
    aide: 'Objectifs proposés dans le formulaire de coaching terrain (valeurs fournies par le client). Tant que la liste est vide, le champ n’apparaît pas dans l’application.',
    columns: [
      { label: 'Objectif', cell: r => r.libelle },
      { label: 'Code', cell: r => r.code, kind: 'mono', muted: true },
      { label: 'Coaching', cell: r => (r.type_coaching ? libelleGrille(r.type_coaching) : 'Boutiques et supermarchés'), kind: 'badge', color: r => (r.type_coaching === 'mt' ? 'purple' : 'blue') },
      { label: 'Actif', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'libelle', label: 'Libellé', type: 'text', required: true },
      { key: 'code', label: 'Code', type: 'text', lockEdit: true, hint: 'Laissez vide : il est déduit du libellé.' },
      { key: 'description', label: 'Description', type: 'text' },
      { key: 'type_coaching', label: 'Coaching', type: 'select', opts: () => [{ value: '', label: 'Boutiques et supermarchés (GT et MT)' }, { value: 'gt', label: 'Boutiques (GT), vendeurs' }, { value: 'mt', label: 'Supermarchés (MT), merchandisers' }] },
      { key: 'ordre', label: 'Ordre', type: 'num' },
      { key: 'actif', label: 'Actif', type: 'bool' },
    ],
    blank: () => ({ libelle: '', code: '', description: '', type_coaching: '', ordre: 100, actif: true }),
    fill: r => ({ ...r, type_coaching: r.type_coaching || '' }),
    rowKey: r => r.code, search: r => `${r.libelle} ${r.code}`.toLowerCase(),
    valid: f => !!String(f.libelle || '').trim(),
    save: (f, e) => {
      const rec = { libelle: String(f.libelle).trim(), description: f.description || null, type_coaching: f.type_coaching || null, ordre: Number(f.ordre) || 100, actif: f.actif !== false }
      return e
        ? table('coaching_objectif').update(rec).eq('code', f.code)
        : table('coaching_objectif').insert({ ...rec, code: String(f.code || '').trim() || codeDepuisLibelle(f.libelle).slice(0, 60) })
    },
    del: async () => ({ error: new Error('Suppression désactivée : désactivez l’objectif (les coachings passés le gardent).') }),
  },
  {
    id: 'coaching_critere', section: 'app', label: 'Grille de coaching, supermarchés (MT)', table: 'coaching_critere',
    select: 'id, grille, bloc, code, libelle, aide, ordre, actif', order: q => q.order('grille').order('bloc').order('ordre'),
    aide: 'Standards d’exécution en supermarché (part linéaire, visibilité…) évalués quand un commercial des supermarchés (MT) suit un merchandiser. À remplir avec la grille fournie par le client ; tant qu’elle est vide, ce coaching n’est pas proposé. La grille des boutiques (GT, vendeurs) reste celle de l’application.',
    columns: [
      { label: 'Grille', cell: r => libelleGrille(r.grille), kind: 'badge', color: r => (r.grille === 'mt' ? 'purple' : 'blue') },
      { label: 'Bloc', cell: r => r.bloc },
      { label: 'Critère', cell: r => r.libelle },
      { label: 'Code', cell: r => r.code, kind: 'mono', muted: true },
      { label: 'Ordre', cell: r => r.ordre, align: 'c', kind: 'num' },
      { label: 'Actif', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'grille', label: 'Grille', type: 'select', opts: () => [{ value: 'mt', label: 'Supermarchés (MT)' }], required: true, lockEdit: true },
      { key: 'bloc', label: 'Bloc', type: 'text', required: true, hint: 'Ex. Part linéaire, Visibilité, Promotion.' },
      { key: 'libelle', label: 'Critère', type: 'text', required: true },
      { key: 'code', label: 'Code', type: 'text', lockEdit: true, hint: 'Laissez vide : il est déduit du libellé.' },
      { key: 'aide', label: 'Aide', type: 'text' },
      { key: 'ordre', label: 'Ordre', type: 'num' },
      { key: 'actif', label: 'Actif', type: 'bool' },
    ],
    blank: () => ({ grille: 'mt', bloc: '', libelle: '', code: '', aide: '', ordre: 100, actif: true }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.bloc} ${r.libelle} ${r.code}`.toLowerCase(),
    valid: f => !!f.grille && !!String(f.bloc || '').trim() && !!String(f.libelle || '').trim(),
    save: (f, e) => {
      const rec = { bloc: String(f.bloc).trim(), libelle: String(f.libelle).trim(), aide: f.aide || null, ordre: Number(f.ordre) || 100, actif: f.actif !== false }
      return e
        ? table('coaching_critere').update(rec).eq('id', f.id)
        : table('coaching_critere').insert({ ...rec, grille: f.grille, code: String(f.code || '').trim() || codeDepuisLibelle(f.libelle).slice(0, 60) })
    },
    del: r => table('coaching_critere').delete().eq('id', r.id),
  },
  {
    // Mise à jour obligatoire de l'app mobile (migration 20260930091000,
    // plugins/version-app.client.ts). Une ligne par plateforme.
    id: 'version_app', ailleurs: "Paramètres › Versions de l'app", section: 'app', label: 'Version minimale', table: 'version_app',
    select: 'plateforme, version_code_min, version_nom_min, url_telechargement, message', order: q => q.order('plateforme'), noDelete: true,
    columns: [
      { label: 'Plateforme', cell: r => (r.plateforme === 'android' ? 'Android' : r.plateforme), kind: 'badge' },
      { label: 'Version minimale', cell: r => `${r.version_nom_min || 'Sans nom'} (numéro interne ${r.version_code_min})` },
      { label: 'Lien de téléchargement', cell: r => r.url_telechargement || '—', muted: true },
    ],
    fields: [
      { key: 'version_code_min', label: 'Numéro interne de la version minimale', type: 'num', required: true, min: 1, hint: 'En dessous, l’application est bloquée sur un écran de mise à jour. Chaque version a un numéro interne : 1.0.9 = 11, 1.0.10 = 13. Vérifiez d’abord les versions installées.' },
      { key: 'version_nom_min', label: 'Version affichée', type: 'text', hint: 'Le nom que voient les utilisateurs, ex. 1.0.10.' },
      { key: 'url_telechargement', label: 'Lien de téléchargement', type: 'text', hint: 'Lien stable de l’APK, rempli lors de la publication d’une version.' },
      { key: 'message', label: 'Message affiché', type: 'text' },
    ],
    blank: () => ({ plateforme: 'android', version_code_min: 11, version_nom_min: '1.0.9', url_telechargement: '', message: '' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.plateforme), search: r => `${r.plateforme} ${r.version_nom_min || ''}`.toLowerCase(),
    valid: f => typeof f.version_code_min === 'number' && f.version_code_min >= 1,
    save: (f, e) => {
      const valeurs = {
        version_code_min: f.version_code_min,
        version_nom_min: f.version_nom_min || null,
        url_telechargement: f.url_telechargement || null,
        message: f.message || null,
        updated_at: new Date().toISOString(),
      }
      return e
        ? supabase.from('version_app').update(valeurs).eq('plateforme', f.plateforme)
        : supabase.from('version_app').insert({ plateforme: f.plateforme || 'android', ...valeurs })
    },
    del: async () => ({ error: new Error('Ce paramètre ne se supprime pas : modifiez sa valeur.') }),
  },
  {
    // Lecture seule : version déclarée par l'app au lancement (version_installee).
    id: 'version_installee', ailleurs: "Paramètres › Versions de l'app", section: 'app', label: 'Versions installées', table: 'version_installee',
    select: 'user_id, plateforme, version_code, version_nom, vu_le, profil:user_id(nom, email, role)', order: q => q.order('vu_le', { ascending: false }), noDelete: true, lectureSeule: true,
    columns: [
      { label: 'Utilisateur', cell: r => r.profil?.nom || r.profil?.email || 'Compte sans nom' },
      { label: 'Rôle', cell: r => LIBELLES_ROLES[r.profil?.role] || r.profil?.role || '—', kind: 'badge' },
      { label: 'Version', cell: r => `${r.version_nom || 'Sans nom'} (${r.version_code})` },
      { label: 'Dernière ouverture', cell: r => r.vu_le ? new Date(r.vu_le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'Jamais', muted: true },
    ],
    fields: [],
    blank: () => ({}),
    fill: r => ({ ...r }),
    rowKey: r => String(r.user_id), search: r => `${r.profil?.nom || ''} ${r.profil?.email || ''} ${r.version_nom || ''}`.toLowerCase(),
    valid: () => false,
    save: async () => ({ error: new Error('Déclarée automatiquement par l’application.') }),
    del: async () => ({ error: new Error('Déclarée automatiquement par l’application.') }),
  },
  {
    id: 'segment_grade_type_pdv', ailleurs: "Paramètres › Standards Perfect Store", section: 'pdv', label: 'Segment et grade des types de PDV', table: 'segment_grade_type_pdv',
    select: 'type_pdv_id, segment, grade',
    columns: [
      { label: 'Type de PDV', cell: r => typePdvNameOf(r.type_pdv_id) },
      { label: 'Segment (disponibilité)', cell: r => r.segment, align: 'c', kind: 'badge' },
      { label: 'Grade', cell: r => r.grade, align: 'c', kind: 'badge' },
    ],
    fields: [
      { key: 'type_pdv_id', label: 'Type de PDV', type: 'select', opts: typePdvOpts, required: true, lockEdit: true },
      { key: 'segment', label: 'Segment (disponibilité)', type: 'select', opts: () => DISPO_SEGMENTS, required: true },
      { key: 'grade', label: 'Grade', type: 'select', opts: () => GRADES, required: true },
    ],
    blank: () => ({ type_pdv_id: null, segment: 'Boutique', grade: 'A' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.type_pdv_id), search: r => `${typePdvNameOf(r.type_pdv_id)} ${r.segment} ${r.grade}`.toLowerCase(),
    valid: f => !!f.type_pdv_id && !!f.segment && !!f.grade,
    save: (f, e) => e
      ? supabase.from('segment_grade_type_pdv').update({ segment: f.segment, grade: f.grade }).eq('type_pdv_id', f.type_pdv_id)
      : supabase.from('segment_grade_type_pdv').insert({ type_pdv_id: f.type_pdv_id, segment: f.segment, grade: f.grade }),
    del: r => supabase.from('segment_grade_type_pdv').delete().eq('type_pdv_id', r.type_pdv_id),
  },
  {
    id: 'segment_visibilite_type_pdv', ailleurs: "Paramètres › Standards Perfect Store", section: 'pdv', label: 'Segment de visibilité des types de PDV', table: 'segment_visibilite_type_pdv',
    select: 'type_pdv_id, segment',
    columns: [
      { label: 'Type de PDV', cell: r => typePdvNameOf(r.type_pdv_id) },
      { label: 'Segment (visibilité)', cell: r => libelleDe(VISI_SEGMENTS, r.segment), align: 'c', kind: 'badge' },
    ],
    fields: [
      { key: 'type_pdv_id', label: 'Type de PDV', type: 'select', opts: typePdvOpts, required: true, lockEdit: true },
      { key: 'segment', label: 'Segment (visibilité)', type: 'select', opts: () => VISI_SEGMENTS, required: true },
    ],
    blank: () => ({ type_pdv_id: null, segment: 'boutique' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.type_pdv_id), search: r => `${typePdvNameOf(r.type_pdv_id)} ${r.segment}`.toLowerCase(),
    valid: f => !!f.type_pdv_id && !!f.segment,
    save: (f, e) => e
      ? supabase.from('segment_visibilite_type_pdv').update({ segment: f.segment }).eq('type_pdv_id', f.type_pdv_id)
      : supabase.from('segment_visibilite_type_pdv').insert({ type_pdv_id: f.type_pdv_id, segment: f.segment }),
    del: r => supabase.from('segment_visibilite_type_pdv').delete().eq('type_pdv_id', r.type_pdv_id),
  },
  // ===== PRODUITS =====
  {
    id: 'categorie_produit', section: 'produit', label: 'Catégories produit', table: 'categorie_produit',
    select: 'id, code, nom', order: q => q.order('code'),
    columns: [
      { label: 'Code', cell: r => r.code, kind: 'mono' },
      { label: 'Nom', cell: r => r.nom },
    ],
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'nom', label: 'Nom', type: 'text', required: true },
    ],
    blank: () => ({ code: '', nom: '' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.code} ${r.nom}`.toLowerCase(),
    valid: f => !!f.code && !!f.nom,
    save: (f, e) => e
      ? supabase.from('categorie_produit').update({ code: f.code, nom: f.nom }).eq('id', f.id)
      : supabase.from('categorie_produit').insert({ code: f.code, nom: f.nom }),
    del: r => supabase.from('categorie_produit').delete().eq('id', r.id),
  },
  {
    id: 'reference_produit', section: 'produit', label: 'Références', table: 'reference_produit',
    select: 'id, nom, categorie_produit_id, role', order: q => q.order('nom'),
    columns: [
      { label: 'Référence', cell: r => r.nom },
      { label: 'Catégorie', cell: r => catCodeOf(r.categorie_produit_id), align: 'c', kind: 'badge' },
      { label: 'Rôle', cell: r => libelleDe(ROLES, r.role), align: 'c', kind: 'badge', color: r => r.role === 'phare' ? 'amber' : 'gray' },
    ],
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'categorie_produit_id', label: 'Catégorie', type: 'select', opts: categorieProduitOpts, required: true },
      { key: 'role', label: 'Rôle', type: 'select', opts: () => ROLES, required: true },
    ],
    blank: () => ({ nom: '', categorie_produit_id: null, role: 'soutien' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.nom} ${r.role}`.toLowerCase(),
    valid: f => !!f.nom && !!f.categorie_produit_id && !!f.role,
    save: (f, e) => e
      ? supabase.from('reference_produit').update({ nom: f.nom, categorie_produit_id: f.categorie_produit_id, role: f.role }).eq('id', f.id)
      : supabase.from('reference_produit').insert({ nom: f.nom, categorie_produit_id: f.categorie_produit_id, role: f.role }),
    del: r => supabase.from('reference_produit').delete().eq('id', r.id),
  },
  {
    id: 'correspondance_reference', section: 'produit', label: 'Correspondance des références', table: 'correspondance_reference',
    select: 'reference_produit_id, categorie_jsonb, sku_key',
    columns: [
      { label: 'Référence', cell: r => refNameOf(r.reference_produit_id) },
      { label: 'Catégorie', cell: r => catalogueProduits().find(c => c.key === r.categorie_jsonb)?.label || r.categorie_jsonb, align: 'c', kind: 'badge' },
      { label: 'Produit du formulaire', cell: r => getSkuLabel(r.categorie_jsonb, r.sku_key) },
      { label: 'Code du produit', cell: r => r.sku_key, kind: 'mono' },
    ],
    fields: [
      { key: 'reference_produit_id', label: 'Référence', type: 'select', opts: referenceOpts, required: true },
      { key: 'categorie_jsonb', label: 'Catégorie', type: 'select', opts: () => catalogueProduits().map(c => ({ value: c.key, label: c.label })), required: true },
      {
        key: 'sku_key', label: 'Produit du formulaire', type: 'select', required: true,
        opts: () => getSkus(form.value?.categorie_jsonb || '', { inclureInactifs: true })
          .map(s => ({ value: s.key, label: `${s.label}${s.actif === false ? ' (retiré du formulaire)' : ''}` })),
        hint: 'Produits gérés dans Paramètres › Produits du formulaire.',
      },
    ],
    blank: () => ({ reference_produit_id: null, categorie_jsonb: 'evap', sku_key: '' }),
    // Clé réelle de la table : (catégorie, SKU). Gardée pour modifier la bonne ligne.
    fill: r => ({ ...r, cle_categorie: r.categorie_jsonb, cle_sku: r.sku_key }),
    rowKey: r => `${r.categorie_jsonb}:${r.sku_key}`,
    search: r => `${refNameOf(r.reference_produit_id)} ${r.categorie_jsonb} ${r.sku_key} ${getSkuLabel(r.categorie_jsonb, r.sku_key)}`.toLowerCase(),
    valid: f => !!f.reference_produit_id && !!f.categorie_jsonb && !!f.sku_key,
    save: (f, e) => e
      ? supabase.from('correspondance_reference')
        .update({ reference_produit_id: f.reference_produit_id, categorie_jsonb: f.categorie_jsonb, sku_key: f.sku_key })
        .eq('categorie_jsonb', f.cle_categorie).eq('sku_key', f.cle_sku)
      : supabase.from('correspondance_reference').insert({ reference_produit_id: f.reference_produit_id, categorie_jsonb: f.categorie_jsonb, sku_key: f.sku_key }),
    del: r => supabase.from('correspondance_reference').delete().eq('categorie_jsonb', r.categorie_jsonb).eq('sku_key', r.sku_key),
    aide: 'Un produit du formulaire compte au Perfect Store quand il est relié à une référence. Après un ajout ou une modification, « Recalculer toutes les visites » (Paramètres › Standards Perfect Store) renote aussi les visites passées.',
  },
  {
    id: 'marque_concurrente', section: 'produit', label: 'Marques concurrentes', table: 'marque_concurrente',
    select: 'id, famille, code, nom, actif, ordre', order: q => q.order('famille').order('ordre').order('nom'),
    columns: [
      { label: 'Famille', cell: r => r.famille?.toUpperCase(), align: 'c', kind: 'badge' },
      { label: 'Marque', cell: r => r.nom },
      { label: 'Code', cell: r => r.code, kind: 'mono', muted: true },
      { label: 'Ordre', cell: r => r.ordre, align: 'c', kind: 'num' },
      { label: 'Actif', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'famille', label: 'Famille', type: 'select', opts: () => FAMILLES_CONCURRENCE.map(f => ({ value: f.key, label: f.key.toUpperCase() })), required: true, lockEdit: true },
      { key: 'nom', label: 'Nom de la marque', type: 'text', required: true, hint: 'Ex. Cowmilk. Apparaît tel quel dans le formulaire de l’application ; son code est fixé à la création.' },
      { key: 'ordre', label: 'Ordre d\'affichage', type: 'num', min: 0 },
      { key: 'actif', label: 'Actif', type: 'bool' },
    ],
    blank: () => ({ famille: 'evap', nom: '', ordre: 0, actif: true }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.famille} ${r.nom} ${r.code}`.toLowerCase(),
    valid: f => !!f.famille && !!f.nom,
    // La clé JSONB est dérivée du nom à la création puis figée : en changer
    // orphelinerait les statuts déjà relevés sous l'ancienne clé.
    save: (f, e) => e
      ? supabase.from('marque_concurrente').update({ nom: f.nom, ordre: f.ordre ?? 0, actif: !!f.actif }).eq('id', f.id)
      : supabase.from('marque_concurrente').insert({ famille: f.famille, code: normaliserNomConcurrent(f.nom), nom: f.nom, ordre: f.ordre ?? 0, actif: f.actif !== false }),
    del: r => supabase.from('marque_concurrente').delete().eq('id', r.id),
  },
  {
    id: 'marque_concurrente_sku', section: 'produit', label: 'Références concurrentes', table: 'marque_concurrente_sku',
    select: 'id, marque_id, code, libelle, grammage_g, format, colisage, image_url, actif, ordre', order: q => q.order('ordre').order('libelle'),
    columns: [
      { label: 'Marque', cell: r => marqueNomOf(r.marque_id) },
      { label: 'Référence (SKU)', cell: r => r.libelle },
      { label: 'Grammage', cell: r => r.grammage_g ? `${r.grammage_g} g` : '—', align: 'c', kind: 'num' },
      { label: 'Format', cell: r => r.format || '—', muted: true },
      { label: 'Colisage', cell: r => r.colisage ?? '—', align: 'c', kind: 'num' },
      { label: 'Code', cell: r => r.code, kind: 'mono', muted: true },
      { label: 'Photo', cell: r => !!r.image_url, align: 'c', kind: 'bool' },
      { label: 'Actif', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'marque_id', label: 'Marque', type: 'select', opts: marqueConcurrenteOpts, required: true, lockEdit: true },
      { key: 'libelle', label: 'Libellé', type: 'text', required: true, hint: 'Ex. Nido 400g. Affiché tel quel dans le formulaire de l’application.' },
      { key: 'grammage_g', label: 'Grammage (g)', type: 'num', min: 0 },
      { key: 'format', label: 'Format', type: 'text', hint: 'Sachet, Pouch, Boîte…' },
      { key: 'colisage', label: 'Colisage', type: 'num', min: 0 },
      { key: 'image_url', label: 'Adresse de la photo', type: 'text', hint: 'Adresse web publique de la photo du produit (commence par https://). Laissez vide tant que le client n\'a pas fourni le visuel.' },
      { key: 'ordre', label: 'Ordre d\'affichage', type: 'num', min: 0 },
      { key: 'actif', label: 'Actif', type: 'bool' },
    ],
    blank: () => ({ marque_id: null, libelle: '', grammage_g: null, format: '', colisage: null, image_url: '', ordre: 0, actif: true }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${marqueNomOf(r.marque_id)} ${r.libelle} ${r.code}`.toLowerCase(),
    valid: f => !!f.marque_id && !!f.libelle,
    // Clé JSONB = <code marque>_<grammage>g (ou libellé normalisé), figée à la
    // création. Pas de suppression : un SKU déjà relevé se désactive.
    save: (f, e) => {
      const rec = {
        libelle: f.libelle,
        grammage_g: f.grammage_g ?? null,
        format: f.format || null,
        colisage: f.colisage ?? null,
        image_url: f.image_url || null,
        ordre: f.ordre ?? 0,
        actif: f.actif !== false,
      }
      if (e) return supabase.from('marque_concurrente_sku').update(rec).eq('id', f.id)
      const base = marqueCodeOf(f.marque_id) || normaliserNomConcurrent(f.libelle)
      const code = f.grammage_g ? `${base}_${f.grammage_g}g` : `${base}_${normaliserNomConcurrent(f.libelle)}`
      return supabase.from('marque_concurrente_sku').insert({ ...rec, marque_id: f.marque_id, code })
    },
    del: async () => ({ error: new Error('Suppression désactivée : désactivez plutôt la référence.') }),
    noDelete: true,
  },
  {
    id: 'categorie_releve', section: 'produit', label: 'Catégories du relevé', table: 'categorie_releve',
    select: 'code, libelle, actif, ordre, facings', order: q => q.order('ordre'),
    columns: [
      { label: 'Code', cell: r => r.code, kind: 'mono' },
      { label: 'Catégorie', cell: r => r.libelle },
      { label: 'Ordre', cell: r => r.ordre, align: 'c', kind: 'num' },
      { label: 'Faces en rayon (MT)', cell: r => r.facings, align: 'c', kind: 'bool' },
      { label: 'Active', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true, lockEdit: true, hint: 'Un mot court en minuscules, sans espace ni accent (lettres, chiffres et « _ »), ex. beurre ou lait_poudre. Il ne change plus après la création : les visites l’utilisent pour ranger les quantités.' },
      { key: 'libelle', label: 'Libellé', type: 'text', required: true },
      { key: 'ordre', label: 'Ordre', type: 'num', min: 0 },
      { key: 'facings', label: 'Faces en rayon (facings) en supermarché', type: 'bool', hint: 'Oui : le formulaire demande aussi le nombre de faces en rayon dans les supermarchés (MT).' },
      { key: 'actif', label: 'Active', type: 'bool', hint: 'Non : la catégorie disparaît du formulaire de l’application et des écrans du back-office. Les visites déjà saisies sont conservées.' },
    ],
    blank: () => ({ code: '', libelle: '', ordre: 0, facings: false, actif: true }),
    fill: r => ({ ...r }),
    rowKey: r => r.code, search: r => `${r.code} ${r.libelle}`.toLowerCase(),
    valid: f => /^[a-z][a-z0-9_]{1,30}$/.test(String(f.code || '')) && !!f.libelle,
    // Le code est structurel dans visites.data.produits.<code> : figé après
    // création, pas de suppression (on désactive).
    save: (f, e) => e
      ? supabase.from('categorie_releve').update({ libelle: f.libelle, ordre: f.ordre ?? 0, facings: !!f.facings, actif: !!f.actif }).eq('code', f.code)
      : supabase.from('categorie_releve').insert({ code: f.code, libelle: f.libelle, ordre: f.ordre ?? 0, facings: !!f.facings, actif: f.actif !== false }),
    del: async () => ({ error: new Error('Suppression désactivée : désactivez la catégorie.') }),
    noDelete: true,
    aide: 'Une nouvelle catégorie apparaît dans le formulaire (web et application 1.0.12) dès qu’elle a des produits : ajoutez-les dans Paramètres › Produits du formulaire. Elle est saisie et exportée, mais ne compte au Perfect Store qu’après sa correspondance avec une référence (SKU).',
  },
  // ===== DISTRIBUTION : agences, SSF et routing mensuel =====
  {
    id: 'agence', section: 'distrib', label: 'Agences', table: 'agence',
    select: 'code, nom, direction, programme, actif, ordre', order: q => q.order('ordre').order('nom'),
    noDelete: true,
    aide: 'Employeur des merchandisers : FrieslandCampina (salariés) ou une agence (Atom BTL à Abidjan, agence de l’intérieur…). « Programme » : tournées par quotas et écran Programme merchandiser de sa direction. Le code ne change pas une fois créé (il est lu par l’app : « atom »).',
    columns: [
      { label: 'Agence', cell: r => r.nom },
      { label: 'Code', cell: r => r.code, kind: 'mono', muted: true },
      { label: 'Direction', cell: r => libelleDirection(r.direction), kind: 'badge', color: r => (r.direction === 'south' ? 'blue' : r.direction === 'north' ? 'amber' : r.direction === 'mt' ? 'purple' : 'gray') },
      { label: 'Programme', cell: r => r.programme, align: 'c', kind: 'bool' },
      { label: 'Active', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'code', label: 'Code', type: 'text', required: true, lockEdit: true, hint: 'Un mot court en minuscules, sans espace ni accent (lettres, chiffres et tirets), ex. agence-north. Il ne change plus ensuite.' },
      { key: 'direction', label: 'Direction', type: 'select', opts: () => DIRECTION_OPTS },
      { key: 'programme', label: 'Programme merchandiser', type: 'bool', hint: 'Oui : tournées par quotas (grille des quotas), vendeur du distributeur (SSF) du jour et objectifs du mois pour ses merchandisers.' },
      { key: 'actif', label: 'Active', type: 'bool' },
      { key: 'ordre', label: 'Ordre', type: 'num' },
    ],
    blank: () => ({ nom: '', code: '', direction: '', programme: true, actif: true, ordre: 100 }),
    fill: r => ({ ...r, direction: r.direction || '' }),
    rowKey: r => r.code, search: r => `${r.nom} ${r.code} ${libelleDirection(r.direction)}`.toLowerCase(),
    valid: f => !!String(f.nom || '').trim() && /^[a-z0-9-]{2,40}$/.test(String(f.code || '')),
    save: (f, e) => {
      const rec = { nom: String(f.nom).trim(), direction: f.direction || null, programme: !!f.programme, actif: f.actif !== false, ordre: Number(f.ordre) || 100 }
      return e ? table('agence').update(rec).eq('code', f.code) : table('agence').insert({ ...rec, code: String(f.code).trim() })
    },
    del: async () => ({ error: new Error('Suppression désactivée : désactivez l’agence (ses merchandisers gardent leur rattachement).') }),
  },
  {
    id: 'ssf', section: 'distrib', label: 'Vendeurs des distributeurs (SSF)', table: 'ssf',
    select: 'id, nom, nom_brut, telephone, distributeur_id, commercial_id, actif, a_confirmer, source, commentaire', order: q => q.order('nom'),
    noDelete: true,
    aide: 'SSF : vendeur d’un distributeur (pas un salarié Friesland), suivi par un commercial comme les merchandisers de son équipe. Il ne dirige pas le merchandiser : certains jours ils travaillent ensemble (liste Routing mensuel) pour passer dans les mêmes PDV.',
    columns: [
      { label: 'SSF', cell: r => r.nom },
      { label: 'Distributeur', cell: r => (r.distributeur_id ? distributeurNameOf(r.distributeur_id) : '—'), muted: true },
      { label: 'Commercial', cell: r => nomUtilisateur(r.commercial_id), muted: true },
      { label: 'Téléphone', cell: r => r.telephone, kind: 'mono' },
      { label: 'Quartiers', cell: r => ssfQuartierCountOf(r.id), align: 'c', kind: 'num' },
      { label: 'À confirmer', cell: r => r.a_confirmer, align: 'c', kind: 'bool' },
      { label: 'Actif', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'distributeur_id', label: 'Distributeur', type: 'select', opts: distributeurIdOpts },
      { key: 'commercial_id', label: 'Commercial', type: 'select', opts: commercialOpts, hint: 'Le commercial dont dépend ce vendeur : le même que celui des merchandisers avec qui il travaille.' },
      { key: 'telephone', label: 'Téléphone', type: 'text' },
      { key: 'nom_brut', label: 'Autres orthographes', type: 'text', hint: 'Les autres façons dont ce nom est écrit dans les fichiers, séparées par une barre verticale « | ». Ex. Tra bi ta Arsène|TRA BI TA' },
      { key: 'actif', label: 'Actif', type: 'bool', hint: 'Désactivé : n’est plus proposé dans l’app ni dans les règles. Les visites gardent leur SSF.' },
      { key: 'a_confirmer', label: 'Distributeur à confirmer', type: 'bool', hint: 'Rattachement déduit d’un export, à confirmer par le client.' },
      { key: 'commentaire', label: 'Commentaire', type: 'text' },
    ],
    blank: () => ({ nom: '', distributeur_id: null, commercial_id: null, telephone: '', nom_brut: '', actif: true, a_confirmer: false, commentaire: '' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id),
    search: r => `${r.nom} ${r.nom_brut || ''} ${r.distributeur_id ? distributeurNameOf(r.distributeur_id) : ''}`.toLowerCase(),
    valid: f => !!String(f.nom || '').trim(),
    save: (f, e) => {
      const rec = {
        nom: String(f.nom).trim(),
        distributeur_id: f.distributeur_id || null,
        commercial_id: f.commercial_id || null,
        telephone: f.telephone || null,
        nom_brut: f.nom_brut || null,
        actif: f.actif !== false,
        a_confirmer: !!f.a_confirmer,
        commentaire: f.commentaire || null,
        updated_at: new Date().toISOString(),
      }
      return e
        ? table('ssf').update(rec).eq('id', f.id)
        : table('ssf').insert({ ...rec, source: 'admin' })
    },
    del: async () => ({ error: new Error('Suppression désactivée : désactivez le SSF (ses visites gardent son nom).') }),
  },
  {
    id: 'ssf_quartier', section: 'distrib', label: 'Quartiers des vendeurs (SSF)', table: 'ssf_quartier',
    select: 'id, ssf_id, zone, quartier, source, a_confirmer', order: q => q.order('ssf_id').order('zone').order('quartier'),
    aide: 'Quartiers couverts par un vendeur du distributeur (SSF) : les lieux de ses jours dans le routing mensuel. Ils complètent les PDV des tournées des jours où il travaille avec le merchandiser. « Déduite des visites » : proposée d’après les visites passées, à confirmer. Une ligne modifiée ici devient une saisie manuelle et n’est plus recalculée par les imports.',
    columns: [
      { label: 'SSF', cell: r => ssfNomOf(r.ssf_id) },
      { label: 'Zone', cell: r => r.zone, muted: true },
      { label: 'Quartier', cell: r => r.quartier },
      { label: 'Origine', cell: r => origineSousZone(r.source).label, kind: 'badge', color: r => origineSousZone(r.source).color },
      { label: 'À confirmer', cell: r => r.a_confirmer, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'ssf_id', label: 'Vendeur (SSF)', type: 'select', opts: ssfOpts, required: true },
      { key: 'zq', label: 'Zone et quartier', type: 'select', opts: quartierPdvOpts, required: true, hint: 'Tels qu’ils sont écrits sur les PDV ; entre parenthèses, le nombre de PDV actifs du quartier.' },
      { key: 'a_confirmer', label: 'À confirmer', type: 'bool' },
    ],
    blank: () => ({ ssf_id: null, zq: null, a_confirmer: false }),
    fill: r => ({ ...r, zq: `${r.zone}|${r.quartier}` }),
    rowKey: r => String(r.id), search: r => `${ssfNomOf(r.ssf_id)} ${r.zone} ${r.quartier}`.toLowerCase(),
    valid: f => !!f.ssf_id && !!f.zq,
    save: (f, e) => {
      const [zone, quartier] = String(f.zq).split('|')
      const rec = { ssf_id: f.ssf_id, zone, quartier, a_confirmer: !!f.a_confirmer, source: 'admin' }
      return e
        ? table('ssf_quartier').update(rec).eq('id', f.id)
        : table('ssf_quartier').insert(rec)
    },
    del: r => table('ssf_quartier').delete().eq('id', r.id),
  },
  {
    id: 'routing_mensuel', section: 'distrib', label: 'Routing mensuel', table: 'routing_mensuel',
    select: 'id, merchandiser_id, jour_semaine, semaine_du_mois, secteur, commune, point_visite, zone, quartiers, lieux, latitude, longitude, rayon_m, ssf_id, ssf_texte, type_engin, source, actif',
    order: q => q.order('merchandiser_id').order('jour_semaine').order('semaine_du_mois'),
    aide: 'Routing mensuel de l’agence : pour chaque merchandiser, jour et semaine du mois, le point de visite, ses quartiers (dans sa commune) et le SSF du jour (binôme sans lien hiérarchique : tous deux dépendent du commercial). Alimenté par Import / Export › Imports terrain › Routing mensuel ; une correction ici vaut jusqu’au prochain import. Avec un point GPS, la tournée prend les PDV de son portefeuille dans le rayon (500 m par défaut) ; sinon ceux des quartiers ; sans quartier, son portefeuille dans la commune ; sans commune, tout le portefeuille. Enregistrer refait aussitôt les règles du merchandiser et ses tournées des 7 jours à venir (celle du jour ne change pas).',
    columns: [
      { label: 'Merchandiser', cell: r => nomUtilisateur(r.merchandiser_id) },
      { label: 'Jour', cell: r => JOURS_SEMAINE[r.jour_semaine] },
      { label: 'Semaine', cell: r => `S${r.semaine_du_mois}`, align: 'c' },
      { label: 'Commune', cell: r => r.commune || '—' },
      { label: 'Point de visite', cell: r => r.point_visite || '—' },
      { label: 'Point GPS', cell: r => (r.latitude != null ? `${r.latitude}, ${r.longitude} (${r.rayon_m || 500} m)` : '—'), kind: 'mono' },
      { label: 'Quartiers', cell: r => (r.lieux || []).join(', ') || (r.commune ? `Commune de ${r.commune} (portefeuille)` : 'Portefeuille'), muted: true },
      { label: 'SSF', cell: r => (r.ssf_id ? ssfNomOf(r.ssf_id) : r.ssf_texte ? `${r.ssf_texte} (non relié)` : 'Aucun SSF') },
      { label: 'Origine', cell: r => ORIGINES_BINOME(r.source).label, kind: 'badge', color: r => ORIGINES_BINOME(r.source).color },
      { label: 'Actif', cell: r => r.actif, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'merchandiser_id', label: 'Merchandiser', type: 'select', opts: merchandiserOpts, required: true, lockEdit: true },
      { key: 'jour_semaine', label: 'Jour', type: 'select', opts: () => JOURS_OPTS, required: true, lockEdit: true },
      { key: 'semaine_du_mois', label: 'Semaine du mois', type: 'select', opts: () => [1, 2, 3, 4].map(s => ({ value: s, label: `Semaine ${s}` })), required: true, lockEdit: true },
      { key: 'point_visite', label: 'Point de visite', type: 'text' },
      { key: 'commune', label: 'Commune', type: 'text', hint: 'Commune du fichier de l’agence (ex. Abobo). Sans quartier : portefeuille du merchandiser dans cette commune.' },
      { key: 'point', label: 'Point GPS', type: 'text', hint: 'Latitude, longitude, copiées de Google Maps (ex. 5.3673, -4.0217). La tournée prend alors les PDV de son portefeuille dans le rayon.' },
      { key: 'rayon_m', label: 'Rayon (m)', type: 'num', min: 100, max: 3000, step: 50, hint: 'Laissez vide pour 500 m.' },
      { key: 'lieux', label: 'Quartiers', type: 'text', hint: 'Écrivez la zone, le signe ›, puis le quartier, comme sur les PDV : ABOBO 1›SAMAKE (copiez le signe › depuis cet exemple). Pour plusieurs quartiers, séparez-les par une barre verticale : ABOBO 1›SAMAKE | ABOBO 1›BC. Sert quand il n’y a pas de point GPS ; vide, la tournée prend la commune, sinon tout le portefeuille.' },
      { key: 'ssf_id', label: 'Vendeur du distributeur (SSF)', type: 'select', opts: () => [{ value: 0, label: 'Aucun SSF' }, ...ssfOpts()] },
      { key: 'type_engin', label: 'Engin du vendeur', type: 'text', hint: 'Mini van, moto, grossiste…' },
      { key: 'actif', label: 'Actif', type: 'bool' },
    ],
    blank: () => ({ merchandiser_id: null, jour_semaine: 1, semaine_du_mois: 1, point_visite: '', commune: '', point: '', rayon_m: null, lieux: '', ssf_id: 0, type_engin: '', actif: true }),
    fill: r => ({ ...r, commune: r.commune || '', point: r.latitude != null ? `${r.latitude}, ${r.longitude}` : '', lieux: (r.lieux || []).join(' | '), ssf_id: r.ssf_id || 0 }),
    rowKey: r => r.id,
    search: r => `${nomUtilisateur(r.merchandiser_id)} ${r.ssf_id ? ssfNomOf(r.ssf_id) : r.ssf_texte || ''} ${JOURS_SEMAINE[r.jour_semaine]} ${r.commune || ''} ${r.point_visite || ''} ${(r.lieux || []).join(' ')}`.toLowerCase(),
    valid: f => !!f.merchandiser_id && f.jour_semaine != null && !!f.semaine_du_mois
      && String(f.lieux || '').split(LIEU_SEP).map((x: string) => x.trim()).filter(Boolean).every((x: string) => x.includes('›'))
      && (!String(f.point || '').trim() || !!lirePoint(f.point)),
    save: async (f, e) => {
      const lieux = [...new Set(String(f.lieux || '').split(LIEU_SEP).map((x: string) => x.split('›').map(t => t.trim()).join('›')).filter(Boolean))]
      const point = lirePoint(f.point)
      const rec = {
        point_visite: String(f.point_visite || '').trim() || null,
        commune: String(f.commune || '').trim() || null,
        latitude: point?.[0] ?? null,
        longitude: point?.[1] ?? null,
        rayon_m: point && f.rayon_m ? Math.min(3000, Math.max(100, Math.round(Number(f.rayon_m)))) : null,
        lieux,
        zone: lieux[0]?.split('›')[0] || null,
        quartiers: [...new Set(lieux.map(x => x.split('›')[1]).filter(Boolean))],
        ssf_id: f.ssf_id || null,
        type_engin: String(f.type_engin || '').trim() || null,
        actif: f.actif !== false,
        source: 'admin',
      }
      const res = e
        ? await table('routing_mensuel').update(rec).eq('id', f.id)
        : await table('routing_mensuel').upsert({ ...rec, merchandiser_id: f.merchandiser_id, jour_semaine: f.jour_semaine, semaine_du_mois: f.semaine_du_mois }, { onConflict: 'merchandiser_id,jour_semaine,semaine_du_mois' })
      if (res.error) return res
      try { await appliquerRoutingMensuel(f.merchandiser_id) }
      catch (err: any) { return { error: new Error(`Case enregistrée, mais les tournées n’ont pas été refaites. ${messageUtilisateur(err)}`) } }
      return res
    },
    del: async (r) => {
      const res = await table('routing_mensuel').delete().eq('id', r.id)
      if (res.error) return res
      try { await appliquerRoutingMensuel(r.merchandiser_id) }
      catch (err: any) { return { error: new Error(`Case supprimée, mais les tournées n’ont pas été refaites. ${messageUtilisateur(err)}`) } }
      return res
    },
  },
  {
    id: 'alias_import', section: 'distrib', label: 'Alias d’import (orthographes)', table: 'alias_import',
    select: 'id, type, motif, mode, cible, commentaire', order: q => q.order('type').order('motif'),
    aide: 'Orthographes rencontrées dans les fichiers d’import (export Atom, fichier du distributeur (DMS), routing mensuel de l’agence) et ce à quoi elles correspondent. Le texte est comparé en majuscules, sans accents ni ponctuation. Type « Point de visite » : rattache un point de visite du routing aux quartiers des PDV, une fois pour toutes.',
    columns: [
      { label: 'Type', cell: r => TYPES_ALIAS_COURTS[r.type] || r.type, kind: 'badge' },
      { label: 'Texte du fichier', cell: r => r.motif, kind: 'mono' },
      { label: 'Correspondance', cell: r => MODES_ALIAS.find(m => m.value === r.mode)?.label || r.mode, muted: true },
      { label: 'Cible', cell: r => r.cible },
      { label: 'Commentaire', cell: r => r.commentaire || '—', muted: true },
    ],
    fields: [
      { key: 'type', label: 'Type', type: 'select', opts: () => TYPES_ALIAS, required: true },
      { key: 'motif', label: 'Texte du fichier', type: 'text', required: true, hint: 'Ex. DEHO WILFRIED, BOUSSOURA, NIARE…' },
      { key: 'mode', label: 'Correspondance', type: 'select', opts: () => MODES_ALIAS, required: true },
      { key: 'cible', label: 'Cible', type: 'text', required: true, hint: 'Merchandiser ou commercial : e-mail du compte. Distributeur : nom exact dans la liste des distributeurs. Vendeur (SSF) : nom exact dans la liste des SSF. Point de visite : la commune, le signe ›, puis le quartier, comme sur les PDV (ex. YOPOUGON 3›ANDOKOI) ; pour plusieurs, séparez-les par une barre verticale « | » (ex. YOPOUGON 3›ANDOKOI | YOPOUGON 3›TOITS ROUGES).' },
      { key: 'commentaire', label: 'Commentaire', type: 'text' },
    ],
    blank: () => ({ type: 'merchandiser', motif: '', mode: 'exact', cible: '', commentaire: '' }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.type} ${r.motif} ${r.cible}`.toLowerCase(),
    valid: f => !!f.type && !!normaliser(f.motif) && !!String(f.cible || '').trim() && !!f.mode,
    save: (f, e) => {
      const rec = { type: f.type, motif: normaliser(f.motif), mode: f.mode, cible: String(f.cible).trim(), commentaire: f.commentaire || null }
      return e ? table('alias_import').update(rec).eq('id', f.id) : table('alias_import').insert(rec)
    },
    del: r => table('alias_import').delete().eq('id', r.id),
  },
  // ===== PERFECT STORE =====
  {
    id: 'niveau_perfect_store', ailleurs: "Paramètres › Standards Perfect Store", section: 'ps', label: 'Niveaux Perfect Store', table: 'niveau_perfect_store',
    select: 'code, rang, dispo_rayon_min, visibilite_min, promotion_min', order: q => q.order('rang', { ascending: false }),
    columns: [
      { label: 'Niveau', cell: r => NIVEAUX.find(o => o.value === String(r.code || '').toLowerCase())?.label || r.code },
      { label: 'Rang', cell: r => r.rang, align: 'c', kind: 'num' },
      { label: 'Disponibilité minimale (%)', cell: r => r.dispo_rayon_min ?? '—', align: 'c', kind: 'num' },
      { label: 'Visibilité minimale (%)', cell: r => r.visibilite_min ?? '—', align: 'c', kind: 'num' },
      { label: 'Promotion minimale (%)', cell: r => r.promotion_min ?? '—', align: 'c', kind: 'num' },
    ],
    fields: [
      { key: 'code', label: 'Code du niveau', type: 'text', required: true, lockEdit: true },
      { key: 'rang', label: 'Rang (4 = Flagship, le plus haut)', type: 'num', required: true, min: 1 },
      { key: 'dispo_rayon_min', label: 'Disponibilité minimale (%)', type: 'num', min: 0, max: 100 },
      { key: 'visibilite_min', label: 'Visibilité minimale (%)', type: 'num', min: 0, max: 100 },
      { key: 'promotion_min', label: 'Promotion minimale (%)', type: 'num', min: 0, max: 100 },
    ],
    blank: () => ({ code: '', rang: 1, dispo_rayon_min: null, visibilite_min: 100, promotion_min: 100 }),
    fill: r => ({ ...r }),
    rowKey: r => r.code, search: r => r.code.toLowerCase(),
    valid: f => !!f.code && typeof f.rang === 'number',
    save: (f, e) => {
      const rec = { rang: f.rang, dispo_rayon_min: f.dispo_rayon_min ?? null, visibilite_min: f.visibilite_min ?? null, promotion_min: f.promotion_min ?? null }
      return e
        ? supabase.from('niveau_perfect_store').update(rec).eq('code', f.code)
        : supabase.from('niveau_perfect_store').insert({ code: f.code, ...rec })
    },
    del: r => supabase.from('niveau_perfect_store').delete().eq('code', r.code),
  },
  {
    id: 'poids_reference', section: 'ps', label: 'Poids des références', table: 'poids_reference',
    select: 'reference_produit_id, canal, base_calcul, poids',
    columns: [
      { label: 'Référence', cell: r => refNameOf(r.reference_produit_id) },
      { label: 'Catégorie', cell: r => catCodeOf(maps.reference_produit?.get(r.reference_produit_id)?.categorie_produit_id), align: 'c', kind: 'badge' },
      { label: 'Canal', cell: r => libelleCanal(r.canal), align: 'c', kind: 'badge', color: r => tierColor(r.canal) },
      { label: 'Pondération', cell: r => libelleDe(BASES, r.base_calcul), muted: true },
      { label: 'Poids', cell: r => `${(Number(r.poids) * 100).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`, align: 'c', kind: 'num' },
    ],
    fields: [
      { key: 'reference_produit_id', label: 'Référence', type: 'select', opts: referenceOpts, required: true, lockEdit: true },
      { key: 'canal', label: 'Canal', type: 'select', opts: () => CANAUX_OPTS, required: true, lockEdit: true },
      { key: 'base_calcul', label: 'Pondération', type: 'select', opts: () => BASES, required: true, lockEdit: true, hint: 'Le calcul Perfect Store lit les taux revus, fixés dans le fichier du client.' },
      { key: 'poids', label: 'Poids (de 0 à 1)', type: 'num', required: true, step: 0.0001, min: 0, max: 1, hint: 'Ex. 0,25 pour 25 %. Le total par famille et par canal doit faire 1.' },
    ],
    blank: () => ({ reference_produit_id: null, canal: 'GT', base_calcul: BASE_POIDS_SCORE, poids: 0 }),
    fill: r => ({ ...r }),
    rowKey: r => `${r.reference_produit_id}|${r.canal}|${r.base_calcul}`,
    search: r => `${refNameOf(r.reference_produit_id)} ${r.canal}`.toLowerCase(),
    valid: f => !!f.reference_produit_id && !!f.canal && !!f.base_calcul && typeof f.poids === 'number' && f.poids >= 0 && f.poids <= 1,
    save: (f, e) => e
      ? supabase.from('poids_reference').update({ poids: f.poids }).eq('reference_produit_id', f.reference_produit_id).eq('canal', f.canal).eq('base_calcul', f.base_calcul)
      : supabase.from('poids_reference').insert({ reference_produit_id: f.reference_produit_id, canal: f.canal, base_calcul: f.base_calcul, poids: f.poids }),
    del: r => supabase.from('poids_reference').delete().eq('reference_produit_id', r.reference_produit_id).eq('canal', r.canal).eq('base_calcul', r.base_calcul),
  },
  {
    id: 'seuil_disponibilite', section: 'ps', label: 'Seuils de disponibilité', table: 'seuil_disponibilite',
    select: 'reference_produit_id, segment, grade, quantite_min',
    columns: [
      { label: 'Référence', cell: r => refNameOf(r.reference_produit_id) },
      { label: 'Segment', cell: r => r.segment, kind: 'badge' },
      { label: 'Grade', cell: r => r.grade, align: 'c', kind: 'badge' },
      { label: 'Quantité minimale', cell: r => r.quantite_min, align: 'c', kind: 'num' },
    ],
    fields: [
      { key: 'reference_produit_id', label: 'Référence', type: 'select', opts: referenceOpts, required: true, lockEdit: true },
      { key: 'segment', label: 'Segment (disponibilité)', type: 'select', opts: () => DISPO_SEGMENTS, required: true, lockEdit: true },
      { key: 'grade', label: 'Grade', type: 'select', opts: () => GRADES, required: true, lockEdit: true },
      { key: 'quantite_min', label: 'Quantité minimale', type: 'num', required: true, min: 0 },
    ],
    blank: () => ({ reference_produit_id: null, segment: 'Boutique', grade: 'A', quantite_min: 0 }),
    fill: r => ({ ...r }),
    rowKey: r => `${r.reference_produit_id}|${r.segment}|${r.grade}`,
    search: r => `${refNameOf(r.reference_produit_id)} ${r.segment} ${r.grade}`.toLowerCase(),
    valid: f => !!f.reference_produit_id && !!f.segment && !!f.grade && typeof f.quantite_min === 'number' && f.quantite_min >= 0,
    save: (f, e) => e
      ? supabase.from('seuil_disponibilite').update({ quantite_min: f.quantite_min }).eq('reference_produit_id', f.reference_produit_id).eq('segment', f.segment).eq('grade', f.grade)
      : supabase.from('seuil_disponibilite').insert({ reference_produit_id: f.reference_produit_id, segment: f.segment, grade: f.grade, quantite_min: f.quantite_min }),
    del: r => supabase.from('seuil_disponibilite').delete().eq('reference_produit_id', r.reference_produit_id).eq('segment', r.segment).eq('grade', r.grade),
  },
  {
    id: 'seuil_disponibilite_mt', section: 'ps', label: 'Seuils de disponibilité, supermarchés (MT)', table: 'seuil_disponibilite_mt',
    select: 'reference_produit_id, segment_mt, quantite_min, facings',
    columns: [
      { label: 'Référence', cell: r => refNameOf(r.reference_produit_id) },
      { label: 'Format de supermarché', cell: r => libelleDe(MT_SEGMENTS, r.segment_mt), kind: 'badge' },
      { label: 'Quantité minimale', cell: r => r.quantite_min, align: 'c', kind: 'num' },
      { label: 'Faces en rayon minimum', cell: r => r.facings, align: 'c', kind: 'num' },
    ],
    fields: [
      { key: 'reference_produit_id', label: 'Référence', type: 'select', opts: referenceOpts, required: true, lockEdit: true },
      { key: 'segment_mt', label: 'Format de supermarché', type: 'select', opts: () => MT_SEGMENTS, required: true, lockEdit: true, hint: 'Les trois formats du fichier du client : hypermarché (grand format), supermarché moyen (catégorie B) et petit supermarché (catégorie C).' },
      { key: 'quantite_min', label: 'Quantité minimale', type: 'num', required: true, min: 0 },
      { key: 'facings', label: 'Faces en rayon minimum (facings)', type: 'num', required: true, min: 0 },
    ],
    blank: () => ({ reference_produit_id: null, segment_mt: 'Hypermarche', quantite_min: 0, facings: 0 }),
    fill: r => ({ ...r }),
    rowKey: r => `${r.reference_produit_id}|${r.segment_mt}`,
    search: r => `${refNameOf(r.reference_produit_id)} ${r.segment_mt}`.toLowerCase(),
    valid: f => !!f.reference_produit_id && !!f.segment_mt && typeof f.quantite_min === 'number' && f.quantite_min >= 0 && typeof f.facings === 'number' && f.facings >= 0,
    save: (f, e) => e
      ? supabase.from('seuil_disponibilite_mt').update({ quantite_min: f.quantite_min, facings: f.facings }).eq('reference_produit_id', f.reference_produit_id).eq('segment_mt', f.segment_mt)
      : supabase.from('seuil_disponibilite_mt').insert({ reference_produit_id: f.reference_produit_id, segment_mt: f.segment_mt, quantite_min: f.quantite_min, facings: f.facings }),
    del: r => supabase.from('seuil_disponibilite_mt').delete().eq('reference_produit_id', r.reference_produit_id).eq('segment_mt', r.segment_mt),
  },
  {
    id: 'standard_assortiment', ailleurs: "Paramètres › Standards Perfect Store", section: 'ps', label: 'Assortiment', table: 'standard_assortiment',
    select: 'segment, grade, sku_cibles, min_sku_presents, heros_obligatoires',
    columns: [
      { label: 'Segment', cell: r => r.segment, kind: 'badge' },
      { label: 'Grade', cell: r => r.grade, align: 'c', kind: 'badge' },
      { label: 'Références cibles (SKU)', cell: r => r.sku_cibles, align: 'c', kind: 'num' },
      { label: 'Références présentes, minimum', cell: r => r.min_sku_presents, align: 'c', kind: 'num' },
      { label: 'Références prioritaires (hero SKU) obligatoires', cell: r => r.heros_obligatoires, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'segment', label: 'Segment (disponibilité)', type: 'select', opts: () => DISPO_SEGMENTS, required: true, lockEdit: true },
      { key: 'grade', label: 'Grade', type: 'select', opts: () => GRADES, required: true, lockEdit: true },
      { key: 'sku_cibles', label: 'Références cibles (SKU)', type: 'num', required: true, min: 0 },
      { key: 'min_sku_presents', label: 'Références présentes, minimum', type: 'num', required: true, min: 0 },
      { key: 'heros_obligatoires', label: 'Références prioritaires (hero SKU) obligatoires', type: 'bool' },
    ],
    blank: () => ({ segment: 'Boutique', grade: 'A', sku_cibles: 0, min_sku_presents: 0, heros_obligatoires: true }),
    fill: r => ({ ...r }),
    rowKey: r => `${r.segment}|${r.grade}`, search: r => `${r.segment} ${r.grade}`.toLowerCase(),
    valid: f => !!f.segment && !!f.grade && typeof f.sku_cibles === 'number' && typeof f.min_sku_presents === 'number',
    save: (f, e) => e
      ? supabase.from('standard_assortiment').update({ sku_cibles: f.sku_cibles, min_sku_presents: f.min_sku_presents, heros_obligatoires: !!f.heros_obligatoires }).eq('segment', f.segment).eq('grade', f.grade)
      : supabase.from('standard_assortiment').insert({ segment: f.segment, grade: f.grade, sku_cibles: f.sku_cibles, min_sku_presents: f.min_sku_presents, heros_obligatoires: !!f.heros_obligatoires }),
    del: r => supabase.from('standard_assortiment').delete().eq('segment', r.segment).eq('grade', r.grade),
  },
  {
    id: 'element_visibilite', section: 'ps', label: 'Éléments de visibilité (PLV)', table: 'element_visibilite',
    select: 'id, segment, code, nom, pilier, emplacement, optionnel', order: q => q.order('segment').order('id'),
    columns: [
      { label: 'Segment', cell: r => libelleDe(VISI_SEGMENTS, r.segment), kind: 'badge' },
      { label: 'Code', cell: r => r.code, kind: 'mono' },
      { label: 'Nom', cell: r => r.nom },
      { label: 'Pilier', cell: r => libelleDe(PILIERS, r.pilier), align: 'c', kind: 'badge', color: r => r.pilier === 'promotion' ? 'amber' : 'blue' },
      { label: 'Emplacement', cell: r => libelleDe(EMPLACEMENTS, r.emplacement), align: 'c', muted: true },
      { label: 'Optionnel', cell: r => r.optionnel, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'segment', label: 'Segment (visibilité)', type: 'select', opts: () => VISI_SEGMENTS, required: true },
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'nom', label: 'Nom', type: 'text', required: true },
      { key: 'pilier', label: 'Pilier', type: 'select', opts: () => PILIERS, required: true },
      { key: 'emplacement', label: 'Emplacement', type: 'select', opts: () => EMPLACEMENTS, required: true },
      { key: 'optionnel', label: 'Optionnel', type: 'bool' },
    ],
    blank: () => ({ segment: 'boutique', code: '', nom: '', pilier: 'visibilite', emplacement: 'interieure', optionnel: false }),
    fill: r => ({ ...r }),
    rowKey: r => String(r.id), search: r => `${r.segment} ${r.code} ${r.nom} ${r.pilier}`.toLowerCase(),
    valid: f => !!f.segment && !!f.code && !!f.nom && !!f.pilier && !!f.emplacement,
    save: (f, e) => {
      const rec = { segment: f.segment, code: f.code, nom: f.nom, pilier: f.pilier, emplacement: f.emplacement, optionnel: !!f.optionnel }
      return e
        ? supabase.from('element_visibilite').update(rec).eq('id', f.id)
        : supabase.from('element_visibilite').insert(rec)
    },
    del: r => supabase.from('element_visibilite').delete().eq('id', r.id),
  },
  {
    id: 'standard_visibilite', ailleurs: "Paramètres › Standards Perfect Store", section: 'ps', label: 'Standards visibilité', table: 'standard_visibilite',
    select: 'segment, niveau_perfect_store, element_visibilite_id, requis',
    columns: [
      { label: 'Segment', cell: r => libelleDe(VISI_SEGMENTS, r.segment), kind: 'badge' },
      { label: 'Niveau', cell: r => libelleDe(NIVEAUX, r.niveau_perfect_store), align: 'c', kind: 'badge' },
      { label: 'Élément', cell: r => elementVisNameOf(r.element_visibilite_id) },
      { label: 'Requis', cell: r => r.requis, align: 'c', kind: 'bool' },
    ],
    fields: [
      { key: 'segment', label: 'Segment (visibilité)', type: 'select', opts: () => VISI_SEGMENTS, required: true, lockEdit: true },
      { key: 'niveau_perfect_store', label: 'Niveau', type: 'select', opts: () => NIVEAUX, required: true, lockEdit: true },
      { key: 'element_visibilite_id', label: 'Élément', type: 'select', opts: elementVisOpts, required: true, lockEdit: true },
      { key: 'requis', label: 'Requis', type: 'bool' },
    ],
    blank: () => ({ segment: 'boutique', niveau_perfect_store: 'flagship', element_visibilite_id: null, requis: true }),
    fill: r => ({ ...r }),
    rowKey: r => `${r.segment}|${r.niveau_perfect_store}|${r.element_visibilite_id}`,
    search: r => `${r.segment} ${r.niveau_perfect_store} ${elementVisNameOf(r.element_visibilite_id)}`.toLowerCase(),
    valid: f => !!f.segment && !!f.niveau_perfect_store && !!f.element_visibilite_id,
    save: (f, e) => e
      ? supabase.from('standard_visibilite').update({ requis: !!f.requis }).eq('segment', f.segment).eq('niveau_perfect_store', f.niveau_perfect_store).eq('element_visibilite_id', f.element_visibilite_id)
      : supabase.from('standard_visibilite').insert({ segment: f.segment, niveau_perfect_store: f.niveau_perfect_store, element_visibilite_id: f.element_visibilite_id, requis: !!f.requis }),
    del: r => supabase.from('standard_visibilite').delete().eq('segment', r.segment).eq('niveau_perfect_store', r.niveau_perfect_store).eq('element_visibilite_id', r.element_visibilite_id),
  },
]

const sections = [
  { key: 'geo', label: 'Géographie' },
  { key: 'distrib', label: 'Distribution et vendeurs' },
  { key: 'pdv', label: 'Points de vente' },
  { key: 'produit', label: 'Produits' },
  { key: 'ps', label: 'Perfect Store' },
  { key: 'app', label: 'Application mobile' },
]

// « Publier une version » et la version minimale sont dans Paramètres ›
// Versions de l'app (un seul endroit).
const vues: Vue[] = [
  { id: 'objectifs_disponibilite', section: 'produit', label: 'Objectifs de disponibilité', vue: true },
  { id: 'quotas_atom', section: 'app', label: 'Quotas du programme merchandiser', vue: true },
  { id: 'maintenance', section: 'app', label: 'Tâches automatiques', vue: true },
]

// Compte agence : seulement le routing mensuel de ses merchandisers et les
// alias de quartier (les règles de la base limitent aussi ce qu'il lit et écrit).
const LISTES_AGENCE = ['routing_mensuel', 'alias_import']
const entreesVisibles = computed<(Def | Vue)[]>(() => {
  const toutes = [...defs, ...vues].filter(d => !('ailleurs' in d && d.ailleurs))
  return authStore.isAgence ? toutes.filter(d => LISTES_AGENCE.includes(d.id)) : toutes
})

const route = useRoute()
const router = useRouter()
// Liste choisie : ?liste= (ancien lien : ?onglet=, réécrit ci-dessous).
const activeId = computed(() => {
  const voulu = String(route.query.liste || route.query.onglet || '')
  return entreesVisibles.value.find(d => d.id === voulu)?.id || entreesVisibles.value[0]?.id || defs[0].id
})
function choisirListe(id: string) {
  router.push({ query: { ...route.query, liste: id, onglet: undefined } })
}
watch(() => route.query.onglet, (onglet) => {
  if (onglet) router.replace({ query: { ...route.query, onglet: undefined, liste: String(onglet) } })
}, { immediate: true })

const rechercheListe = ref('')
const groupesListes = computed(() => {
  const q = normaliser(rechercheListe.value.trim()).toLowerCase()
  return sections
    .map(sec => ({
      ...sec,
      entrees: entreesVisibles.value.filter(d => d.section === sec.key && (!q || normaliser(d.label).toLowerCase().includes(q))),
    }))
    .filter(g => g.entrees.length)
})
const optionsMobile = computed(() => sections
  .map(sec => ({
    value: `groupe-${sec.key}`,
    label: sec.label,
    children: entreesVisibles.value.filter(d => d.section === sec.key).map(d => ({ value: d.id, label: d.label })),
  }))
  .filter(g => g.children.length))

const search = ref('')
const showModal = ref(false)
const editing = ref(false)
const saving = ref(false)
const { charger: chargerCatalogue } = useCatalogueReleve()
const form = ref<any>({})

const activeVue = computed(() => vues.find(v => v.id === activeId.value) || null)
const activeDef = computed(() => defs.find(d => d.id === activeId.value) || defs[0])

watch(activeId, () => { search.value = '' })

const filteredRows = computed(() => {
  const rows = store[activeId.value] || []
  const q = search.value.trim().toLowerCase()
  if (!q) return rows
  return rows.filter(r => activeDef.value.search(r).includes(q))
})

const refPage = ref(1)
const refPerPage = 50
const paginatedRefRows = computed(() =>
  filteredRows.value.slice((refPage.value - 1) * refPerPage, refPage.value * refPerPage)
)
watch([activeId, search], () => { refPage.value = 1 })

// USelectMenu reçoit toujours option/value-attribute 'label'/'value' : les
// listes d'options en chaînes brutes (CANAUX, GRADES, …) doivent être
// normalisées en objets, sinon la sélection écrit `undefined` dans le form.
const fieldOpts = (f: Field) =>
  (f.opts ? f.opts() : []).map((o: any) =>
    typeof o === 'object' && o !== null ? o : { value: o, label: String(o) })

const canSave = computed(() => activeDef.value.valid(form.value))

function openCreate() {
  editing.value = false
  form.value = activeDef.value.blank()
  showModal.value = true
}

function rowActions(row: any) {
  const actions = [{ label: 'Modifier', icon: 'i-heroicons-pencil', click: () => openEdit(row) }]
  if (!activeDef.value.noDelete) actions.push({ label: 'Supprimer', icon: 'i-heroicons-trash', click: () => remove(row) })
  return [actions]
}

function openEdit(row: any) {
  editing.value = true
  form.value = activeDef.value.fill(row)
  showModal.value = true
}

async function save() {
  saving.value = true
  try {
    const { error: err } = await activeDef.value.save(form.value, editing.value)
    if (err) throw err
    toast.add({ title: editing.value ? 'Modification enregistrée' : 'Ligne ajoutée', description: activeDef.value.label, color: 'green' })
    showModal.value = false
    await reload(activeDef.value)
    if (activeDef.value.id === 'categorie_releve') void chargerCatalogue(true)
  }
  catch (err: any) {
    toast.add({ title: 'Enregistrement impossible', description: messageUtilisateur(err), color: 'red' })
  }
  finally {
    saving.value = false
  }
}

// Nom lisible d'une ligne : la première colonne renseignée (code ou nom), puis
// le détail des colonnes suivantes pour vérifier avant de supprimer.
function valeurColonne(col: Col, row: any): string {
  const v = col.cell(row)
  if (col.kind === 'bool') return v ? 'Oui' : 'Non'
  return v == null || v === '' ? '—' : String(v)
}
function designation(row: any): string {
  const cols = activeDef.value.columns.filter(c => c.kind !== 'bool')
  const valeurs = cols.map(c => valeurColonne(c, row)).filter(v => v !== '—')
  return valeurs.slice(0, 2).join(' · ') || 'cette ligne'
}
function detailLigne(row: any): string {
  return activeDef.value.columns.slice(0, 5).map(c => `${c.label} : ${valeurColonne(c, row)}`).join('\n')
}

async function remove(row: any) {
  // Nommer la ligne. Sur un retrait ciblé — les 17 seuils délistés de la V2,
  // au milieu de 125 lignes dont 42 SupermarcheMT à ne surtout pas toucher —
  // « Supprimer cet enregistrement ? » ne donnait aucun moyen de vérifier ce
  // qu'on s'apprête à supprimer.
  const def = activeDef.value
  const ok = await demanderConfirmation({
    titre: `Supprimer « ${designation(row)} » de la liste « ${def.label} » ?`,
    message: `${detailLigne(row)}\n\nCette ligne disparaît de la liste et des menus qui s’en servent. Cette suppression ne peut pas être annulée.`,
    libelleAction: 'Supprimer la ligne',
  })
  if (!ok) return
  try {
    const { error: err } = await activeDef.value.del(row)
    if (err) throw err
    toast.add({ title: 'Ligne supprimée', description: activeDef.value.label, color: 'green' })
    await reload(activeDef.value)
  }
  catch (err: any) {
    toast.add({ title: 'Suppression impossible', description: messageUtilisateur(err), color: 'red' })
  }
}

async function reload(def: Def) {
  let query = supabase.from(def.table).select(def.select)
  if (def.order) query = def.order(query)
  const { data, error: err } = await query
  if (err) { toast.add({ title: 'Liste non actualisée', description: messageUtilisateur(err), color: 'red' }); return }
  store[def.id] = data || []
  rebuildMaps()
}

async function fetchAll() {
  loading.value = true
  error.value = null
  try {
    // Seulement les listes que ce compte peut ouvrir (un compte agence n'a pas
    // à charger, ni à voir échouer, les autres tables).
    const aCharger = authStore.isAgence ? defs.filter(d => LISTES_AGENCE.includes(d.id)) : defs
    const results = await Promise.all(aCharger.map((d) => {
      let query = supabase.from(d.table).select(d.select)
      if (d.order) query = d.order(query)
      return query
    }))
    // Résilient : une table absente (ex. migration non exécutée) → tableau vide,
    // sans casser le chargement des autres référentiels.
    const missing: string[] = []
    aCharger.forEach((d, i) => {
      if (results[i].error) {
        store[d.id] = []
        missing.push(d.label)
        console.error(`[référentiels] ${d.table}`, results[i].error)
      }
      else store[d.id] = results[i].data || []
    })
    rebuildMaps()
    if (missing.length) error.value = `Ces listes n'ont pas pu être chargées : ${missing.join(', ')}. Les autres sont utilisables ; prévenez l'administrateur technique si le problème continue.`
  }
  catch (err: any) {
    error.value = messageUtilisateur(err)
  }
  finally {
    loading.value = false
  }
}

onMounted(() => {
  void fetchAll()
  void chargerQuartiersPdv()
  void useUsersCache().fetchUsers().then((u) => { utilisateurs.value = u || [] })
})
</script>

