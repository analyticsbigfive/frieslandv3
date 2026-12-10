# Notes de version — 1.0.22 (à construire)

Application mobile **1.0.22** (versionCode 25), à construire depuis la branche `jl/dimensions-atom` (`main` à jour au 10/12/2026, PR #82 incluse).

## Ce qui change dans l'application

- **Saisie du déploiement dans la visite.** L'étape « Actions » a un nouveau bloc « Déploiement ». Le merchandiser y compte ce qu'il a **posé** pendant la visite, élément par élément : Maison BR, Grand Hanger, Mini Hanger, Wobblers, Nappe, Parasol, Emplacement secondaire. Il y note aussi les affiches posées, le branding réalisé et les cartons commandés.
  - Le bloc est facultatif. Il est à 0 par défaut et la visite s'enregistre sans lui.
  - Il ne change pas le calcul du Perfect Store.
  - Il marche hors ligne, et il est gardé dans le brouillon.
  - Il n'est pas recopié par « Reprendre la visite précédente ».
  - La fiche de la visite affiche ce qui a été saisi.
  - Ces chiffres correspondent aux colonnes « Poses par type », « Affiches », « Branding » et « Cartons » du rapport mensuel d'Atom. Ils alimentent les slides « Déploiement » et « Suivi par SSF » du Weekly Meeting.
- **« Déjà vu ce mois-ci » prévenu dès le choix du PDV.** Le formulaire avertit le merchandiser d'agence dès qu'il choisit le point de vente, s'il l'a déjà visité ce mois-ci ou s'il l'a prévu dans une autre de ses tournées du mois. Avant, il ne l'apprenait qu'après l'enregistrement. Ce n'est qu'un avertissement : la visite n'est jamais bloquée. Hors ligne, rien ne s'affiche.
- **Création de PDV dans le secteur de Gagnoa.** Les distributeurs proposés sont SOCOCE INTERIEUR et RIDACOM, et plus seulement les nationaux. Les nationaux ne sont proposés que pour un PDV Modern Trade. Si le territoire du PDV n'a aucun distributeur, l'app propose ceux des territoires du profil.

Le reste est identique à la 1.0.21.

## Avant de diffuser

- **La saisie du déploiement ne demande aucune migration** : elle s'écrit dans le JSON `data` de la visite.
- **La migration `20261201120000_friesland_distributeurs_territoire_gagnoa.sql`** rattache les distributeurs au territoire de Gagnoa. Il faut vérifier qu'elle est en production : sans elle, Gagnoa garde le repli sur les distributeurs du profil.
- **Déployer d'abord le web** (fusion de `jl/dimensions-atom`). Les écrans admin qui lisent le déploiement, c'est-à-dire le Weekly Meeting et la fiche de visite, doivent être en ligne quand les premières saisies arrivent.

## Notes de version Google Play

À coller dans Play Console › Version › Notes de version (fr-FR) :

```
<fr-FR>
Version 1.0.22
• Nouveau bloc « Déploiement » dans la visite : matériel posé (Maison BR, hangers, wobblers, nappe, parasol, emplacement secondaire), affiches, branding et cartons commandés.
• Avertissement dès le choix du point de vente s'il a déjà été visité ce mois-ci.
• Secteur de Gagnoa : les bons distributeurs sont proposés à la création d'un point de vente.
</fr-FR>
```

## Message aux merchandisers (WhatsApp)

> Bonjour à tous, la version 1.0.22 de l'application arrive sur le Play Store. Mettez-la à jour depuis le Play Store, sans désinstaller.
> – À l'étape « Actions », un nouveau bloc « Déploiement » : indiquez avec + et – ce que vous avez posé (Maison BR, Grand ou Mini Hanger, wobblers, nappe, parasol, emplacement secondaire), les affiches, le branding et les cartons commandés. Laissez 0 si vous n'avez rien posé.
> – Si le point de vente a déjà été visité ce mois-ci, l'application vous le dit dès que vous le choisissez.

## Diffusion

- **AAB** `dist-apk/friesland-bonnet-rouge-1.0.22-release.aab` : à envoyer sur le Play Store. Avant l'envoi, contrôler la signature avec `scripts/verify-aab-signature.sh`.
- **APK** `dist-apk/friesland-bonnet-rouge-1.0.22-release.apk` : seulement pour les appareils installés par le lien. Il doit avoir la même signature que la 1.0.21 pour s'installer par-dessus.
- Vérifier Firebase dans les deux fichiers : `google_app_id` doit être présent une fois.
- Ne relever `version_app.version_code_min` à 25 qu'une fois la 1.0.22 en ligne sur Play.
- Aucune nouvelle autorisation Android.
