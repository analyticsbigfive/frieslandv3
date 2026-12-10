import { describe, expect, it } from 'vitest'
import { deploiementVisite, entierPositif, nettoyerDeploiement, totauxDeploiement } from '../utils/deploiement'

describe('déploiement pendant une visite', () => {
  it('nettoie la saisie : entiers positifs, zéros retirés, rien quand tout est à 0', () => {
    expect(entierPositif('3')).toBe(3)
    expect(entierPositif(-2)).toBe(0)
    expect(entierPositif('')).toBe(0)
    expect(entierPositif(2.7)).toBe(2)
    expect(nettoyerDeploiement({ poses: { maison_br: 0, wobbler: '' as any }, affiches: 0, branding: 0, cartons: 0 })).toBeNull()
    expect(nettoyerDeploiement({ poses: { mini_hanger: 2, nappe: 0 }, affiches: 1, branding: 0, cartons: 3 }))
      .toEqual({ poses: { mini_hanger: 2 }, affiches: 1, branding: 0, cartons: 3 })
  })

  it('lit la saisie de l\'app en priorité, sinon les totaux importés d\'Atom', () => {
    const app = deploiementVisite({ deploiement: { poses: { maison_br: 1, wobbler: 2 }, affiches: 1, branding: 0, cartons: 4 }, atom: { pose: 9 } })
    expect(app).toMatchObject({ source: 'app', poses: 3, affiches: 1, cartons: 4, par_element: { maison_br: 1, wobbler: 2 } })
    const importee = deploiementVisite({ atom: { pose: 2, affiche: 1, branding: 1, cartons: 0 } })
    expect(importee).toMatchObject({ source: 'import', poses: 2, affiches: 1, branding: 1, par_element: {} })
    expect(deploiementVisite({}).source).toBeNull()
    expect(deploiementVisite(undefined).source).toBeNull()
  })

  it('additionne les visites', () => {
    const t = totauxDeploiement([
      { deploiement: { poses: { grand_hanger: 2 }, affiches: 1, branding: 0, cartons: 0 } },
      { atom: { pose: 3, affiche: 0, branding: 1, cartons: 5 } },
      {},
    ])
    expect(t).toMatchObject({ visites_renseignees: 2, visites_importees: 1, poses: 5, affiches: 1, branding: 1, cartons: 5 })
    expect(t.par_element.grand_hanger).toBe(2)
  })
})
