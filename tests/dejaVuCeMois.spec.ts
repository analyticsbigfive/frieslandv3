import { describe, it, expect } from 'vitest'
import { bornesDuMois, jourMois, messageDejaVu } from '../utils/dejaVuCeMois'

describe('bornesDuMois', () => {
  it('rend le premier et le dernier jour du mois', () => {
    expect(bornesDuMois('2026-11-30')).toEqual({ debut: '2026-11-01', fin: '2026-11-30' })
    expect(bornesDuMois('2026-12-05')).toEqual({ debut: '2026-12-01', fin: '2026-12-31' })
    expect(bornesDuMois('2028-02-10')).toEqual({ debut: '2028-02-01', fin: '2028-02-29' })
  })
})

describe('jourMois', () => {
  it('lit une date ou un horodatage', () => {
    expect(jourMois('2026-11-12')).toBe('12/11')
    expect(jourMois('2026-11-03T09:15:00+00:00')).toBe('03/11')
  })
})

describe('messageDejaVu', () => {
  const auj = '2026-11-30'

  it('rien à signaler : la visite comptera', () => {
    expect(messageDejaVu({}, auj)).toBeNull()
    expect(messageDejaVu({ derniereVisite: null, tourneePrevue: null }, auj)).toBeNull()
  })

  it('déjà visité plus tôt dans le mois', () => {
    expect(messageDejaVu({ derniereVisite: '2026-11-12T10:00:00+00:00' }, auj))
      .toBe('Vous avez déjà visité ce PDV le 12/11. Cette visite ne comptera pas dans votre objectif du mois.')
  })

  it("déjà visité aujourd'hui", () => {
    expect(messageDejaVu({ derniereVisite: '2026-11-30T08:00:00+00:00' }, auj)).toContain("aujourd'hui")
  })

  it('prévu dans une autre tournée du mois, passée ou à venir', () => {
    expect(messageDejaVu({ tourneePrevue: '2026-11-04' }, auj)).toContain('était prévu dans votre tournée du 04/11')
    expect(messageDejaVu({ tourneePrevue: '2026-12-02' }, '2026-12-01')).toContain('est prévu dans votre tournée du 02/12')
  })

  it('la visite passe avant la tournée prévue', () => {
    expect(messageDejaVu({ derniereVisite: '2026-11-12', tourneePrevue: '2026-11-20' }, auj)).toContain('déjà visité')
  })
})
