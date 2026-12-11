<template>
  <div class="space-y-5">
    <!-- Version en service -->
    <section class="admin-surface space-y-4 p-5" aria-labelledby="titre-version-service">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 id="titre-version-service" class="text-base font-semibold text-slate-900 dark:text-white">Version en service (Android)</h3>
        <UButton size="xs" color="gray" variant="ghost" icon="i-heroicons-arrow-path" :loading="chargement" @click="charger">Actualiser</UButton>
      </div>
      <dl class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="rounded-md bg-slate-50 p-3 dark:bg-slate-900/40">
          <dt class="text-xs font-semibold text-slate-600 dark:text-slate-300">Version minimale (obligatoire)</dt>
          <dd class="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">{{ actuelle?.version_nom_min || 'Non définie' }}</dd>
          <dd v-if="actuelle?.version_code_min != null" class="text-xs tabular-nums text-slate-600 dark:text-slate-300">Numéro interne {{ actuelle.version_code_min }}</dd>
        </div>
        <div class="rounded-md bg-slate-50 p-3 dark:bg-slate-900/40">
          <dt class="text-xs font-semibold text-slate-600 dark:text-slate-300">Dernière version publiée</dt>
          <dd class="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">{{ actuelle?.version_nom_dispo || actuelle?.version_nom_min || 'Aucune' }}</dd>
          <dd v-if="(actuelle?.version_code_dispo ?? actuelle?.version_code_min) != null" class="text-xs tabular-nums text-slate-600 dark:text-slate-300">Numéro interne {{ actuelle.version_code_dispo ?? actuelle.version_code_min }}</dd>
        </div>
        <div class="rounded-md bg-slate-50 p-3 dark:bg-slate-900/40">
          <dt class="text-xs font-semibold text-slate-600 dark:text-slate-300">Bouton « mise à jour » de l’app</dt>
          <dd class="mt-1 text-lg font-bold text-slate-900 dark:text-white">{{ libelleLien(actuelle?.url_telechargement) }}</dd>
          <dd class="break-all text-xs text-slate-600 dark:text-slate-300">{{ actuelle?.url_telechargement || 'Aucun lien publié' }}</dd>
        </div>
      </dl>

      <!-- Lien ouvert par le bandeau « nouvelle version » et l'écran de mise à
           jour obligatoire. L'app le relit à chaque lancement : le changer ici
           vaut pour tous les téléphones, anciennes versions comprises. -->
      <div v-if="actuelle" class="rounded-md border border-slate-200 p-4 dark:border-slate-700">
        <p id="titre-lien-maj" class="text-sm font-semibold text-slate-900 dark:text-white">Où envoyer les utilisateurs pour mettre à jour ?</p>
        <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Un téléphone installé depuis le Play Store ne peut pas installer l’APK direct par-dessus (signatures différentes) : il doit passer par le Play Store.
          L’APK direct ne sert qu’aux téléphones installés par le lien.
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-labelledby="titre-lien-maj">
          <button
            v-for="o in OPTIONS_LIEN"
            :key="o.valeur"
            type="button"
            role="radio"
            :aria-checked="choixLien === o.valeur"
            :disabled="o.valeur === 'apk' && !urlApkDirect"
            class="rounded-md border px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50"
            :class="choixLien === o.valeur
              ? 'border-brand-600 bg-brand-600 text-white'
              : 'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800'"
            @click="choixLien = o.valeur"
          >
            {{ o.libelle }}
          </button>
          <UButton
            icon="i-heroicons-check"
            :loading="enregistrementLien"
            :disabled="choixLien === lienActuel"
            @click="enregistrerLien"
          >
            Enregistrer
          </UButton>
        </div>
      </div>
      <div v-if="installees.length">
        <p class="text-sm font-semibold text-slate-900 dark:text-white">Versions ouvertes par les utilisateurs</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <UBadge v-for="v in installees" :key="v.cle" :color="v.code >= (actuelle?.version_code_min || 0) ? 'green' : 'red'" variant="soft">
            {{ v.nom }} ({{ v.code }}) : {{ v.nombre }} utilisateur{{ v.nombre > 1 ? 's' : '' }} · {{ v.code >= (actuelle?.version_code_min || 0) ? 'à jour' : 'sous le minimum' }}
          </UBadge>
        </div>
        <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">Le détail par utilisateur est dans le tableau en haut de cette page.</p>
      </div>
    </section>

    <!-- Publication -->
    <section class="admin-surface space-y-4 p-5" aria-labelledby="titre-publication">
      <div>
        <h3 id="titre-publication" class="text-base font-semibold text-slate-900 dark:text-white">Fichier de la nouvelle version (APK direct)</h3>
        <p class="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          L’APK publié ici sert aux téléphones installés sans le Play Store. Il annonce aussi la nouvelle version dans l’app (bandeau, puis écran obligatoire).
          Le Play Store se met à jour séparément, dans la Play Console (guide « Publier une mise à jour ») : publiez l’AAB là-bas avant de rendre la version obligatoire.
        </p>
      </div>

      <div>
        <label for="publier-version-fichier" class="block text-sm font-medium text-slate-700 dark:text-slate-200">Fichier APK (version finale signée)</label>
        <input
          id="publier-version-fichier"
          ref="champFichier"
          type="file"
          aria-describedby="publier-version-fichier-aide"
          accept=".apk,application/vnd.android.package-archive"
          class="mt-1 block w-full rounded-md text-sm text-slate-700 file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-solid file:border-slate-300 file:bg-white file:px-4 file:py-2 file:text-sm file:font-semibold file:text-slate-700 hover:file:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-300 dark:file:border-slate-600 dark:file:bg-slate-800 dark:file:text-slate-200"
          @change="choisir"
        >
        <p id="publier-version-fichier-aide" class="mt-2 text-sm text-slate-600 dark:text-slate-300">Le fichier de la nouvelle version, nommé friesland-bonnet-rouge-&lt;version&gt;-release.apk.</p>
      </div>

      <ChargementContenu v-if="lecture" variante="compact" libelle="Lecture de l’APK…" />
      <UAlert v-if="erreurFichier" color="red" variant="soft" icon="i-heroicons-exclamation-circle" title="Fichier refusé" :description="erreurFichier" />

      <div v-if="manifeste" class="rounded-md border border-slate-200 p-4 dark:border-slate-700">
        <p class="text-sm text-slate-900 dark:text-white">
          Version <strong>{{ manifeste.versionName }}</strong> · numéro interne <strong class="tabular-nums">{{ manifeste.versionCode }}</strong>
        </p>
        <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Identifiant de l’application : <span class="font-mono">{{ manifeste.package }}</span></p>
        <ul v-if="blocages.length" class="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700 dark:text-red-300">
          <li v-for="b in blocages" :key="b">{{ b }}</li>
        </ul>
      </div>

      <div v-if="manifeste && !blocages.length" class="space-y-3">
        <p class="text-sm text-slate-700 dark:text-slate-200">
          Bouton « mise à jour » de l’app après publication : <strong>{{ choixLien === 'apk' ? 'APK direct' : 'Play Store' }}</strong>
          <span class="text-slate-500 dark:text-slate-400">(réglage ci-dessus).</span>
        </p>
        <UCheckbox v-model="obligatoire" name="obligatoire" label="Rendre cette version obligatoire" help="Les téléphones en version plus ancienne seront bloqués sur l’écran de mise à jour. À cocher seulement quand la version est aussi en ligne sur le Play Store." />
        <UFormGroup v-if="obligatoire" label="Message affiché sur l’écran de mise à jour" help="Facultatif.">
          <UInput v-model="message" placeholder="Une nouvelle version est disponible : installez-la pour continuer." />
        </UFormGroup>
        <UButton icon="i-heroicons-cloud-arrow-up" :loading="envoi" :disabled="envoi" @click="publier">
          Publier {{ manifeste.versionName }}{{ obligatoire ? ' (obligatoire)' : '' }}
        </UButton>
        <p v-if="etape" class="text-sm text-slate-600 dark:text-slate-300" aria-live="polite">{{ etape }}</p>
      </div>
    </section>

    <AdminConfirmation v-bind="confirmation" @confirmer="confirmer" @annuler="annuler" />
  </div>
