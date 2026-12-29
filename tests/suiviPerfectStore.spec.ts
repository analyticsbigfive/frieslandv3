import { describe, expect, it } from 'vitest'
import { suiviPerfectStore, type VisiteSuivie } from '../utils/suiviPerfectStore'

const v = (pdv_id: string, date: string, niveau: string | null): VisiteSuivie => ({ pdv_id, date, resultat: { niveau } })
const sansReleve = (pdv_id: string, date: string): VisiteSuivie => ({ pdv_id, date, resultat: null })
const mois = (m: number) => [`2026-${m}-01`, `2026-${m}-${m === 11 ? 30 : 31}`] as const
const compte = (visites: VisiteSuivie[], m: number) => suiviPerfectStore(visites, ...mois(m))

describe('suivi du statut Perfect Store : acquis, additionnels, à corriger', () => {
  it('réussi en octobre, réussi en novembre : additionnel en octobre seulement', () => {
    const visites = [v('A', '2026-10-10', 'BASIC PERFECT STORE'), v('A', '2026-11-10', 'CORE PERFECT STORE')]
    expect(compte(visites, 10)).toEqual({ acquis: 1, additionnels: 1, aCorriger: 0, conformesDerniereVisite: 1 })
    expect(compte(visites, 11)).toEqual({ acquis: 1, additionnels: 0, aCorriger: 0, conformesDerniereVisite: 1 })
  })

  it('réussi en octobre, échoué en novembre : toujours acquis, et à corriger en novembre', () => {
    const visites = [v('B', '2026-10-12', 'BASIC PERFECT STORE'), v('B', '2026-11-12', null)]
    expect(compte(visites, 10)).toEqual({ acquis: 1, additionnels: 1, aCorriger: 0, conformesDerniereVisite: 1 })
    expect(compte(visites, 11)).toEqual({ acquis: 1, additionnels: 0, aCorriger: 1, conformesDerniereVisite: 0 })
    // Pas de visite en décembre : il reste acquis, et à corriger tant qu'il n'est pas revu.
    expect(compte(visites, 12)).toEqual({ acquis: 1, additionnels: 0, aCorriger: 1, conformesDerniereVisite: 0 })
  })

  it('jamais réussi, puis réussi en décembre : additionnel en décembre', () => {
    const visites = [v('C', '2026-10-05', null), v('C', '2026-11-05', null), v('C', '2026-12-05', 'BASIC PERFECT STORE')]
    expect(compte(visites, 10)).toEqual({ acquis: 0, additionnels: 0, aCorriger: 0, conformesDerniereVisite: 0 })
    expect(compte(visites, 11)).toEqual({ acquis: 0, additionnels: 0, aCorriger: 0, conformesDerniereVisite: 0 })
    expect(compte(visites, 12)).toEqual({ acquis: 1, additionnels: 1, aCorriger: 0, conformesDerniereVisite: 1 })
  })

  it('visite sans relevé : ignorée', () => {
    const visites = [v('D', '2026-10-20', 'VIP PERFECT STORE'), sansReleve('D', '2026-11-20')]
    // La visite de novembre ne fait pas perdre le statut : la dernière visite évaluée reste celle d'octobre.
    expect(compte(visites, 11)).toEqual({ acquis: 1, additionnels: 0, aCorriger: 0, conformesDerniereVisite: 0 })
    expect(compte([sansReleve('E', '2026-10-01')], 10)).toEqual({ acquis: 0, additionnels: 0, aCorriger: 0, conformesDerniereVisite: 0 })
  })

  it('cherche la première réussite dans tout l\'historique, pas seulement dans la période', () => {
    const visites = [v('A', '2026-03-02', 'BASIC PERFECT STORE'), v('A', '2026-12-02', 'BASIC PERFECT STORE')]
    expect(compte(visites, 12)).toEqual({ acquis: 1, additionnels: 0, aCorriger: 0, conformesDerniereVisite: 1 })
  })

  it('sans période : tout l\'historique, chaque acquis est additionnel', () => {
    const visites = [
      v('A', '2026-10-10', 'BASIC PERFECT STORE'), v('A', '2026-11-10', 'CORE PERFECT STORE'),
      v('B', '2026-10-12', 'BASIC PERFECT STORE'), v('B', '2026-11-12', null),
      v('C', '2026-12-05T09:30:00+01:00', 'BASIC PERFECT STORE'), v('E', '2026-12-01', null),
    ]
    expect(suiviPerfectStore(visites, null, null)).toEqual({ acquis: 3, additionnels: 3, aCorriger: 1, conformesDerniereVisite: 2 })
    // Une réussite après la fin de la période ne compte pas encore.
    expect(suiviPerfectStore(visites, '2026-10-01', '2026-11-30')).toEqual({ acquis: 2, additionnels: 2, aCorriger: 1, conformesDerniereVisite: 1 })
  })
})
