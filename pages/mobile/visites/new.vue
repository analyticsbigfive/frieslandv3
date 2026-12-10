<template>
  <div class="mobile-page">
    <div v-if="draftSavedAt" class="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200" role="status" aria-live="polite">
      <UIcon name="i-heroicons-cloud-arrow-down" class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span class="truncate">Brouillon sauvegardé automatiquement{{ draftSavedLabel ? ` à ${draftSavedLabel}` : '' }}</span>
    </div>
    <div v-if="preselectionLabel" class="mx-4 mt-3 flex items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-100">
      <span class="min-w-0 truncate"><strong>Présélectionné :</strong> {{ preselectionLabel }}</span>
      <button type="button" class="shrink-0 font-semibold underline underline-offset-2" @click="clearPreselection">Modifier</button>
    </div>
    <div v-if="previousVisit" class="mx-4 mt-3 flex items-center justify-between gap-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900 dark:border-violet-900/60 dark:bg-violet-950/30 dark:text-violet-100">
      <span class="min-w-0 truncate">Dernière visite disponible pour ce PDV ({{ previousVisitDateLabel }}).</span>
      <button type="button" class="shrink-0 font-semibold underline underline-offset-2" @click="showPreviousVisitConfirm = true">Reprendre</button>
    </div>
    <p v-else-if="previousVisitLoading" class="mx-4 mt-2 text-xs text-gray-400">Recherche de la dernière visite…</p>
    <div v-if="quickCategory" class="mx-4 mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
      <span class="mr-auto"><strong>{{ quickCategoryLabel }}</strong> · actions rapides (aucune donnée n’est modifiée sans clic).</span>
      <button type="button" class="rounded-md border border-amber-300 px-2 py-1 font-semibold transition hover:bg-amber-100 active:scale-[0.98]" @click="setCategoryPreset(quickCategory, 'zero')">Tout à 0</button>
      <button type="button" class="rounded-md bg-amber-500 px-2 py-1 font-semibold text-white transition hover:bg-amber-600 active:scale-[0.98]" @click="setCategoryPreset(quickCategory, 'threshold')">Seuils respectés</button>
    </div>
    <div v-if="visitWarnings.length" class="mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200" role="status">
      <p class="font-semibold">Points à vérifier avant l’enregistrement</p>
      <ul class="mt-1 list-inside list-disc space-y-0.5">
        <li v-for="warning in visitWarnings" :key="warning">{{ warning }}</li>
      </ul>
    </div>
    <FormWizard
      v-model="currentTab"
      :steps="wizardSteps"
      :step-states="stepStates"
      :saving="saving"
      submit-label="Enregistrer la visite"
      @submit="handleSave"
      @cancel="handleCancel"
      @step-change="onStepChange"
      @invalid="onEtapeIncomplete"
    >
      <!-- STEP: Général -->
      <template #general>
        <div class="space-y-5">
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">PDV *</label>
            <USelectMenu
              v-model="form.pdv_id"
              :options="pdvOptions"
              :loading="pdvLoading"
              :placeholder="pdvLoading ? 'Chargement des PDV…' : 'Sélectionner un PDV'"
              searchable
              searchable-placeholder="Rechercher..."
              option-attribute="label"
              value-attribute="value"
              size="lg"
            >
              <!-- Liste ouverte avant l'arrivée des PDV : squelette, pas « vide ». -->
              <template #empty>
                <ChargementContenu
                  v-if="pdvLoading"
                  variante="lignes"
                  :nombre="4"
                  libelle="Chargement de vos PDV…"
                  :progression="pdvRecus || null"
                  unite="PDV"
                  class="px-1 py-1 text-left"
                />
                <span v-else>Aucun PDV dans votre périmètre.</span>
              </template>
              <template #option-empty="{ query }">
                <span v-if="pdvLoading">Recherche dans les {{ pdvRecus.toLocaleString('fr-FR') }} PDV déjà reçus… la liste continue de se charger.</span>
                <span v-else>Aucun PDV pour « {{ query }} ».</span>
              </template>
            </USelectMenu>
            <Transition
              leave-active-class="transition-opacity duration-500"
              leave-to-class="opacity-0"
            >
              <ChargementContenu
                v-if="pdvLoading"
                variante="barre"
                libelle="Chargement de vos PDV…"
                :progression="pdvRecus || null"
                unite="PDV"
                class="mt-2"
              />
            </Transition>
            <div
              v-if="pdvErreur"
              class="mt-2 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
              role="alert"
            >
              <span>Impossible de charger les PDV. {{ pdvErreur }}</span>
              <UButton size="xs" color="red" variant="soft" icon="i-heroicons-arrow-path" @click="chargerListePdv">
                Réessayer
              </UButton>
            </div>
            <!-- Canal du PDV sélectionné (GT / MT) -->
            <div v-if="selectedPDV" class="mt-2 flex items-center gap-2">
              <span
                class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold"
                :class="isMT ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300' : 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'"
              >
                {{ isMT ? 'Modern Trade (MT)' : 'General Trade (GT)' }}
              </span>
              <span class="text-xs text-gray-400">{{ typePdvLabel(selectedPDV.sous_categorie_pdv) || 'Type non renseigné' }}</span>
            </div>
            <!-- PDV déjà vu ce mois-ci : dit AVANT la visite qu'elle ne comptera pas. -->
            <div
              v-if="dejaVuMessage"
              class="mt-2 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
              role="alert"
            >
              <UIcon name="i-heroicons-exclamation-triangle" class="mt-0.5 h-5 w-5 shrink-0" />
              <span>{{ dejaVuMessage }} Vous pouvez choisir un autre PDV.</span>
            </div>
            <div class="mt-2 flex items-center justify-between gap-2">
              <p class="text-xs text-gray-400">Les suggestions ne remplacent jamais votre choix.</p>
              <button type="button" class="shrink-0 text-xs font-semibold text-fc-red underline underline-offset-2 disabled:opacity-50" :disabled="nearestPdvLoading || pdvLoading" @click="suggestNearestPdv">
                {{ pdvLoading ? 'Chargement des PDV…' : nearestPdvLoading ? 'Recherche GPS…' : 'PDV le plus proche' }}
              </button>
            </div>
            <p v-if="formError" class="mt-2 text-sm font-medium text-red-600" role="alert">
              {{ formError }}
            </p>
            <div v-if="canCreatePDV" class="mt-2 flex justify-end">
              <UButton
                size="xs"
                variant="soft"
                icon="i-heroicons-plus"
                @click="showCreatePDV = true"
              >
                PDV introuvable ? Créer un PDV
              </UButton>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Date *</label>
            <UInput v-model="form.date_visite" type="datetime-local" size="lg" />
          </div>

          <!-- SSF (merchandisers d'agence) : vendeur du distributeur présent à la visite (routing mensuel). -->
          <div v-if="estAtom">
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">SSF (avec qui)</label>
            <USelect v-model="ssfSelection" :options="optionsSsf" placeholder="Choisir le SSF" size="lg" />
            <UInput v-if="ssfSelection === 'autre'" v-model="form.ssf_brut" class="mt-2" size="lg" placeholder="Nom du SSF" maxlength="80" />
            <p v-if="ssfPrevu" class="mt-1 text-xs text-gray-400">
              SSF du jour : {{ ssfPrevu.ssf_nom }}<template v-if="ssfPrevu.ssf_telephone"> · {{ ssfPrevu.ssf_telephone }}</template>
            </p>
            <p
              v-if="horsSousZone"
              class="mt-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
              role="status"
            >
              Ce PDV n'est pas dans les quartiers de {{ nomSsfChoisi }} ({{ sousZoneChoisie }}). La visite peut être enregistrée : vérifiez le PDV ou le SSF.
            </p>
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email du compte *</label>
            <UInput :model-value="userEmail" disabled size="lg" />
            <p class="mt-1 text-xs text-gray-400">Enregistré automatiquement avec la visite.</p>
          </div>
        </div>
      </template>

      <!-- STEPS : une étape par catégorie de produits du catalogue (admin :
           Référentiels › Produits du formulaire). Clés de visites.data
           inchangées : produits.<catégorie>.quantites.<sku>. -->
      <template v-for="cat in categoriesProduits" :key="cat.key" #[cat.key]>
        <div class="space-y-4">
          <div class="flex items-center gap-3 mb-4">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center" :class="presentationCategorie(cat).fond">
              <span class="text-lg font-bold" :class="presentationCategorie(cat).texte">{{ presentationCategorie(cat).initiale }}</span>
            </div>
            <div>
              <h3 class="text-base font-bold text-gray-900 dark:text-gray-100">{{ presentationCategorie(cat).titre }}</h3>
              <p class="text-xs text-gray-400">{{ presentationCategorie(cat).sousTitre }}</p>
            </div>
          </div>

          <div class="bg-white dark:bg-gray-800 rounded-xl p-4 space-y-1 shadow-sm">
            <div class="pb-3 mb-1 border-b border-gray-100 dark:border-gray-700">
              <div class="flex items-center justify-between gap-3">
                <label class="text-sm font-medium text-gray-600 dark:text-gray-300">Prix respectés ?</label>
                <div class="w-36 shrink-0"><ToggleYesNo v-model="blocProduit(cat.key).prix_respectes" /></div>
              </div>
            </div>
            <h4 class="text-sm font-bold text-gray-800 dark:text-gray-100 mb-1">Quantités par produit</h4>
            <p class="text-xs text-gray-400 mb-2">Quantité en rayon. 0 = rupture. La présence est déduite des quantités.</p>
            <SkuQuantityInput
              v-for="prod in cat.skus"
              :key="prod.key"
              :label="prod.label"
              :seuil="getSeuil(cat.key, prod.key)"
              :model-value="blocProduit(cat.key).quantites?.[prod.key]"
              :show-facings="isMT && !!cat.facings"
              :facings="blocProduit(cat.key).facings?.[prod.key]"
              @update:model-value="setQty(cat.key, prod.key, $event)"
              @update:facings="setFacings(cat.key, prod.key, $event)"
            />
          </div>
        </div>
      </template>

      <!-- STEP: Concurrence -->
      <template #concurrence>
        <div class="space-y-6">
          <div class="bg-white dark:bg-gray-800 rounded-xl p-4 space-y-3 shadow-sm">
            <h3 class="text-sm font-bold text-gray-800 dark:text-gray-100">Présence de concurrents *</h3>
            <ToggleYesNo v-model="form.concurrence.presence_concurrents" />
          </div>

          <template v-if="form.concurrence.presence_concurrents">
            <!-- Une carte par famille ; les marques viennent du référentiel
                 marque_concurrente (réunion du 23 juillet), plus de liste en dur. -->
            <div v-for="fam in famillesConcurrence" :key="fam.key" class="bg-white dark:bg-gray-800 rounded-xl p-4 space-y-3 shadow-sm">
              <h4 class="text-sm font-bold text-gray-700 dark:text-gray-300">{{ fam.label }} présent? *</h4>
              <ToggleYesNo v-model="form.concurrence[fam.key].present" />
              <template v-if="form.concurrence[fam.key].present">
                <ConcurrentActivite
                  v-model:en-activite="form.concurrence[fam.key].en_activite"
                  v-model:action="form.concurrence[fam.key].action_concurrence"
                />
                <div v-for="marque in marquesConcurrence[fam.key] || []" :key="marque.code" class="space-y-2">
                  <div class="space-y-1">
                    <label class="text-sm font-medium text-gray-600">{{ marque.nom }} présent? *</label>
                    <ToggleStatus v-model="form.concurrence[fam.key][marque.code]" />
                  </div>
                  <!-- SKU de la marque (lot 6) : relevé par grammage. La marque
                       passe à « Présent » dès qu'un SKU l'est (voir submitVisite). -->
                  <div
                    v-if="skusDeMarque(fam.key, marque.code).length"
                    class="ml-3 space-y-2 border-l-2 border-gray-100 pl-3 dark:border-gray-700"
                  >
                    <div v-for="sku in skusDeMarque(fam.key, marque.code)" :key="sku.code" class="space-y-1">
                      <label class="flex items-center gap-2 text-xs font-medium text-gray-500">
                        <img v-if="sku.image_url" :src="sku.image_url" alt="" class="h-6 w-6 rounded object-cover" />
                        {{ sku.libelle }}
                      </label>
                      <ToggleStatus v-model="skusForm(fam.key)[sku.code]" />
                    </div>
                  </div>
                </div>
                <div class="space-y-1">
                  <label class="text-sm font-medium text-gray-600">Autre *</label>
                  <ToggleStatus v-model="form.concurrence[fam.key].autre" />
                </div>
                <div v-if="form.concurrence[fam.key].autre === 'Présent'" class="space-y-1">
                  <label class="text-sm font-medium text-gray-600">Nom du concurrent {{ fam.key.toUpperCase() }} *</label>
                  <UInput v-model="form.concurrence[fam.key].nom_concurrent" placeholder="Nom du concurrent" size="lg" />
                </div>
              </template>
            </div>

            <!-- Concurrents hors liste, saisis librement (réunion du 23 juillet) -->
            <ConcurrentsLibres v-model="form.concurrence.autres" />
          </template>
        </div>
      </template>

      <!-- STEP: Visibilité -->
      <template #visibilite>
        <div class="space-y-4">
          <div v-if="visibilitySegment" class="rounded-2xl bg-slate-900 p-4 text-white shadow-sm">
            <p class="text-xs font-medium uppercase tracking-wide text-white/60">Standard applicable</p>
            <div class="mt-1 flex items-center justify-between gap-3">
              <div>
                <h3 class="text-lg font-bold">{{ visibilitySegmentLabel }}</h3>
                <p class="mt-1 text-xs text-white/70">Relevez chaque élément observé. Les éléments optionnels sont suivis mais ne bloquent pas le KPI.</p>
              </div>
              <UIcon name="i-heroicons-eye" class="h-8 w-8 shrink-0 text-white/50" />
            </div>
          </div>

          <template v-if="visibilitySegment">
            <div
              v-for="section in visibilitySections"
              :key="section.key"
              class="rounded-2xl bg-white p-4 shadow-sm dark:bg-gray-800"
            >
              <div class="mb-4 flex items-center gap-3">
                <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-fc-red dark:bg-red-950/30">
                  <UIcon :name="section.icon" class="h-5 w-5" />
                </div>
                <div>
                  <h3 class="text-base font-bold text-gray-900 dark:text-gray-100">{{ section.label }}</h3>
                  <p class="text-xs text-gray-400">{{ section.items.length }} élément(s) à contrôler</p>
                </div>
              </div>

              <div class="divide-y divide-gray-100 dark:divide-gray-700">
                <div
                  v-for="item in section.items"
                  :key="`${item.segment}-${item.code}`"
                  class="flex min-h-14 items-center justify-between gap-3 py-3"
                >
                  <div class="min-w-0">
                    <p class="text-sm font-medium text-gray-800 dark:text-gray-100">{{ item.nom }}</p>
                    <p v-if="item.optionnel" class="mt-0.5 text-xs text-amber-600">Optionnel — suivi uniquement</p>
                  </div>
                  <ToggleYesNo v-model="form.visibilite.standards[item.code]" />
                </div>
              </div>
            </div>

            <div class="rounded-2xl bg-white p-4 shadow-sm dark:bg-gray-800">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <h3 class="text-base font-bold text-gray-900 dark:text-gray-100">Promotion en cours</h3>
                  <p class="mt-1 text-xs text-gray-400">Activez uniquement si ce PDV bénéficie d’une promotion aujourd’hui.</p>
                </div>
                <ToggleYesNo v-model="form.visibilite.promotion_applicable" />
              </div>

              <div v-if="form.visibilite.promotion_applicable" class="mt-4 divide-y divide-gray-100 border-t border-gray-100 dark:divide-gray-700 dark:border-gray-700">
                <div
                  v-for="item in promotionElements"
                  :key="`${item.segment}-${item.code}`"
                  class="flex min-h-14 items-center justify-between gap-3 py-3"
                >
                  <p class="text-sm font-medium text-gray-800 dark:text-gray-100">{{ item.nom }}</p>
                  <ToggleYesNo v-model="form.visibilite.standards[item.code]" />
                </div>
              </div>
            </div>
          </template>

          <div v-else class="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-900/20">
            <p class="text-sm font-semibold text-amber-900 dark:text-amber-100">Aucun standard paramétré pour ce type de PDV</p>
            <p class="mt-1 text-xs text-amber-700 dark:text-amber-300">
              Le type « {{ typePdvLabel(selectedPDV?.sous_categorie_pdv) || 'non renseigné' }} » n’est lié à aucune matrice de visibilité.
              La visite sera enregistrée, mais aucun niveau Perfect Store ne sera attribué avant son paramétrage dans Dashboard → Perfect Store → Standards.
            </p>
          </div>

          <div class="rounded-2xl bg-white p-4 shadow-sm dark:bg-gray-800">
            <h3 class="text-lg font-bold text-gray-800 dark:text-gray-100 mb-2">Visibilité concurrence</h3>
            <div class="space-y-1">
              <label class="text-sm font-medium text-gray-700 dark:text-gray-300">Présence de visibilité *</label>
              <ToggleYesNo v-model="form.visibilite.concurrence.presence_visibilite" />
            </div>

            <template v-if="form.visibilite.concurrence.presence_visibilite">
              <!-- Marques du référentiel marque_concurrente (lot 6) : une marque
                   ajoutée dans les Référentiels apparaît ici sans redéploiement. -->
              <div v-for="item in visibConcurrenceItems" :key="item.key" class="space-y-1">
                <label class="text-sm font-medium text-gray-600">{{ item.label }} *</label>
                <ToggleYesNo v-model="visibConcForm(item.emplacement)[item.cle]" />
              </div>
            </template>
          </div>
        </div>
      </template>

      <!-- STEP: Actions -->
      <template #actions>
        <div class="space-y-4">
          <div class="bg-white dark:bg-gray-800 rounded-xl p-4 space-y-4 shadow-sm">
            <div v-for="action in actionItems" :key="action.key" class="space-y-2">
              <h3 class="text-sm font-bold text-gray-800 dark:text-gray-100">{{ action.label }} *</h3>
              <ToggleYesNo v-model="form.actions[action.key]" />
            </div>
          </div>
          <!-- Déploiement : ce qui a été posé ou commandé PENDANT la visite (facultatif). -->
          <div class="bg-white dark:bg-gray-800 rounded-xl p-4 space-y-3 shadow-sm">
            <div>
              <h3 class="text-sm font-bold text-gray-800 dark:text-gray-100">Déploiement</h3>
              <p class="text-xs text-gray-400">Ce que vous avez posé ou fait commander aujourd'hui. Laissez à 0 si rien.</p>
            </div>
            <p class="text-xs font-semibold uppercase tracking-wide text-gray-500">Matériel posé<span v-if="totalPoses"> · {{ totalPoses }}</span></p>
            <div v-for="el in ELEMENTS_POSE" :key="el.cle" class="flex items-center justify-between gap-3">
              <span class="text-sm text-gray-700 dark:text-gray-200">{{ el.libelle }}</span>
              <div class="flex items-center gap-2">
                <UButton icon="i-heroicons-minus" color="gray" variant="soft" size="sm" :aria-label="`Retirer une pose ${el.libelle}`" @click="ajusterPose(el.cle, -1)" />
                <UInput v-model.number="form.deploiement.poses[el.cle]" type="number" inputmode="numeric" min="0" class="w-16" :ui="{ base: 'text-center' }" placeholder="0" />
                <UButton icon="i-heroicons-plus" color="gray" variant="soft" size="sm" :aria-label="`Ajouter une pose ${el.libelle}`" @click="ajusterPose(el.cle, 1)" />
              </div>
            </div>
            <div class="border-t border-gray-100 dark:border-gray-700 pt-3 space-y-3">
              <div v-for="c in COMPTEURS_DEPLOIEMENT" :key="c.key" class="flex items-center justify-between gap-3">
                <span class="text-sm text-gray-700 dark:text-gray-200">{{ c.label }}</span>
                <div class="flex items-center gap-2">
                  <UButton icon="i-heroicons-minus" color="gray" variant="soft" size="sm" :aria-label="`${c.label} : moins un`" @click="ajusterCompteur(c.key, -1)" />
                  <UInput v-model.number="form.deploiement[c.key]" type="number" inputmode="numeric" min="0" class="w-16" :ui="{ base: 'text-center' }" placeholder="0" />
                  <UButton icon="i-heroicons-plus" color="gray" variant="soft" size="sm" :aria-label="`${c.label} : plus un`" @click="ajusterCompteur(c.key, 1)" />
                </div>
              </div>
            </div>
          </div>
          <div class="bg-white dark:bg-gray-800 rounded-xl p-4 space-y-2 shadow-sm">
            <h3 class="text-sm font-bold text-gray-800 dark:text-gray-100">Commentaire</h3>
            <p class="text-xs text-gray-400">Remarques libres : propriétaire absent, rupture signalée, promesse de commande…</p>
            <UTextarea v-model="form.commentaires" :rows="3" :maxlength="1000" placeholder="Votre commentaire (optionnel)" />
          </div>
        </div>
      </template>

      <!-- STEP: Photos -->
      <template #photos>
        <div class="space-y-4">
          <div class="flex items-center gap-3 mb-4">
            <div class="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center">
              <UIcon name="i-heroicons-camera" class="w-5 h-5 text-fc-red" />
            </div>
            <div>
              <h3 class="text-base font-bold text-gray-900 dark:text-gray-100">Photos du PDV</h3>
              <p class="text-xs text-gray-400">Prenez des photos du rayon et de la visibilité</p>
            </div>
          </div>

          <!-- Camera capture -->
          <div class="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm space-y-4">
            <button
              type="button"
              class="flex min-h-[150px] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 py-8 transition-colors hover:border-fc-red hover:bg-red-50 active:bg-red-100 dark:border-gray-600 dark:hover:bg-red-950/20"
              aria-label="Prendre une photo ou importer depuis la galerie"
              @click="triggerCamera"
            >
              <UIcon name="i-heroicons-camera" class="w-10 h-10 text-gray-400 mb-2" />
              <span class="text-sm font-medium text-gray-600">Prendre une photo</span>
              <span class="text-xs text-gray-400 mt-1">ou importer depuis la galerie</span>
            </button>
            <input
              ref="cameraInput"
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              class="hidden"
              @change="onPhotosSelected"
            />

            <!-- Thumbnails -->
            <div v-if="form.images.length > 0" class="grid grid-cols-3 gap-2">
              <div
                v-for="(img, idx) in photoThumbnails"
                :key="idx"
                class="relative group"
              >
                <img
                  :src="img"
                  :alt="`Photo ${idx + 1} du point de vente`"
                  class="h-24 w-full rounded-lg border border-gray-200 object-cover dark:border-gray-600"
                />
                <button
                  type="button"
                  class="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-white shadow-md transition-colors hover:bg-red-700"
                  :aria-label="`Retirer la photo ${idx + 1}`"
                  @click="removePhoto(idx)"
                >
                  <UIcon name="i-heroicons-x-mark" class="h-5 w-5" />
                </button>
              </div>
            </div>

            <p class="text-xs text-gray-400 text-center">
              {{ form.images.length }} photo{{ form.images.length !== 1 ? 's' : '' }} ajoutée{{ form.images.length !== 1 ? 's' : '' }}
            </p>
          </div>
        </div>
      </template>
    </FormWizard>

    <!-- Save Overlay -->
    <SaveOverlay
      :visible="showSaveOverlay"
      :status="saveStatus"
      :progress="saveProgress"
      saving-title="Enregistrement de la visite"
      saving-message="Synchronisation des données..."
      success-title="Visite enregistrée"
      success-message="Les données ont été sauvegardées avec succès."
      @update:visible="showSaveOverlay = $event"
      @closed="onSaveComplete"
      @retry="persistVisit()"
    />

    <!-- Modals -->
    <PDVQuickCreateModal
      v-model="showCreatePDV"
      :pdv-connus="pdvList"
      @created="handlePDVCreated"
      @existant="handlePdvExistant"
    />

    <UModal v-model="showConfirmDevant" prevent-close>
      <div class="p-6 text-center">
        <div class="w-16 h-16 mx-auto mb-4 bg-amber-50 rounded-full flex items-center justify-center dark:bg-amber-950/40">
          <UIcon name="i-heroicons-map-pin" class="w-8 h-8 text-amber-500" />
        </div>
        <p class="text-base text-gray-700 dark:text-gray-200 mb-2">
          Vous êtes à {{ distanceConfirmation }} m de la position enregistrée de ce point de vente.
        </p>
        <h3 class="text-lg font-bold text-gray-900 dark:text-gray-100 mb-2">
          Êtes-vous bien devant {{ selectedPDV?.nom_pdv || 'ce point de vente' }} ?
        </h3>
        <p class="text-sm text-gray-500 dark:text-gray-400 mb-6">
          Si oui, votre position devient la nouvelle position de ce point de vente.
        </p>
        <div class="flex flex-col gap-3 sm:flex-row-reverse sm:justify-center">
          <UButton size="lg" color="red" icon="i-heroicons-check" class="justify-center" @click="confirmerDevant">
            Oui, je suis devant
          </UButton>
          <UButton size="lg" color="gray" variant="ghost" class="justify-center" @click="annulerDevant">
            Non, annuler
          </UButton>
        </div>
      </div>
    </UModal>

    <UModal v-model="showCancelConfirm">
      <div class="space-y-4 p-6">
        <div>
          <h3 class="text-lg font-bold text-gray-900 dark:text-gray-100">Annuler la visite ?</h3>
          <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Les informations non enregistrées seront perdues.
          </p>
        </div>
        <div class="flex justify-end gap-3">
          <UButton variant="ghost" @click="showCancelConfirm = false">Continuer la saisie</UButton>
          <UButton color="red" @click="confirmCancel">Annuler la visite</UButton>
        </div>
      </div>
    </UModal>

    <UModal v-model="showPreviousVisitConfirm">
      <div class="space-y-4 p-6">
        <div>
          <h3 class="text-lg font-bold text-gray-900 dark:text-gray-100">Reprendre la dernière visite ?</h3>
          <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">Les produits, la concurrence, la visibilité et les actions seront préremplis. Le PDV, la date et les photos actuelles sont conservés.</p>
        </div>
        <div class="flex justify-end gap-3">
          <UButton variant="ghost" @click="showPreviousVisitConfirm = false">Annuler</UButton>
          <UButton color="purple" @click="applyPreviousVisit">Reprendre les valeurs</UButton>
        </div>
      </div>
    </UModal>

    <UModal v-model="showReview">
      <div class="space-y-4 p-6">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-fc-red">Dernière vérification</p>
          <h3 class="mt-1 text-lg font-bold text-gray-900 dark:text-gray-100">Prêt à enregistrer la visite ?</h3>
          <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">Toutes les sections restent dans la visite. Vérifiez les éléments essentiels ci-dessous.</p>
        </div>
        <dl class="grid grid-cols-2 gap-2 text-sm">
          <div class="rounded-lg bg-gray-50 p-3 dark:bg-gray-800"><dt class="text-gray-500">PDV</dt><dd class="mt-1 font-semibold text-gray-900 dark:text-gray-100">{{ selectedPDV?.nom_pdv || 'Non sélectionné' }}</dd></div>
          <div class="rounded-lg bg-gray-50 p-3 dark:bg-gray-800"><dt class="text-gray-500">Produits renseignés</dt><dd class="mt-1 font-semibold text-gray-900 dark:text-gray-100">{{ reviewSummary.productCategories }} / {{ categoriesProduits.length }} catégories</dd></div>
          <div class="rounded-lg bg-gray-50 p-3 dark:bg-gray-800"><dt class="text-gray-500">SKU avec quantité</dt><dd class="mt-1 font-semibold text-gray-900 dark:text-gray-100">{{ reviewSummary.skus }}</dd></div>
          <div class="rounded-lg bg-gray-50 p-3 dark:bg-gray-800"><dt class="text-gray-500">Photos</dt><dd class="mt-1 font-semibold text-gray-900 dark:text-gray-100">{{ form.images.length }}</dd></div>
        </dl>
        <div class="flex justify-end gap-3">
          <UButton variant="ghost" @click="showReview = false">Revenir au formulaire</UButton>
          <UButton color="red" :loading="saving" @click="confirmReview">Confirmer et enregistrer</UButton>
        </div>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { getDefaultVisiteData } from '~/types'
import type { PDV, VisiteData, VisiteConcurrence, VisiteActions } from '~/types'
import { getSkus, quantityToLegacyStatus, categoryPresent, categoriesFormulaire, type ProductCategoryDef } from '~/utils/products'
import { statutMarqueDerive, concurrentLibreIncomplet } from '~/utils/concurrence'
import { estMerchandiserProgramme } from '~/utils/agences'
import { bornesDuMois, messageDejaVu } from '~/utils/dejaVuCeMois'
import { toIsoJour } from '~/utils/periode'
import { CATEGORIES_RELEVE, categorieRenseignee } from '~/utils/visiteCompletude'
import { ssfDuJour, pdvDansSousZone, libelleSousZone } from '~/utils/ssfTerrain'
import { ELEMENTS_POSE, deploiementVide, nettoyerDeploiement, entierPositif } from '~/utils/deploiement'
import { describeSupabaseError, estErreurReseau } from '~/utils/supabaseErrors'
import type { WizardStep } from '~/components/FormWizard.vue'
import type { PositionVisite } from '~/composables/useGpsVisite'
import type { VoisinPdv } from '~/utils/doublonPdv'

definePageMeta({
  middleware: ['auth', 'terrain-write'],
  layout: false,
})

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const authStore = useAuthStore()
const pdvStore = usePDVStore()
const routingStore = useRoutingStore()
const { haversineDistance } = useGeofencing()
// 1.0.17 : pas de position, pas de visite (ni hors ligne, ni sur une tablette
// sans puce GPS). L'écran d'aide GPS dit pourquoi et propose « Réessayer ».
const { exigerPosition, positionRecente } = useGpsVisite()
const { modeleAppareil } = useAppareil()
const { completeMission, geolocaliserPdv } = useRouting()
const { addToQueue, isOnline } = useOfflineSync()
const { uploadImages, compressImage } = useImageUpload()
const toast = useToast()
const router = useRouter()
const route = useRoute()
const { parametres } = useParametresApp()

// Routing context (pre-selected PDV from routing page)
const routingPdvId = computed(() => route.query.routing_pdv_id as string || '')
const preselectedPdvId = computed(() => route.query.pdv_id as string || '')

const currentTab = ref(0)
const saving = ref(false)
// Loin du repère du PDV : « Êtes-vous bien devant… ? » (plus de « Hors zone »).
const showConfirmDevant = ref(false)
const distanceConfirmation = ref(0)
const positionAConfirmer = ref<PositionVisite | null>(null)
const showCreatePDV = ref(false)
const showCancelConfirm = ref(false)
const formError = ref('')
const draftSavedAt = ref<Date | null>(null)
const draftReady = ref(false)
const preferredPdvSource = ref<'routing' | 'url' | 'draft' | 'last' | 'recent' | 'nearest' | ''>('')
const nearestPdvLoading = ref(false)
const previousVisit = ref<any | null>(null)
const previousVisitLoading = ref(false)
const showPreviousVisitConfirm = ref(false)
const showReview = ref(false)
// Keep the client id across save retries so a lost response cannot create duplicates.
const activeVisiteId = ref<string | null>(null)

// Save overlay state
const showSaveOverlay = ref(false)
const saveStatus = ref<'saving' | 'success' | 'error'>('saving')
const saveProgress = ref(0)

// Wizard steps — one per product type for Dispo & Prix.
// Les étapes produit sont filtrées par le paramètre categorie_releve (lot 6) :
// une catégorie désactivée dans l'admin (yaourt, céréales) disparaît du
// parcours, y compris hors ligne grâce au repli du composable.
// Catégories de produits du catalogue (base, cache hors ligne, sinon repli) :
// actives, dans l'ordre fixé dans l'admin.
const { charger: chargerCatalogue } = useCatalogueReleve()
// Sans produit actif, une catégorie n'a pas d'étape (voir categoriesFormulaire).
const categoriesProduits = computed<ProductCategoryDef[]>(() => categoriesFormulaire())
const ALL_WIZARD_STEPS = computed(() => [
  { key: 'general', label: 'Général', phase: 'Général' },
  ...categoriesProduits.value.map(c => ({ key: c.key, label: c.label, phase: 'Produits' })),
  { key: 'concurrence', label: 'Concurrence', phase: 'Visibilité & concurrence' },
  { key: 'visibilite', label: 'Visibilité', phase: 'Visibilité & concurrence' },
  { key: 'actions', label: 'Actions', phase: 'Actions & photos' },
  { key: 'photos', label: 'Photos', phase: 'Actions & photos' },
])
const { filtrer: filtrerCategoriesReleve, charger: chargerCategoriesReleve } = useCategoriesReleve()

// Présentation des catégories d'origine ; une catégorie créée dans l'admin
// prend son libellé et une présentation neutre.
const PRESENTATION_CATEGORIES: Record<string, { titre: string, sousTitre: string, fond: string, texte: string }> = {
  evap: { titre: 'EVAP — Évaporé', sousTitre: 'Disponibilité et prix des produits évaporés', fond: 'bg-red-50', texte: 'text-fc-red' },
  imp: { titre: 'IMP — Importé', sousTitre: 'Disponibilité et prix des produits importés', fond: 'bg-orange-50', texte: 'text-orange-600' },
  scm: { titre: 'SCM — Sweetened Condensed', sousTitre: 'Disponibilité et prix SCM', fond: 'bg-emerald-50', texte: 'text-emerald-600' },
  uht: { titre: 'UHT', sousTitre: 'Disponibilité et prix UHT', fond: 'bg-sky-50', texte: 'text-sky-600' },
  yaourt: { titre: 'YAOURT', sousTitre: 'Disponibilité et prix yaourts', fond: 'bg-pink-50', texte: 'text-pink-600' },
  cereales: { titre: 'CÉRÉALES', sousTitre: 'Quantités et prix céréales', fond: 'bg-cyan-50', texte: 'text-cyan-600' },
}
function presentationCategorie(cat: ProductCategoryDef) {
  const p = PRESENTATION_CATEGORIES[cat.key]
  return {
    titre: p?.titre || cat.label,
    sousTitre: p?.sousTitre || `Disponibilité et prix — ${cat.label}`,
    fond: p?.fond || 'bg-gray-100',
    texte: p?.texte || 'text-gray-600',
    initiale: (cat.label || cat.key).charAt(0).toUpperCase(),
  }
}

// Les étapes produit sont OBLIGATOIRES. Constat en base le 7 sept. 2026 : 17
// visites sur 6 098 depuis avril portaient une quantité, parce que ces étapes
// se traversaient sans rien saisir — et le score Perfect Store, la
// disponibilité et l'analyse des gaps se calculent uniquement à partir d'elles.
// Une quantité à 0 vaut réponse (« rupture ») : il suffit d'avoir touché un SKU.
const clesCategoriesProduits = computed(() => new Set(categoriesProduits.value.map(c => c.key)))
const wizardSteps = computed<WizardStep[]>(() =>
  filtrerCategoriesReleve(ALL_WIZARD_STEPS.value, s => s.key).map(s =>
    clesCategoriesProduits.value.has(s.key) || (CATEGORIES_RELEVE as readonly string[]).includes(s.key)
      ? { ...s, validate: () => categorieRenseignee((form.produits as any)[s.key]) }
      : s.key === 'concurrence'
        ? { ...s, validate: () => !concurrentLibreIncomplet(form.concurrence) }
        : s,
  ),
)

// Le wizard bloque la sortie de l'étape ; c'est ici qu'on dit pourquoi.
function onEtapeIncomplete(step: WizardStep) {
  if (step.key === 'concurrence') {
    signalerConcurrentIncomplet()
    return
  }
  toast.add({
    title: `${step.label} : quantités manquantes`,
    description: 'Saisissez au moins un produit. Une quantité à 0 vaut « rupture » et suffit.',
    color: 'orange',
    icon: 'i-heroicons-exclamation-triangle',
  })
}

// 1.0.22 : nom, catégorie et photo obligatoires pour un concurrent saisi librement.
function signalerConcurrentIncomplet(): boolean {
  const incomplet = concurrentLibreIncomplet(form.concurrence)
  if (!incomplet) return false
  const c = form.concurrence.autres?.[incomplet.index]
  const qui = String(c?.nom || '').trim() || `n° ${incomplet.index + 1}`
  toast.add({
    title: `Concurrent ${qui} : ${incomplet.manquants.join(', ')} manquant${incomplet.manquants.length > 1 ? 's' : ''}`,
    description: 'Pour chaque autre concurrent signalé, le nom, la catégorie et la photo sont obligatoires.',
    color: 'orange',
    icon: 'i-heroicons-exclamation-triangle',
  })
  return true
}

// Form state
const defaultData = getDefaultVisiteData()
const form = reactive({
  pdv_id: '',
  date_visite: new Date().toISOString().slice(0, 16),
  produits: defaultData.produits,
  concurrence: defaultData.concurrence,
  visibilite: defaultData.visibilite,
  actions: defaultData.actions,
  // Poses, affiches, branding, cartons (facultatif, utils/deploiement.ts).
  deploiement: deploiementVide(),
  commentaires: '',
  images: [] as File[],
  // SSF de la visite (Atom) : id de la liste, ou nom saisi (« autre »).
  ssf_id: null as number | null,
  ssf_brut: '',
})

// SSF (merchandisers d'agence) : par défaut celui du binôme ce jour-là (planning
// ssf_semaine, gardé hors ligne), modifiable ; « autre » pour un SSF absent de
// la liste. Un PDV hors des quartiers du binôme est signalé, sans bloquer.
const estAtom = computed(() => estMerchandiserProgramme(authStore.profile?.employeur))
const { semaine: semaineSsf, listeSsf, quartiers: quartiersSsf, chargerSemaine: chargerSemaineSsf, chargerListe: chargerListeSsf } = useSsfTerrain()
const ssfAutre = ref(false)
const ssfSelection = computed<string>({
  get: () => (form.ssf_id ? String(form.ssf_id) : ssfAutre.value ? 'autre' : ''),
  set: (v) => {
    ssfAutre.value = v === 'autre'
    form.ssf_id = v && v !== 'autre' ? Number(v) : null
    if (!ssfAutre.value) form.ssf_brut = ''
  },
})
const ssfPrevu = computed(() => {
  const jour = new Date(form.date_visite).getDay()
  return ssfDuJour(semaineSsf.value, Number.isNaN(jour) ? new Date().getDay() : jour, routingStore.todayRouting?.template_id)
})
const optionsSsf = computed(() => {
  const semaine = new Set(semaineSsf.value.map(l => l.ssf_id))
  const liste = [...listeSsf.value].sort((a, b) => Number(semaine.has(b.id)) - Number(semaine.has(a.id)) || a.nom.localeCompare(b.nom, 'fr'))
  // Un SSF prévu mais absent de la liste (cache incomplet) reste choisissable.
  for (const l of semaineSsf.value) if (!liste.some(s => s.id === l.ssf_id)) liste.unshift({ id: l.ssf_id, nom: l.ssf_nom, telephone: l.ssf_telephone, distributeur: l.distributeur })
  return [
    ...liste.map(s => ({ value: String(s.id), label: s.distributeur ? `${s.nom} — ${s.distributeur}` : s.nom })),
    { value: 'autre', label: 'Autre SSF (saisir le nom)' },
  ]
})
const nomSsfChoisi = computed(() => listeSsf.value.find(s => s.id === form.ssf_id)?.nom
  || semaineSsf.value.find(l => l.ssf_id === form.ssf_id)?.ssf_nom || 'ce SSF')
const sousZoneChoisie = computed(() => libelleSousZone(quartiersSsf.value, form.ssf_id))
const horsSousZone = computed(() => estAtom.value && pdvDansSousZone(selectedPDV.value, quartiersSsf.value, form.ssf_id) === false)
// SSF prévu proposé tant que l'agent n'a rien choisi (ni brouillon).
function proposerSsfPrevu() {
  if (!estAtom.value || form.ssf_id || ssfAutre.value || form.ssf_brut) return
  if (ssfPrevu.value) form.ssf_id = ssfPrevu.value.ssf_id
}
watch(ssfPrevu, proposerSsfPrevu)

// Marques concurrentes : référentiel partagé avec le dashboard, repli sur les
// marques historiques hors ligne (voir useMarquesConcurrentes).
const {
  parFamille: marquesConcurrence,
  skusParMarque,
  marquesVisibilite,
  charger: chargerMarquesConcurrence,
} = useMarquesConcurrentes()
const famillesConcurrence = FAMILLES_CONCURRENCE

function skusDeMarque(famille: string, marqueCode: string) {
  return skusParMarque.value[`${famille}:${marqueCode}`] || []
}

// Sous-objet `skus` d'une famille, créé à la demande : les brouillons et les
// visites reprises d'avant septembre 2026 ne l'ont pas.
function skusForm(famille: string): Record<string, string> {
  const bloc = form.concurrence[famille as keyof VisiteConcurrence] as any
  if (!bloc.skus) bloc.skus = {}
  return bloc.skus
}

// Idem pour la visibilité concurrence : `exterieure` / `interieure` par marque.
function visibConcForm(emplacement: 'exterieure' | 'interieure'): Record<string, boolean> {
  const conc = form.visibilite.concurrence as any
  if (!conc[emplacement] || typeof conc[emplacement] !== 'object') conc[emplacement] = {}
  return conc[emplacement]
}

// Chaque marque du référentiel doit exister dans le form avec le même défaut
// que les marques historiques (« En rupture ») : sans ça, un ToggleStatus sur
// une marque ajoutée après coup démarrerait sans valeur et la visite
// l'omettrait du relevé.
function initialiserDefautsConcurrence() {
  for (const fam of famillesConcurrence) {
    const bloc = form.concurrence[fam.key] as Record<string, unknown>
    for (const marque of marquesConcurrence.value[fam.key] || []) {
      if (bloc[marque.code] === undefined) bloc[marque.code] = 'En rupture'
    }
  }
  // Même garantie pour les SKU : chaque SKU du référentiel démarre « En rupture ».
  for (const [cle, liste] of Object.entries(skusParMarque.value)) {
    const famille = cle.split(':')[0]
    if (!famillesConcurrence.some(f => f.key === famille)) continue
    const skus = skusForm(famille)
    for (const sku of liste) {
      if (skus[sku.code] === undefined) skus[sku.code] = 'En rupture'
    }
  }
}
// Rejoué quand le référentiel arrive et après reprise d'un brouillon ou d'une
// visite précédente (ils remplacent form.concurrence d'un bloc).
watch([marquesConcurrence, skusParMarque], initialiserDefautsConcurrence, { immediate: true })

const draftKey = computed(() => `visit-draft:${user.value?.id || 'anonymous'}:${routingPdvId.value || 'new'}`)
const lastPdvKey = computed(() => `visit-last-pdv:${user.value?.id || 'anonymous'}`)
const recentPdvKey = computed(() => `visit-recent-pdvs:${user.value?.id || 'anonymous'}`)
const draftSavedLabel = computed(() => draftSavedAt.value
  ? draftSavedAt.value.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  : '')

function saveDraft() {
  if (!import.meta.client || !draftReady.value || !user.value?.id) return
  try {
    localStorage.setItem(draftKey.value, JSON.stringify({
      currentTab: currentTab.value,
      etape: wizardSteps.value[currentTab.value]?.key || null,
      pdv_id: form.pdv_id,
      date_visite: form.date_visite,
      produits: form.produits,
      concurrence: form.concurrence,
      visibilite: form.visibilite,
      actions: form.actions,
      deploiement: form.deploiement,
      commentaires: form.commentaires,
      ssf_id: form.ssf_id,
      ssf_brut: form.ssf_brut,
      ssf_autre: ssfAutre.value,
      savedAt: Date.now(),
    }))
    draftSavedAt.value = new Date()
  }
  catch {
    // Le parcours reste utilisable si le stockage local est indisponible.
  }
}

function restoreDraft() {
  if (!import.meta.client || !user.value?.id) return
  try {
    const raw = localStorage.getItem(draftKey.value)
    if (!raw) return
    const draft = JSON.parse(raw)
    if (!draft || typeof draft !== 'object') return
    if (draft.pdv_id) {
      form.pdv_id = draft.pdv_id
      preferredPdvSource.value = 'draft'
    }
    if (draft.date_visite) form.date_visite = draft.date_visite
    if (draft.produits) form.produits = draft.produits
    if (draft.concurrence) { form.concurrence = draft.concurrence; initialiserDefautsConcurrence() }
    if (draft.visibilite) form.visibilite = draft.visibilite
    if (draft.actions) form.actions = draft.actions
    if (draft.deploiement && typeof draft.deploiement === 'object') form.deploiement = { ...deploiementVide(), ...draft.deploiement, poses: { ...(draft.deploiement.poses || {}) } }
    if (typeof draft.commentaires === 'string') form.commentaires = draft.commentaires
    if ('ssf_id' in draft) form.ssf_id = typeof draft.ssf_id === 'number' ? draft.ssf_id : null
    if (typeof draft.ssf_brut === 'string') form.ssf_brut = draft.ssf_brut
    if (draft.ssf_autre === true) ssfAutre.value = true
    assurerBlocsProduits()
    const indexEtape = draft.etape ? wizardSteps.value.findIndex(s => s.key === draft.etape) : -1
    if (indexEtape >= 0) currentTab.value = indexEtape
    else if (Number.isInteger(draft.currentTab)) currentTab.value = Math.max(0, Math.min(wizardSteps.value.length - 1, draft.currentTab))
    draftSavedAt.value = draft.savedAt ? new Date(draft.savedAt) : new Date()
    toast.add({ title: 'Brouillon repris', description: 'Votre saisie précédente a été restaurée.', color: 'green', timeout: 3500 })
  }
  catch {
    localStorage.removeItem(draftKey.value)
  }
}

const preselectionLabel = computed(() => {
  if (!form.pdv_id || !preferredPdvSource.value) return ''
  const labels: Record<string, string> = {
    routing: 'PDV du parcours de tournée',
    url: 'PDV transmis par le lien',
    draft: 'PDV du brouillon sauvegardé',
    last: 'dernier PDV utilisé',
    recent: 'PDV récemment visité',
    nearest: 'PDV le plus proche selon le GPS',
  }
  return labels[preferredPdvSource.value] || ''
})

function clearPreselection() {
  preferredPdvSource.value = ''
  form.pdv_id = ''
}

async function suggestNearestPdv() {
  nearestPdvLoading.value = true
  try {
    // Position prise à l'ouverture du formulaire, sinon nouvelle recherche.
    const position = positionRecente() || await exigerPosition()
    if (!position) return
    const nearest = filteredPdvList.value
      .filter(pdv => Number.isFinite(Number(pdv.geolocation_lat)) && Number.isFinite(Number(pdv.geolocation_lng)))
      .map(pdv => ({ pdv, distance: haversineDistance(position.lat, position.lng, Number(pdv.geolocation_lat), Number(pdv.geolocation_lng)) }))
      .sort((a, b) => a.distance - b.distance)[0]
    if (!nearest) {
      toast.add({ title: 'Aucun PDV géolocalisé', description: 'Sélectionnez un PDV dans la liste.', color: 'amber' })
      return
    }
    form.pdv_id = nearest.pdv.pdv_id
    preferredPdvSource.value = 'nearest'
    toast.add({ title: 'PDV le plus proche sélectionné', description: `${nearest.pdv.nom_pdv} · ${Math.round(nearest.distance)} m`, color: 'green', timeout: 3000 })
  }
  finally {
    nearestPdvLoading.value = false
  }
}

function rememberPdv(pdvId: string) {
  if (!import.meta.client || !pdvId || !user.value?.id) return
  try {
    localStorage.setItem(lastPdvKey.value, pdvId)
    const recent = JSON.parse(localStorage.getItem(recentPdvKey.value) || '[]')
    const next = [pdvId, ...(Array.isArray(recent) ? recent.filter((id: string) => id !== pdvId) : [])].slice(0, 5)
    localStorage.setItem(recentPdvKey.value, JSON.stringify(next))
  }
  catch {
    // Le choix du PDV reste fonctionnel sans stockage local.
  }
}

function clearDraft() {
  if (!import.meta.client) return
  localStorage.removeItem(draftKey.value)
  draftSavedAt.value = null
}

// PDV list (filtered by user's zone/secteurs)
const pdvList = ref<any[]>([])
// Chargement de la liste déroulante : un périmètre compte jusqu'à plusieurs
// milliers de PDV, lus par pages ; sans indicateur, la liste semblait vide.
const pdvLoading = ref(true)
const pdvRecus = ref(0)
const pdvErreur = ref('')

async function chargerListePdv() {
  pdvLoading.value = true
  pdvErreur.value = ''
  pdvRecus.value = 0
  try {
    pdvList.value = await pdvStore.fetchScopedPDV(authStore.profile, false, (n) => { pdvRecus.value = n })
  }
  catch (err: any) {
    pdvErreur.value = describeSupabaseError(err, 'Vérifiez la connexion puis réessayez.')
  }
  finally {
    pdvLoading.value = false
  }
}
const filteredPdvList = computed(() => {
  const profile = authStore.profile
  if (!profile || profile.role === 'admin' || profile.role === 'superviseur') {
    return pdvList.value
  }
  let list = pdvList.value
  if (profile.zone_assignee) {
    list = list.filter(p => p.zone === profile.zone_assignee)
  }
  if (profile.quartiers_assignes && profile.quartiers_assignes.length > 0) {
    list = list.filter(p => profile.quartiers_assignes!.includes(p.quartier))
  }
  // Toujours inclure le PDV pré-sélectionné via routing
  if (preselectedPdvId.value && !list.some(p => p.pdv_id === preselectedPdvId.value)) {
    const routingPdv = pdvList.value.find(p => p.pdv_id === preselectedPdvId.value)
    if (routingPdv) list = [routingPdv, ...list]
  }
  return list
})
const pdvOptions = computed(() =>
  filteredPdvList.value.map(p => ({
    // Canal (GT/MT) indiqué dans le libellé pour distinguer d'emblée.
    label: `${p.nom_pdv} (${p.zone || ''}) · ${isModernTrade(p.canal) ? 'MT' : 'GT'}`,
    value: p.pdv_id,
  }))
)
const canCreatePDV = computed(() => authStore.profile?.role === 'merchandiser')

const userEmail = computed(() => user.value?.email || '')

// Bloc d'une catégorie dans le formulaire, créé au besoin (catégorie ajoutée
// dans l'admin, brouillon ou visite reprise d'une ancienne version) : mêmes
// champs que getDefaultVisiteData, statut hérité « En rupture » par SKU.
function blocProduit(cat: string): any {
  const produits = form.produits as Record<string, any>
  if (!produits[cat] || typeof produits[cat] !== 'object') produits[cat] = { present: false, prix_respectes: false, quantites: {} }
  const bloc = produits[cat]
  if (!bloc.quantites) bloc.quantites = {}
  for (const sku of getSkus(cat)) if (!(sku.key in bloc)) bloc[sku.key] = 'En rupture'
  return bloc
}
function assurerBlocsProduits() {
  for (const cat of categoriesProduits.value) blocProduit(cat.key)
}
watch(categoriesProduits, assurerBlocsProduits)

// Seuils stock bas par SKU (couleur des steppers)
const { fetchThresholds, getSeuil } = useSkuThresholds()

// Saisie quantité par SKU → écrit dans form.produits[cat].quantites[sku] (réactif)
function setQty(cat: string, sku: string, value: number) {
  const catData = blocProduit(cat)
  if (!catData.quantites) catData.quantites = {}
  catData.quantites[sku] = Math.max(0, Math.round(value || 0))
}

// Modern Trade : le PDV est-il en canal MT ? (facings requis en MT uniquement)
const isMT = computed(() => isModernTrade(selectedPDV.value?.canal))
// Saisie facings par SKU (MT) → form.produits[cat].facings[sku]
function setFacings(cat: string, sku: string, value: number) {
  const catData = blocProduit(cat)
  if (!catData.facings) catData.facings = {}
  catData.facings[sku] = Math.max(0, Math.round(value || 0))
}

// Visibilité concurrence : une paire extérieur / intérieur par marque du
// référentiel, écrite sous visibilite.concurrence.<emplacement>.<cle>.
const visibConcurrenceItems = computed(() =>
  marquesVisibilite.value.flatMap(m => [
    { key: `${m.cle}_ext`, cle: m.cle, emplacement: 'exterieure' as const, label: `Visibilité extérieure ${m.nom.toUpperCase()}` },
    { key: `${m.cle}_int`, cle: m.cle, emplacement: 'interieure' as const, label: `Visibilité intérieure ${m.nom.toUpperCase()}` },
  ]),
)

const actionItems: { key: keyof VisiteActions; label: string }[] = [
  { key: 'referencement_produits', label: 'Référencement produits' },
  { key: 'execution_activites_promotionnelles', label: 'Exécution d\'activités promotionnelles' },
  { key: 'prospection_pdv', label: 'Prospection PDV' },
  { key: 'verification_fifo', label: 'Vérification FIFO' },
  { key: 'rangement_produits', label: 'Rangement produits' },
  { key: 'pose_affiches', label: 'Pose d\'affiches' },
  { key: 'pose_materiel_visibilite', label: 'Pose matériel de visibilité' },
]

// Déploiement : saisie en nombres, un champ vide vaut 0.
const totalPoses = computed(() => ELEMENTS_POSE.reduce((n, e) => n + entierPositif(form.deploiement.poses[e.cle]), 0))
const COMPTEURS_DEPLOIEMENT = [
  { key: 'affiches', label: 'Affiches posées' },
  { key: 'branding', label: 'Branding réalisé' },
  { key: 'cartons', label: 'Cartons commandés' },
] as const
function ajusterPose(cle: typeof ELEMENTS_POSE[number]['cle'], delta: number) {
  form.deploiement.poses[cle] = Math.max(0, entierPositif(form.deploiement.poses[cle]) + delta)
}
function ajusterCompteur(cle: typeof COMPTEURS_DEPLOIEMENT[number]['key'], delta: number) {
  form.deploiement[cle] = Math.max(0, entierPositif(form.deploiement[cle]) + delta)
}

const { fetchElements: fetchVisibilityElements, forPdv, visibilitySegmentForPdv } = useVisibilityStandards()
const { typePdvLabel, fetchTypePdvLabels } = useTypePdvLabels()
const selectedPDV = computed(() => pdvList.value.find(p => p.pdv_id === form.pdv_id) || null)
const visibilitySegment = computed(() => visibilitySegmentForPdv(selectedPDV.value?.sous_categorie_pdv))
const visibilitySegmentLabels: Record<string, string> = {
  boutique: 'Boutique',
  superette: 'Superette / commerce moderne',
  table_top: 'Table Top',
  pushcart: 'Pushcart',
  porridge: 'Porridge',
  kiosque_aboki: 'Kiosque / Aboki',
  mt: 'Modern Trade (supermarché)',
}
const visibilitySegmentLabel = computed(() => visibilitySegmentLabels[visibilitySegment.value || ''] || '—')
const exteriorVisibilityElements = computed(() => forPdv(selectedPDV.value?.sous_categorie_pdv, 'exterieure'))
const interiorVisibilityElements = computed(() => forPdv(selectedPDV.value?.sous_categorie_pdv, 'interieure'))
const promotionElements = computed(() => forPdv(selectedPDV.value?.sous_categorie_pdv, 'promotion'))
const visibilitySections = computed(() => [
  { key: 'exterieure', label: 'Visibilité extérieure', icon: 'i-heroicons-building-storefront', items: exteriorVisibilityElements.value },
  { key: 'interieure', label: 'Visibilité intérieure', icon: 'i-heroicons-view-columns', items: interiorVisibilityElements.value },
].filter(section => section.items.length > 0))

const productCategoryKeys = computed(() => categoriesProduits.value.map(c => c.key))
const productCategoryLabels = computed<Record<string, string>>(() => Object.fromEntries(categoriesProduits.value.map(c => [c.key, c.label])))
// L'étape courante est une catégorie produit ? (l'ordre des étapes dépend des catégories actives)
const quickCategory = computed<string | null>(() => {
  const key = wizardSteps.value[currentTab.value]?.key
  return key && productCategoryKeys.value.includes(key) ? key : null
})
const quickCategoryLabel = computed(() => quickCategory.value ? productCategoryLabels.value[quickCategory.value] || quickCategory.value : '')

function categoryHasQuantities(category: string) {
  const quantities = (form.produits as Record<string, any>)[category]?.quantites || {}
  return Object.values(quantities).some(value => Number(value) > 0)
}

function setCategoryPreset(category: string | null, preset: 'zero' | 'threshold') {
  if (!category) return
  for (const product of getSkus(category)) setQty(category, product.key, preset === 'zero' ? 0 : Math.max(1, getSeuil(category, product.key) || 1))
  if (preset === 'threshold') blocProduit(category).prix_respectes = true
  toast.add({ title: `${productCategoryLabels.value[category] || category} mis à jour`, description: preset === 'zero' ? 'Toutes les quantités sont à 0.' : 'Les quantités ont été positionnées aux seuils.', color: 'green', timeout: 2200 })
}

const stepStates = computed<Record<string, 'empty' | 'partial' | 'complete' | 'warning'>>(() => {
  const states: Record<string, 'empty' | 'partial' | 'complete' | 'warning'> = {}
  states.general = form.pdv_id && form.date_visite ? 'complete' : 'warning'
  for (const category of productCategoryKeys.value) states[category] = categoryHasQuantities(category) ? 'complete' : 'partial'
  states.concurrence = Object.values((form.concurrence || {}) as any).some(Boolean) ? 'complete' : 'partial'
  states.visibilite = Object.values((form.visibilite?.standards || {}) as any).some(Boolean) ? 'complete' : 'partial'
  states.actions = Object.values((form.actions || {}) as any).some(Boolean) ? 'complete' : 'partial'
  states.photos = form.images.length > 0 ? 'complete' : 'partial'
  return states
})

const visitWarnings = computed(() => {
  const warnings: string[] = []
  if (!form.pdv_id) warnings.push('Le PDV est obligatoire.')
  if (!form.date_visite) warnings.push('La date de visite est obligatoire.')
  if (productCategoryKeys.value.every(category => !categoryHasQuantities(category))) warnings.push('Aucune quantité produit n’a encore été renseignée.')
  const routingPdv = routingStore.routingPDVList.find(item => item.id === routingPdvId.value)
  if (routingPdv?.objectifs?.photos && form.images.length === 0) warnings.push('La tournée recommande au moins une photo pour ce PDV.')
  return warnings
})

const reviewSummary = computed(() => ({
  productCategories: productCategoryKeys.value.filter(categoryHasQuantities).length,
  skus: productCategoryKeys.value.reduce((total, category) => {
    const quantities = ((form.produits[category] as any)?.quantites || {}) as Record<string, number>
    return total + Object.values(quantities).filter(value => Number(value) > 0).length
  }, 0),
}))

const previousVisitDateLabel = computed(() => previousVisit.value?.date_visite
  ? new Date(previousVisit.value.date_visite).toLocaleDateString('fr-FR')
  : 'date inconnue')

watch([selectedPDV, () => visibilitySegment.value], () => {
  const allElements = [
    ...exteriorVisibilityElements.value,
    ...interiorVisibilityElements.value,
    ...promotionElements.value,
  ]
  for (const element of allElements) {
    if (typeof form.visibilite.standards[element.code] !== 'boolean') {
      form.visibilite.standards[element.code] = false
    }
  }
}, { immediate: true })

function onStepChange(_step: number) {
  // Hook for step-specific validation
}

async function loadPreviousVisit(pdvId: string) {
  previousVisit.value = null
  if (!pdvId || !isOnline.value) return
  previousVisitLoading.value = true
  try {
    const { data } = await supabase
      .from('visites')
      .select('date_visite, data')
      .eq('pdv_id', pdvId)
      .order('date_visite', { ascending: false })
      .limit(1)
      .maybeSingle()
    previousVisit.value = data || null
  }
  catch {
    previousVisit.value = null
  }
  finally {
    previousVisitLoading.value = false
  }
}

// PDV déjà vu ce mois-ci (merchandisers d'agence) : même règle que la base
// (une fois par mois), vérifiée dès le choix du PDV, plus seulement après
// l'enregistrement. Hors ligne ou en cas d'erreur : rien n'est affiché, la
// visite n'est jamais bloquée.
const dejaVuMessage = ref<string | null>(null)
let dejaVuDemande = 0

async function verifierDejaVu(pdvId: string) {
  const demande = ++dejaVuDemande
  dejaVuMessage.value = null
  const userId = user.value?.id
  if (!pdvId || !userId || !estAtom.value || !isOnline.value) return
  try {
    const aujourdhui = toIsoJour(new Date())
    const { debut, fin } = bornesDuMois(aujourdhui)
    const [visites, tournees] = await Promise.all([
      supabase.from('visites').select('date_visite')
        .eq('user_id', userId).eq('pdv_id', pdvId)
        .gte('date_visite', `${debut}T00:00:00Z`)
        .order('date_visite', { ascending: false }).limit(1),
      supabase.from('routings').select('id, date_routing')
        .eq('user_id', userId).gte('date_routing', debut).lte('date_routing', fin)
        .neq('date_routing', aujourdhui).neq('status', 'cancelled'),
    ])
    let tourneePrevue: string | null = null
    const listeTournees = (tournees.data || []) as { id: string, date_routing: string }[]
    const ids = listeTournees.map(t => t.id)
    if (ids.length) {
      const { data } = await supabase.from('routing_pdv').select('routing_id')
        .eq('pdv_id', pdvId).in('routing_id', ids).limit(1)
      const rid = (data as any[] | null)?.[0]?.routing_id
      tourneePrevue = rid ? listeTournees.find(t => t.id === rid)?.date_routing || null : null
    }
    if (demande !== dejaVuDemande) return
    dejaVuMessage.value = messageDejaVu({ derniereVisite: (visites.data as any[] | null)?.[0]?.date_visite || null, tourneePrevue }, aujourdhui)
  }
  catch {
    if (demande === dejaVuDemande) dejaVuMessage.value = null
  }
}

function applyPreviousVisit() {
  const data = previousVisit.value?.data
  if (!data) return
  if (data.produits) { form.produits = JSON.parse(JSON.stringify(data.produits)); assurerBlocsProduits() }
  if (data.concurrence) {
    form.concurrence = JSON.parse(JSON.stringify(data.concurrence))
    // La photo d'un concurrent libre est celle du jour : on ne reprend pas
    // celle de la dernière visite, sinon l'obligation serait contournée.
    for (const c of form.concurrence.autres || []) delete c.photo_url
    initialiserDefautsConcurrence()
  }
  if (data.visibilite) form.visibilite = JSON.parse(JSON.stringify(data.visibilite))
  if (data.actions) form.actions = JSON.parse(JSON.stringify(data.actions))
  showPreviousVisitConfirm.value = false
  toast.add({ title: 'Valeurs reprises', description: 'Les champs métier de la dernière visite ont été préremplis.', color: 'green', timeout: 2800 })
}

// --- Photo handling ---
const cameraInput = ref<HTMLInputElement | null>(null)

const photoThumbnails = ref<string[]>([])

function rebuildPhotoThumbnails() {
  photoThumbnails.value.forEach(url => URL.revokeObjectURL(url))
  photoThumbnails.value = form.images.map(file => URL.createObjectURL(file))
}

function triggerCamera() {
  cameraInput.value?.click()
}

function onPhotosSelected(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files) {
    form.images.push(...Array.from(input.files))
    rebuildPhotoThumbnails()
    input.value = '' // reset for re-select
  }
}

