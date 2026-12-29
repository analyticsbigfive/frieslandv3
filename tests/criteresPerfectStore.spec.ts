import { describe, expect, it } from 'vitest'
import {
  construireCriteres, libelleElement, listeFrancaise, pctCritere, segmentsAssortiment, texteEcart, texteExigences, texteSeuilsDisponibilite,
} from '../utils/criteresPerfectStore'
import { entreeCriteres } from './fixtures/criteresPerfectStore'

describe('critères Perfect Store', () => {
  const c = construireCriteres(entreeCriteres)

  it('ramène les codes de niveau aux clés et les classe du plus haut au plus bas', () => {
    expect(c.niveaux.map(n => [n.cle, n.libelle])).toEqual([
      ['FLAGSHIP', 'Flagship'], ['VIP', 'VIP'], ['CORE', 'Core'], ['BASIC', 'Basic'],
    ])
  })

  it('disponibilité : une note minimale par famille, dans l\'ordre EVAP, IMP, SCM', () => {
    expect(c.seuilsCategorie).toEqual([{ code: 'EVAP', seuil_min: 60 }, { code: 'IMP', seuil_min: 70 }, { code: 'SCM', seuil_min: null }])
    expect(texteSeuilsDisponibilite(c)).toBe('EVAP 60 %, IMP 70 %')
    expect(texteSeuilsDisponibilite(construireCriteres({ ...entreeCriteres, seuilsCategorie: [] }))).toBe('Non défini')
  })

  it('garde les grilles par type de point de vente, dans l\'ordre d\'affichage', () => {
    expect(c.segments.map(s => s.libelle)).toEqual(['Boutique', 'Pushcart'])
    const boutique = c.segments[0]
    // « Jamais exigé » (requis = false partout) n'apparaît pas.
    expect(boutique.elements.map(e => e.nom)).toEqual(['Affiche', 'Full branding', 'Maison BR', 'Wobler', 'Hotesses', 'Standard'])
    expect(boutique.elements.find(e => e.nom === 'Wobler')).toMatchObject({ facultatif: true, niveaux: ['CORE', 'VIP', 'FLAGSHIP'] })
  })

  it('n\'exige pas les éléments facultatifs', () => {
    const b = c.segments[0].exigences
    expect(b.BASIC).toEqual({ visibilite: ['Affiche', 'Maison BR'], promotion: ['Standard'] })
    expect(b.CORE).toEqual(b.BASIC)
    expect(b.FLAGSHIP.visibilite).toEqual(['Affiche', 'Full branding', 'Maison BR'])
  })

  it('décrit ce qui s\'ajoute, et ce qui disparaît, d\'un niveau à l\'autre', () => {
    const [boutique, pushcart] = c.segments
    expect(texteExigences(boutique.exigences.BASIC)).toBe('Affiche, Maison BR · Promotion : Standard')
    expect(texteEcart(boutique.ecarts.CORE)).toBe('Rien de plus')
    expect(texteEcart(boutique.ecarts.VIP)).toBe('Promotion : + Hotesses')
    expect(texteEcart(boutique.ecarts.FLAGSHIP)).toBe('+ Full branding')
    expect(texteEcart(pushcart.ecarts.FLAGSHIP)).toBe('+ Full branding ; sans Affiche')
  })

  it('n\'écrit pas « Promotion : Promotion »', () => {
    expect(texteExigences({ visibilite: ['Affiche'], promotion: ['Promotion'] })).toBe('Affiche · Promotion')
    expect(texteEcart({ visibilite: { ajoutes: ['Thermos'], retires: [] }, promotion: { ajoutes: ['Promotion'], retires: [] } })).toBe('+ Thermos · + Promotion')
    expect(texteExigences({ visibilite: [], promotion: [] })).toBe('Rien d\'exigé')
  })

  it('met en forme les libellés', () => {
    expect(libelleElement('FULL BRANDING')).toBe('Full branding')
    expect(libelleElement('MAISON BR')).toBe('Maison BR')
    expect(libelleElement('sign board')).toBe('Sign board')
    expect(libelleElement('TG (activités promotionnelles)')).toBe('TG (activités promotionnelles)')
    expect(listeFrancaise(['BR 150g', 'BR 15g'])).toBe('BR 150g et BR 15g')
    expect(listeFrancaise(['a', 'b', 'c'])).toBe('a, b et c')
    expect(pctCritere(85)).toBe('85 %')
    expect(pctCritere(null)).toBe('Non défini')
    expect(segmentsAssortiment(c)).toEqual(['Boutique', 'Minimarket'])
    expect(c.assortiments.map(a => `${a.segment} ${a.grade}`)).toEqual(['Boutique A', 'Boutique B', 'Minimarket A'])
  })
})
