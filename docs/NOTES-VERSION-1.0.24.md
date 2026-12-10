# Notes de version — 1.0.24 (à construire)

Application mobile **1.0.24** (versionCode 27), à construire depuis `main` au 10/12/2026 (PR #83 et #84 incluses).

> **Pourquoi pas 1.0.23 ?** Le numéro 1.0.23 (versionCode 26) n'est pas réutilisé : on passe directement à la 1.0.24.

> **Et la 1.0.22 ?** Une 1.0.22 (versionCode 25) est déjà sur le Play Store depuis le 01/12/2026, construite hors du dépôt : le changement de numéro n'avait pas été commité. Relevé le 10/12 sur un Pixel 9 qui l'avait reçue de Play. Elle contient `main` du 01/12 en fin d'après-midi : l'alerte « déjà vu ce mois-ci » dès le choix du PDV, les distributeurs de Gagnoa à la création de PDV et le preset « Mois préc. ». Elle ne contient **pas** la saisie du déploiement.

## Ce qui change dans l'application

- **Saisie du déploiement dans la visite.** L'étape « Actions » a un nouveau bloc « Déploiement ». Le merchandiser y compte ce qu'il a **posé** pendant la visite, élément par élément : Maison BR, Grand Hanger, Mini Hanger, Wobblers, Nappe, Parasol, Emplacement secondaire. Il y note aussi les affiches posées, le branding réalisé et les cartons commandés.
  - Le bloc est facultatif. Il est à 0 par défaut et la visite s'enregistre sans lui.
  - Il ne change pas le calcul du Perfect Store.
  - Il marche hors ligne, et il est gardé dans le brouillon.
  - Il n'est pas recopié par « Reprendre la visite précédente ».
  - La fiche de la visite affiche ce qui a été saisi.
  - Ces chiffres correspondent aux colonnes « Poses par type », « Affiches », « Branding » et « Cartons » du rapport mensuel d'Atom. Ils alimentent les slides « Déploiement » et « Suivi par SSF » du Weekly Meeting.
- **Concurrents saisis librement : photo et catégorie obligatoires.** Chaque concurrent ajouté dans « Autre(s) concurrent(s) » doit maintenant avoir un nom, une catégorie (EVAP, IMP, SCM ou UHT) et une photo. Sinon, on ne peut pas quitter l'étape Concurrence ni enregistrer la visite.
  - Sans réseau, la photo est gardée sur l'appareil et envoyée à la synchronisation : la visite n'est pas bloquée.
  - « Reprendre la visite précédente » ne recopie pas l'ancienne photo d'un concurrent.
  - La catégorie alimente la colonne « Famille » de la page Concurrence de l'admin.
- **Barre de statut sans API obsolète (Android 15).** La Play Console signalait sur la 1.0.23 que l'app utilisait des API d'affichage bord à bord devenues obsolètes. Ces appels venaient du plugin `@capacitor/status-bar` (`getStatusBarColor` et `setStatusBarColor` à chaque démarrage). Le plugin est retiré. Les icônes claires sur l'en-tête rouge sont maintenant réglées par le thème Android (`android:windowLightStatusBar`). Rien ne change à l'écran.
  - Les seuls appels obsolètes encore présents dans l'APK sont dans des bibliothèques Google (`androidx.activity` EdgeToEdge et `core-splashscreen`). Ils ne s'exécutent que sur des versions d'Android plus anciennes, et le projet ne peut pas les modifier.
  - Le second avertissement, « l'affichage bord à bord ne sera peut-être pas disponible pour tous les utilisateurs », ne demande rien : l'app gère déjà le bord à bord sous Android 15 et plus (`adjustMarginsForEdgeToEdge: 'force'`, depuis la 1.0.2). Appeler `EdgeToEdge.enable()` l'étendrait aux appareils plus anciens, sans les avoir testés.

Le reste est identique à la 1.0.22.

## Avant de diffuser

- **Aucune migration** : la saisie s'écrit dans le JSON `data` de la visite.
- **Déployer d'abord le web** (`main` avec les PR #83 et #84). Le Weekly Meeting et la fiche de visite, qui lisent le déploiement, doivent être en ligne quand les premières saisies arrivent.

## Notes de version Google Play

À coller dans Play Console › Version › Notes de version (fr-FR) :

```
<fr-FR>
Version 1.0.24
• Nouveau bloc « Déploiement » dans la visite : matériel posé (Maison BR, hangers, wobblers, nappe, parasol, emplacement secondaire), affiches, branding et cartons commandés.
• Autres concurrents : la photo et la catégorie sont désormais obligatoires.
</fr-FR>
```

## Message aux merchandisers (WhatsApp)

> Bonjour à tous, la version 1.0.24 de l'application arrive sur le Play Store. Mettez-la à jour depuis le Play Store, sans désinstaller.
> – À l'étape « Actions », un nouveau bloc « Déploiement » : indiquez avec + et – ce que vous avez posé (Maison BR, Grand ou Mini Hanger, wobblers, nappe, parasol, emplacement secondaire), les affiches, le branding et les cartons commandés. Laissez 0 si vous n'avez rien posé.
> – À l'étape « Concurrence », pour chaque autre concurrent signalé, la photo et la catégorie (EVAP, IMP, SCM ou UHT) sont maintenant obligatoires. Sans réseau, la photo part plus tard toute seule.

## À vérifier sur un appareil

- **Barre de statut :** l'heure et les icônes restent blanches sur l'en-tête rouge, en mode clair comme en mode sombre.
- **Concurrence :** un autre concurrent sans photo ou sans catégorie bloque l'étape. Sans réseau, la photo est acceptée et part à la synchronisation.

## Diffusion

- **AAB** `dist-apk/friesland-bonnet-rouge-1.0.24-release.aab` : à envoyer sur le Play Store. Contrôler la signature avec `scripts/verify-aab-signature.sh`.
- **APK** `dist-apk/friesland-bonnet-rouge-1.0.24-release.apk` : seulement pour les appareils installés par le lien.
  - Il est signé avec la clé d'upload, alors que les appareils installés depuis Play ont la clé de signature Google (SHA-256 `2c04c057…`, relevé le 10/12).
  - Il ne s'installe donc pas par-dessus une app venue de Play.
- Vérifier Firebase dans les deux fichiers : `google_app_id` doit valoir `1:199813135532:android:8d02a5683edcea1ea2b309` (projet `friesland-bonnet-rouge`).
- Ne relever `version_app.version_code_min` à 27 qu'une fois la 1.0.24 en ligne sur Play.
- Aucune nouvelle autorisation Android.

**Poste de build Linux** (10/12/2026) :
- Java 21 : `JAVA_HOME=~/.local/share/mise/installs/java/temurin-21.0.13.1+2.0.LTS`.
- SDK dans `~/Android/Sdk` : plateforme 36, Build-Tools 35.
- Le `sdkmanager` récent délègue à `~/.android/bin/android-cli`. Il attend en silence l'acceptation des licences : appeler `android-cli --sdk=… sdk install …` directement.