</template>

<script setup lang="ts">
import { estLienPlayStore, lireManifesteApk, NOM_APK_LATEST, PACKAGE_APP, URL_PLAY_STORE, type ManifesteApk } from '~/utils/apkManifest'
import { messageUtilisateur } from '~/utils/supabaseErrors'

const supabase = useSupabaseClient()
const toast = useToast()
const { confirmation, demanderConfirmation, confirmer, annuler } = useConfirmation()

const actuelle = ref<any>(null)
const installees = ref<{ cle: string, nom: string, code: number, nombre: number }[]>([])
const chargement = ref(false)

const champFichier = ref<HTMLInputElement | null>(null)
const fichier = ref<File | null>(null)
const manifeste = ref<ManifesteApk | null>(null)
const lecture = ref(false)
const erreurFichier = ref('')
const obligatoire = ref(false)
const message = ref('')
const envoi = ref(false)
const etape = ref('')

// Lien du bouton de mise à jour de l'app (version_app.url_telechargement).
type ChoixLien = 'play' | 'apk'
const OPTIONS_LIEN: { valeur: ChoixLien, libelle: string }[] = [
  { valeur: 'play', libelle: 'Play Store' },
  { valeur: 'apk', libelle: 'APK direct' },
]
const urlApkDirect = computed(() => actuelle.value?.version_code_dispo || actuelle.value?.url_telechargement
  ? supabase.storage.from('apk').getPublicUrl(NOM_APK_LATEST).data.publicUrl
  : null)
