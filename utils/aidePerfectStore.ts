// utils/aidePerfectStore.ts
// Textes qui expliquent le calcul Perfect Store : page Critères et aide « ? »
// (components/AidePerfectStore.vue). Les chiffres viennent des standards en base.
import { listeFrancaise, segmentsAssortiment, texteSeuilsDisponibilite, type CriteresPerfectStore } from './criteresPerfectStore'

export interface PilierExplique { titre: string, texte: string, note: string }

/** Visibilité et promotion à 100 % à tous les niveaux (règle du fichier Big Five). */
export const exigeesEnEntier = (c: CriteresPerfectStore): boolean => !!c.niveaux.length && c.niveaux.every(n =>
  (n.visibiliteMin == null || n.visibiliteMin >= 100) && (n.promotionMin == null || n.promotionMin >= 100))

/** Les trois contrôles dans l'ordre du calcul, puis l'assortiment (information). */
export function piliersPerfectStore(c: CriteresPerfectStore): PilierExplique[] {
  const entier = exigeesEnEntier(c)
  return [
    {
      titre: 'Disponibilité',
      texte: `Une référence est disponible quand elle atteint la quantité minimale fixée pour le type de point de vente ; en supermarché (MT), il faut aussi le nombre de facings minimum. Chaque famille a une note : la somme des poids de ses références disponibles. Note minimale, la même à tous les niveaux : ${texteSeuilsDisponibilite(c)}.`,
      note: 'Une seule unité en rayon, c\'est une présence, pas une disponibilité. Une famille sans note minimale (SCM) ne bloque pas. Une famille que le type de point de vente ne vend pas non plus.',
    },
    {
      titre: 'Visibilité',
      texte: `${entier ? 'Tous les éléments exigés au niveau visé doivent être présents (100 %).' : 'Les éléments exigés au niveau visé doivent être présents, au moins au seuil de visibilité du niveau.'} La liste dépend du type de point de vente.`,
      note: 'Les éléments facultatifs ne bloquent pas.',
    },
    {
      titre: 'Promotion',
      texte: `Contrôlée seulement quand une promotion s'applique pendant la visite : ${entier ? 'tous les éléments de promotion exigés doivent alors être présents' : 'les éléments de promotion exigés doivent alors atteindre le seuil du niveau'}.`,
      note: 'Sans promotion en cours, ce critère est ignoré.',
    },
    {
      titre: 'Assortiment (information)',
      texte: c.assortiments.length
        ? `${listeFrancaise(segmentsAssortiment(c))} : le nombre de références présentes est compté et affiché${c.heros.length ? `, avec ${listeFrancaise(c.heros.map(h => h.nom))}` : ''}.`
        : 'Aucun standard d\'assortiment paramétré.',
      note: 'Depuis le 29/12/2026, il ne bloque plus aucun niveau.',
    },
  ]
}

/** Comment le niveau est choisi, du plus haut au plus bas. */
export function etapesNiveau(c: CriteresPerfectStore): string[] {
  const noms = c.niveaux.map(n => n.libelle)
  if (!noms.length) return []
  return [
    'La disponibilité est la même condition à tous les niveaux. C\'est la visibilité qui donne le niveau.',
    `L'application essaie d'abord ${noms[0]}. Si toutes les conditions sont remplies, le point de vente est ${noms[0]}.`,
    ...(noms.length > 1 ? [`Sinon, elle essaie ${noms.slice(1).join(', puis ')}.`] : []),
    `Si ${noms[noms.length - 1]} échoue aussi, le point de vente est non conforme.`,
  ]
}

export const RAISONS_NON_CONFORME = [
  'Une référence est en rayon, mais sous sa quantité minimum : elle compte pour zéro.',
  'Il manque un seul élément de visibilité exigé à Basic.',
  'La note d\'une famille est sous sa note minimale. Le plus souvent, la référence qui pèse le plus n\'atteint pas sa quantité.',
  'Le type de point de vente n\'a pas de quantités minimum, ou pas de grille de visibilité.',
]
