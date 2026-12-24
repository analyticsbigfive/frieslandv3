// utils/aidePerfectStore.ts
// Textes qui expliquent le calcul Perfect Store : page Critères et aide « ? »
// (components/AidePerfectStore.vue). Les chiffres viennent des standards en base.
import { listeFrancaise, pctCritere, segmentsAssortiment, type CriteresPerfectStore } from './criteresPerfectStore'

export interface PilierExplique { titre: string, texte: string, note: string }

/** Visibilité et promotion à 100 % à tous les niveaux (règle du fichier Big Five). */
export const exigeesEnEntier = (c: CriteresPerfectStore): boolean => !!c.niveaux.length && c.niveaux.every(n =>
  (n.visibiliteMin == null || n.visibiliteMin >= 100) && (n.promotionMin == null || n.promotionMin >= 100))

/** Les quatre contrôles, dans l'ordre du calcul. */
export function piliersPerfectStore(c: CriteresPerfectStore): PilierExplique[] {
  const entier = exigeesEnEntier(c)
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
      texte: `${entier ? 'Tous les éléments exigés au niveau visé doivent être présents (100 %).' : 'Les éléments exigés au niveau visé doivent être présents, au moins au seuil de visibilité du niveau.'} La liste dépend du type de point de vente.`,
      note: 'Les éléments facultatifs ne bloquent pas.',
    },
    {
      titre: 'Promotion',
      texte: `Contrôlée seulement quand une promotion s'applique pendant la visite : ${entier ? 'tous les éléments de promotion exigés doivent alors être présents' : 'les éléments de promotion exigés doivent alors atteindre le seuil du niveau'}.`,
      note: 'Sans promotion en cours, ce critère est ignoré.',
    },
  ]
}

/** Comment le niveau est choisi, du plus haut au plus bas. */
export function etapesNiveau(c: CriteresPerfectStore): string[] {
  const noms = c.niveaux.map(n => n.libelle)
  if (!noms.length) return []
  return [
    `L'application essaie d'abord ${noms[0]}. Si toutes les conditions sont remplies, le point de vente est ${noms[0]}.`,
    ...(noms.length > 1 ? [`Sinon, elle essaie ${noms.slice(1).join(', puis ')}.`] : []),
    `Si ${noms[noms.length - 1]} échoue aussi, le point de vente est non conforme.`,
  ]
}

export const RAISONS_NON_CONFORME = [
  'Une référence est en rayon, mais sous sa quantité minimum : elle compte pour zéro.',
  'Il manque un seul élément de visibilité exigé à Basic.',
  'En boutique ou en superette, il manque une référence phare, ou trop peu de références sont présentes.',
  'Le type de point de vente n\'a pas de quantités minimum, ou pas de grille de visibilité.',
]