const lienActuel = computed<ChoixLien | null>(() => {
  const url = actuelle.value?.url_telechargement
  if (!url) return null
  return estLienPlayStore(url) ? 'play' : 'apk'
})
const choixLien = ref<ChoixLien>('play')
watch(lienActuel, (v) => { choixLien.value = v || 'play' }, { immediate: true })
const enregistrementLien = ref(false)

function libelleLien(url: string | null | undefined) {
  if (!url) return 'Aucun lien'
  return estLienPlayStore(url) ? 'Play Store' : 'APK direct'
}

async function enregistrerLien() {
  const url = choixLien.value === 'play' ? URL_PLAY_STORE : urlApkDirect.value
  if (!url) return
  enregistrementLien.value = true
  try {
    const { error } = await (supabase.from('version_app') as any)
      .update({ url_telechargement: url, updated_at: new Date().toISOString() })
      .eq('plateforme', 'android')
    if (error) throw error
    toast.add({
      title: choixLien.value === 'play' ? 'Mise à jour par le Play Store' : 'Mise à jour par l’APK direct',
      description: 'Le bouton de mise à jour de l’app ouvre ce lien dès le prochain lancement.',
      color: 'green',
    })
    await charger()
  }
  catch (e: any) {
    toast.add({ title: 'Lien non enregistré', description: messageUtilisateur(e), color: 'red' })
  }
  finally {
    enregistrementLien.value = false
  }
}

const derniereCode = computed(() => Math.max(actuelle.value?.version_code_dispo || 0, actuelle.value?.version_code_min || 0))
const blocages = computed(() => {
  const m = manifeste.value
  if (!m) return []
  const out: string[] = []
  if (m.package !== PACKAGE_APP) out.push(`Ce fichier n’est pas l’application Bonnet Rouge (identifiant ${m.package}).`)
  if (!m.versionName || !/^\d+\.\d+\.\d+$/.test(m.versionName)) out.push(`Le nom de version « ${m.versionName} » n’est pas lisible (attendu : 1.0.12, par exemple).`)
  if (!Number.isInteger(m.versionCode)) out.push('Le numéro interne de la version n’est pas lisible.')
  else if (m.versionCode <= derniereCode.value) out.push(`Le numéro interne ${m.versionCode} n’est pas supérieur à celui de la dernière version publiée (${derniereCode.value}) : il faut un fichier compilé avec un numéro plus élevé.`)
  return out
})