function removePhoto(idx: number) {
  form.images.splice(idx, 1)
  rebuildPhotoThumbnails()
}

function handleCancel() {
  showCancelConfirm.value = true
}

function confirmCancel() {
  showCancelConfirm.value = false
  clearDraft()
  router.push('/mobile')
}

function handlePDVCreated(pdv: PDV) {
  if (!pdvList.value.some(item => item.pdv_id === pdv.pdv_id)) {
    pdvList.value = [...pdvList.value, pdv].sort((a, b) =>
      (a.nom_pdv || '').localeCompare(b.nom_pdv || '')
    )
  }
  form.pdv_id = pdv.pdv_id
  toast.add({
    title: 'PDV sélectionné',
    description: `${pdv.nom_pdv} est prêt pour la visite.`,
    color: 'green',
  })
}

// « C'est ce PDV » à la création (doublon évité) : on visite le PDV existant.
async function handlePdvExistant(v: VoisinPdv) {
  let pdv = pdvList.value.find(p => p.pdv_id === v.pdv_id)
  if (!pdv && v.pdv_id && v.dans_perimetre !== false && isOnline.value) {
    const { data } = await supabase.from('pdv').select('*').eq('pdv_id', v.pdv_id).maybeSingle()
    if (data) {
      pdv = data
      pdvList.value = [...pdvList.value, data]
    }
  }
  if (!pdv) {
    toast.add({
      title: 'Ce point de vente existe déjà',
      description: `${v.nom_pdv || 'Ce PDV'} n'est pas dans votre liste : prévenez votre superviseur au lieu de le recréer.`,
      color: 'amber',
      timeout: 9000,
    })
    return
  }
  form.pdv_id = pdv.pdv_id
  toast.add({ title: 'PDV sélectionné', description: `${pdv.nom_pdv} est prêt pour la visite.`, color: 'green' })
}