async function charger() {
  chargement.value = true
  try {
    let { data, error } = await (supabase.from('version_app') as any).select('*').eq('plateforme', 'android').maybeSingle()
    if (error) throw error
    actuelle.value = data
    const { data: vues } = await (supabase.from('version_installee') as any).select('version_code, version_nom').eq('plateforme', 'android')
    const parVersion = new Map<string, { cle: string, nom: string, code: number, nombre: number }>()
    for (const v of (vues || []) as any[]) {
      const cle = `${v.version_code}`
      if (!parVersion.has(cle)) parVersion.set(cle, { cle, nom: v.version_nom || '?', code: v.version_code, nombre: 0 })
      parVersion.get(cle)!.nombre++
    }
    installees.value = [...parVersion.values()].sort((a, b) => b.code - a.code)
  }
  catch (e: any) {
    toast.add({ title: 'Version en service non chargée', description: messageUtilisateur(e), color: 'red' })
  }
  finally {
    chargement.value = false
  }
}

async function choisir(event: Event) {
  const f = (event.target as HTMLInputElement).files?.[0] || null
  fichier.value = f
  manifeste.value = null
  erreurFichier.value = ''
  etape.value = ''
  if (!f) return
  lecture.value = true
  try {
    manifeste.value = await lireManifesteApk(f)
  }
  catch (e: any) {
    console.error('[apk] lecture du manifeste', e)
    erreurFichier.value = 'Ce fichier n’est pas un APK lisible. Choisissez le fichier de la nouvelle version (extension .apk).'
  }
  finally {
    lecture.value = false
  }
}

async function publier() {
  const m = manifeste.value
  if (!fichier.value || !m || blocages.value.length) return
  if (obligatoire.value && !(await demanderConfirmation({
    titre: `Rendre la version ${m.versionName} obligatoire ?`,
    message: 'Les téléphones en version plus ancienne seront bloqués jusqu’à la mise à jour.',
    libelleAction: `Publier ${m.versionName} (obligatoire)`,
    destructif: false,
  }))) return
  envoi.value = true
  try {
    etape.value = 'Étape 1 sur 3 : préparation de l’envoi…'
    const { chemin, jeton } = await $fetch<{ chemin: string, jeton: string }>('/api/admin/apk/url-envoi', {
      method: 'POST', body: { versionName: m.versionName, versionCode: m.versionCode },
    })
    etape.value = `Étape 2 sur 3 : envoi de l’APK (${(fichier.value.size / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo)…`
    const { error } = await supabase.storage.from('apk').uploadToSignedUrl(chemin, jeton, fichier.value, {
      contentType: 'application/vnd.android.package-archive', cacheControl: '60',
    })
    if (error) throw error
    etape.value = 'Étape 3 sur 3 : vérification du fichier et publication…'
    const res = await $fetch<{ url: string, lienMiseAJour: string }>('/api/admin/apk/publier', {
      method: 'POST', body: { versionName: m.versionName, versionCode: m.versionCode, obligatoire: obligatoire.value, message: message.value, lien: choixLien.value },
    })
    etape.value = `Version publiée. APK direct : ${res.url}. Bouton de mise à jour de l’app : ${libelleLien(res.lienMiseAJour)}.`
    toast.add({
      title: `Version ${m.versionName} publiée`,
      description: obligatoire.value ? 'Elle est obligatoire : les anciennes versions sont bloquées.' : 'Les téléphones en 1.0.12 ou plus récente proposent la mise à jour sans bloquer.',
      color: 'green',
    })
    fichier.value = null
    manifeste.value = null
    obligatoire.value = false
    message.value = ''
    if (champFichier.value) champFichier.value.value = ''
    await charger()
  }
  catch (e: any) {
    etape.value = ''
    toast.add({ title: 'Version non publiée', description: messageUtilisateur(e), color: 'red' })
  }
  finally {
    envoi.value = false
  }
}

onMounted(charger)
</script>