function animateProgress(targetPercent: number, durationMs: number) {
  const start = saveProgress.value
  const diff = targetPercent - start
  const startTime = Date.now()

  function tick() {
    const elapsed = Date.now() - startTime
    const t = Math.min(elapsed / durationMs, 1)
    saveProgress.value = start + diff * t
    if (t < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

function handleSave() {
  formError.value = ''

  if (!form.pdv_id) {
    formError.value = 'Sélectionnez un PDV avant d’enregistrer la visite.'
    toast.add({ title: 'Sélectionnez un PDV', color: 'red' })
    currentTab.value = 0
    return
  }

  // L'étape Concurrence peut être sautée depuis la barre des étapes.
  if (signalerConcurrentIncomplet()) {
    const idx = wizardSteps.value.findIndex(s => s.key === 'concurrence')
    if (idx >= 0) currentTab.value = idx
    return
  }

  showReview.value = true
}

function confirmReview() {
  showReview.value = false
  void persistVisit()
}

async function persistVisit(options: { position?: PositionVisite, confirmation?: 'devant' } = {}) {
  formError.value = ''

  if (!form.pdv_id) {
    formError.value = 'Sélectionnez un PDV avant d’enregistrer la visite.'
    currentTab.value = 0
    return
  }

  // Phase 1 : position fraîche et assez précise (écran de recherche, puis
  // aide A/B/C si elle ne vient pas). Sans position, rien n'est enregistré et
  // le brouillon reste.
  const position = options.position || await exigerPosition()
  if (!position) {
    showSaveOverlay.value = false
    formError.value = 'Pas de position : la visite n’est pas enregistrée. Votre saisie est gardée, réessayez une fois la position trouvée.'
    return
  }

  // Phase 2 : distance au repère du PDV. Elle ne bloque plus : au-delà de la
  // distance d'alerte, l'agent confirme qu'il est devant, et le déclencheur
  // pdv_gps_depuis_visite déplace le PDV jusqu'à lui (historique gardé). Un
  // PDV sans repère prend la position de sa première visite, sans question.
  const selectedPDV = pdvList.value.find(p => p.pdv_id === form.pdv_id)
  const distance = selectedPDV?.geolocation_lat && selectedPDV?.geolocation_lng
    ? Math.round(haversineDistance(position.lat, position.lng, selectedPDV.geolocation_lat, selectedPDV.geolocation_lng))
    : null
  const decision = decisionGpsVisite({
    repere: repereDuPdv(selectedPDV),
    distance_m: distance,
    precision_m: Math.round(position.accuracy),
    rayon_m: selectedPDV?.rayon_geofence || parametres.value.geofence_rayon_m,
    distance_alerte_m: parametres.value.distance_alerte_m,
    precision_pdv_max_m: parametres.value.gps_precision_pdv_max_m,
    confirmation: options.confirmation,
  })
  if (decision.action === 'confirmer') {
    showSaveOverlay.value = false
    positionAConfirmer.value = position
    distanceConfirmation.value = decision.distance_m
    showConfirmDevant.value = true
    return
  }

  saving.value = true
  showSaveOverlay.value = true
  saveStatus.value = 'saving'
  saveProgress.value = 30

  try {
    // Phase 3 : envoi (30→100 %)
    animateProgress(90, 600)
    await submitVisite(position, decision.geofenceOk, decision.gps)
    if (decision.gps.motif === 'precision') {
      toast.add({
        title: 'Position du PDV non prise',
        description: `Précision obtenue : ${decision.gps.precision_m ?? '?'} m (${decision.gps.precision_exigee_m ?? '?'} m demandés) : la position de ce PDV sera prise à la prochaine visite.`,
        color: 'amber',
        icon: 'i-heroicons-exclamation-triangle',
        timeout: 9000,
      })
    }

    // PDV sans GPS (import DMS) : la position de la visite devient la sienne.
    if (selectedPDV && !selectedPDV.geolocation_lat && isOnline.value) {
      if (await geolocaliserPdv(selectedPDV.pdv_id, position)) {
        selectedPDV.geolocation_lat = position.lat
        selectedPDV.geolocation_lng = position.lng
      }
    }

    saveProgress.value = 100
    saveStatus.value = 'success'
  }
  catch (err: any) {
    saveStatus.value = 'error'
    toast.add({ title: 'Erreur', description: err.message, color: 'red' })
  }
  finally {
    saving.value = false
  }
}

function confirmerDevant() {
  const position = positionAConfirmer.value
  showConfirmDevant.value = false
  positionAConfirmer.value = null
  if (position) void persistVisit({ position, confirmation: 'devant' })
}

function annulerDevant() {
  showConfirmDevant.value = false
  positionAConfirmer.value = null
}

function onSaveComplete() {
  router.push('/mobile')
}

async function submitVisite(
  position: PositionVisite,
  geofenceOk: boolean,
  gps?: VisiteData['gps'],
) {
  const visiteId = activeVisiteId.value || crypto.randomUUID().replace(/-/g, '').slice(0, 24)
  activeVisiteId.value = visiteId

  const visiteData: VisiteData = {
    produits: JSON.parse(JSON.stringify(form.produits)),
    concurrence: JSON.parse(JSON.stringify(form.concurrence)),
    visibilite: JSON.parse(JSON.stringify(form.visibilite)),
    actions: JSON.parse(JSON.stringify(form.actions)),
  }
  const deploiement = nettoyerDeploiement(form.deploiement)
  if (deploiement) visiteData.deploiement = deploiement
  const commentaire = form.commentaires?.trim()
  if (commentaire) visiteData.commentaires = commentaire.slice(0, 1000)
  if (gps) visiteData.gps = gps

  // Les indicateurs historiques restent alimentés pour les dashboards existants.
  const observed = visiteData.visibilite.standards
  visiteData.visibilite.exterieure.poster = observed.affiche === true
  visiteData.visibilite.exterieure.guirlande = observed.guirlande === true
  visiteData.visibilite.exterieure.sign_board = observed.sign_board === true
  visiteData.visibilite.exterieure.panneau_privilege = observed.panneau_privilege === true
  visiteData.visibilite.exterieure.full_branding = observed.full_branding === true
  visiteData.visibilite.interieure.reglettes = observed.reglette === true
  visiteData.visibilite.interieure.maison_bonnet_rouge = observed.maison_br === true
  visiteData.visibilite.interieure.hanger = observed.hanger === true
  visiteData.visibilite.interieure.presentoirs = observed.presentoir === true
  visiteData.visibilite.interieure.tete_gondole = observed.tg === true
  visiteData.visibilite.interieure.merchandising = observed.merchandising === true
  visiteData.visibilite.exterieure.presence_visibilite = exteriorVisibilityElements.value
    .some(element => visiteData.visibilite.standards[element.code] === true)
  visiteData.visibilite.interieure.presence_visibilite = interiorVisibilityElements.value
    .some(element => visiteData.visibilite.standards[element.code] === true)

  // Concurrence par SKU (lot 6) : la clé marque reste écrite pour les
  // dashboards historiques, dérivée « Présent » dès qu'un SKU l'est.
  for (const fam of famillesConcurrence) {
    const bloc = (visiteData.concurrence as any)[fam.key]
    if (!bloc) continue
    for (const marque of marquesConcurrence.value[fam.key] || []) {
      const codes = skusDeMarque(fam.key, marque.code).map(s => s.code)
      if (codes.length) bloc[marque.code] = statutMarqueDerive(bloc.skus, codes, bloc[marque.code])
    }
  }
  // Visibilité concurrence : indicateur `presence` par emplacement, lu par
  // le dashboard d'évolution.
  const visibConc = visiteData.visibilite.concurrence as any
  for (const emplacement of ['exterieure', 'interieure'] as const) {
    const bloc = visibConc[emplacement] && typeof visibConc[emplacement] === 'object' ? visibConc[emplacement] : {}
    bloc.presence = Object.entries(bloc).some(([k, v]) => k !== 'presence' && v === true)
    visibConc[emplacement] = bloc
  }

  // Dériver présence + statut hérité par SKU depuis les quantités saisies (compat dashboards/export)
  for (const cat of Object.keys(visiteData.produits)) {
    const catData: any = (visiteData.produits as any)[cat]
    if (!catData || typeof catData !== 'object') continue
    const q = catData.quantites || {}
    // Statut hérité pour chaque SKU du formulaire (export, pages produits,
    // statistiques) ; un SKU retiré n'est écrit que s'il figurait déjà dans le
    // bloc (valeurs par défaut). Présence déduite des quantités.
    for (const sku of getSkus(cat, { inclureInactifs: true })) {
      if (sku.actif !== false || sku.key in catData) catData[sku.key] = quantityToLegacyStatus(q[sku.key] || 0)
    }
    catData.present = categoryPresent(catData, cat)
  }

  // Photos : en ligne, on tente l'envoi direct ; celles qui échouent (réseau
  // faible, délai dépassé) partent dans la file et seront rattachées à la
  // visite à la prochaine synchro. Hors ligne, toutes passent par la file.
  let imageUrls: string[] = []
  let photosEnFile: { file: File, index: number }[] = form.images.map((file, index) => ({ file, index }))
  if (form.images.length > 0 && isOnline.value) {
    const envoi = await uploadImages(form.images, `visites/${visiteId}`)
    imageUrls = envoi.urls
    photosEnFile = envoi.echecs
  }

  const visite = {
    visite_id: visiteId,
    pdv_id: form.pdv_id,
    user_id: user.value?.id,
    date_visite: new Date(form.date_visite).toISOString(),
    commercial: authStore.profile?.nom || '',
    email: user.value?.email || '',
    geolocation_lat: position.lat,
    geolocation_lng: position.lng,
    geofence_validated: geofenceOk,
    precision_gps: position.accuracy,
    // Modèle de la tablette (SM-X130 = Wi-Fi seul, sans puce GPS).
    appareil_modele: await modeleAppareil(),
    data: visiteData,
    image_urls: imageUrls,
    sync_status: 'synced',
    // SSF de la visite (Atom uniquement : les autres visites n'y touchent pas).
    ...(estAtom.value ? { ssf_id: form.ssf_id, ssf_brut: form.ssf_id ? null : (form.ssf_brut.trim() || null) } : {}),
  }

  let visiteEnFile = !isOnline.value
  if (!visiteEnFile) {
    const { error } = await supabase.from('visites').upsert(visite as any, { onConflict: 'visite_id' })
    // Réseau coupé en cours d'envoi : même traitement que hors ligne plutôt
    // qu'une erreur. Les autres erreurs (droits, validation) remontent.
    if (error && estErreurReseau(error)) visiteEnFile = true
    else if (error) throw error
  }
  if (visiteEnFile) {
    addToQueue({ type: 'visite', data: { ...visite, sync_status: 'pending' } })
  }
  for (const { file, index } of photosEnFile) {
    const compressed = await compressImage(file)
    addToQueue({
      type: 'image',
      data: {
        visiteId,
        path: `visites/${visiteId}/${index}.jpg`,
        file: compressed,
      },
    })
  }
  if (!visiteEnFile && photosEnFile.length) {
    toast.add({
      title: 'Visite enregistrée',
      description: `${photosEnFile.length} photo(s) seront envoyées dès que le réseau le permettra.`,
      color: 'amber',
      icon: 'i-heroicons-arrow-path',
    })
  }

  clearDraft()
  rememberPdv(form.pdv_id)

  // Complete routing PDV if from routing context. L'étape peut ne pas être
  // dans les pages chargées de la tournée : getRoutingPDV la relit en base.
  if (routingPdvId.value) {
    const routingPdvItem = await routingStore.getRoutingPDV(routingPdvId.value).catch(() => null)
    if (routingPdvItem) {
      await completeMission(routingPdvItem, visiteId)
    }
  }
  activeVisiteId.value = null
}

// Ouverture du formulaire : une position assez précise est exigée avant de
// commencer (sauf si « Démarrer » vient d'en prendre une). Sans position, on
// revient à l'écran précédent.
async function exigerPositionOuverture() {
  if (positionRecente(60_000)) return
  const position = await exigerPosition()
  if (position || router.currentRoute.value.path !== route.path) return
  toast.add({ title: 'Pas de position, pas de visite', description: 'Allumez la localisation de la tablette, puis rouvrez la visite.', color: 'amber', icon: 'i-heroicons-map-pin' })
  if (window.history.length > 1) router.back()
  else router.push('/mobile')
}

onMounted(async () => {
  if (!authStore.profile) {
    await authStore.fetchProfile()
  }
  void modeleAppareil()
  void exigerPositionOuverture()
  void fetchThresholds()
  void fetchVisibilityElements()
  void fetchTypePdvLabels()
  void chargerMarquesConcurrence()
  void chargerCategoriesReleve()
  void chargerCatalogue().then(assurerBlocsProduits)
  if (estAtom.value) {
    void chargerListeSsf()
    void chargerSemaineSsf(user.value?.id).then(proposerSsfPrevu)
  }
  await chargerListePdv()
  restoreDraft()

  // Pre-select PDV from routing context
  if (preselectedPdvId.value) {
    // Si le PDV du routing n'est pas dans la liste scopée, l'ajouter
    const alreadyInList = pdvList.value.some(p => p.pdv_id === preselectedPdvId.value)
    if (!alreadyInList) {
      const { data: routingPdv } = await supabase
        .from('pdv')
        .select('*')
        .eq('pdv_id', preselectedPdvId.value)
        .single()
      if (routingPdv) {
        pdvList.value = [...pdvList.value, routingPdv].sort((a, b) =>
          (a.nom_pdv || '').localeCompare(b.nom_pdv || '')
        )
      }
    }
    form.pdv_id = preselectedPdvId.value
    preferredPdvSource.value = routingPdvId.value ? 'routing' : 'url'

    // Passer automatiquement à l'étape suivante si PDV pré-sélectionné
    toast.add({
      title: 'PDV pré-sélectionné',
      description: pdvOptions.value.find(o => o.value === preselectedPdvId.value)?.label || preselectedPdvId.value,
      color: 'green',
      icon: 'i-heroicons-map-pin',
      timeout: 3000,
    })
  }
  else if (!form.pdv_id && import.meta.client) {
    const recentIds = JSON.parse(localStorage.getItem(recentPdvKey.value) || '[]')
    const lastId = localStorage.getItem(lastPdvKey.value)
    const candidate = [lastId, ...(Array.isArray(recentIds) ? recentIds : [])].find(id => id && filteredPdvList.value.some(p => p.pdv_id === id))
    if (candidate) {
      form.pdv_id = candidate
      preferredPdvSource.value = candidate === lastId ? 'last' : 'recent'
      toast.add({ title: 'PDV suggéré', description: 'Le dernier PDV utilisé est présélectionné. Vous pouvez le modifier.', color: 'sky', timeout: 3500 })
    }
  }
  draftReady.value = true
  saveDraft()
})

watch(() => form.pdv_id, (pdvId, previousPdvId) => {
  if (form.pdv_id) formError.value = ''
  if (draftReady.value && pdvId && pdvId !== previousPdvId) {
    preferredPdvSource.value = ''
    rememberPdv(pdvId)
  }
  void loadPreviousVisit(pdvId)
  void verifierDejaVu(pdvId)
})
// Profil chargé après le PDV (ouverture depuis la tournée) : on vérifie à nouveau.
watch(estAtom, () => { void verifierDejaVu(form.pdv_id) })

watch(form, saveDraft, { deep: true })
watch(currentTab, saveDraft)

onUnmounted(() => {
  photoThumbnails.value.forEach(url => URL.revokeObjectURL(url))
})
</script>
