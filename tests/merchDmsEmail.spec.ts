import { describe, it, expect } from 'vitest'
// @ts-ignore module JS sans types
import { simulerMerchDms } from '../scripts/lib/imports/merch-dms.mjs'
// @ts-ignore module JS sans types
import { lireDmsClasseur } from '../scripts/lib/commun.mjs'
// @ts-ignore module JS sans types
import { validerOperation, OPERATIONS_PAR_IMPORT } from '../scripts/lib/imports/operations.mjs'

// Classeur ExcelJS minimal (lireDmsClasseur lit worksheets[0]).
function classeur(entetes: string[], lignes: string[][]) {
  const rangee = (vals: string[]) => ({
    eachCell: (_o: any, f: (c: any, i: number) => void) => vals.forEach((v, i) => f({ value: v }, i + 1)),
    getCell: (i: number) => ({ value: vals[i - 1] ?? '' }),
  })
  const toutes = [entetes, ...lignes]
  return { worksheets: [{ getRow: (n: number) => rangee(toutes[n - 1]), eachRow: (f: (r: any, n: number) => void) => toutes.forEach((v, i) => f(rangee(v), i + 1)) }] }
}

// Export du Nord : pas de colonne address2, compte désigné par son e-mail.
const E = ['distributor_region', 'distributor_code', 'distributor_name', 'salesman_code', 'salesman_name', 'customer_code', 'customer_name', 'address1(street)', 'address3(district)', 'latitude', 'longitude', 'contact_person_first_name', 'local_sub_channel_name', 'Zone', 'Territoire', 'Merchandiseur', 'Email merchandiseur']
const ligne = (code: string, merch: string, email: string) => ['NORTH', 'D1', 'NDA', 'S1', 'VENDEUR', code, `Client ${code}`, '', 'Korhogo', '9.45', '-5.63', '', 'BOUTIQUE', 'Korhogo', 'CNE', merch, email]
const profil = (id: string, email: string, nom: string, role = 'merchandiser') => ({ id, email, nom, role, is_active: true, employeur: 'friesland', zone_assignee: 'KORHOGO', territoires_assignes: ['KORHOGO', 'FERKE'], quartiers_assignes: [] })
const donnees = (profils: any[]) => ({
  profils, distributeurs: [{ nom: 'NDA' }], aliasImport: [],
  pdvClients: [{ pdv_id: 'P1', mdm: 'C1', zone: 'KORHOGO', quartier: 'Q1', geolocation_lat: 9.45, geolocation_lng: -5.63 }],
  visibles: [{ pdv_id: 'P1', zone: 'KORHOGO', quartier: 'Q1' }], regles: [], reglesPdv: [], tournees: [], appareils: [],
})

describe('affectation DMS : export sans address2, compte par e-mail', () => {
  it('address2 absent : le fichier se lit, quartier vide', () => {
    const { clients } = lireDmsClasseur(classeur(E, [ligne('C1', 'Padié', 'PADIE@exemple.ci')]))
    expect(clients[0]).toMatchObject({ code: 'C1', quartier: '', merch: 'Padié', emailMerch: 'padie@exemple.ci' })
  })
  it('e-mail du fichier : compte retrouvé même si le nom ne correspond pas', () => {
    const res = simulerMerchDms(classeur(E, [ligne('C1', 'Padié', 'padie@exemple.ci')]), null,
      donnees([profil('11111111-1111-1111-1111-111111111111', 'padie@exemple.ci', 'COULIBALY PADIE'), profil('22222222-2222-2222-2222-222222222222', 'autre@exemple.ci', 'PADIE')]), { debut: '2026-12-14' })
    expect(res.resume).toMatchObject({ affectes: 1, sansCompte: 0 })
    expect((res.operations as any[])[0]).toMatchObject({ type: 'profil.perimetre', user_id: '11111111-1111-1111-1111-111111111111' })
    expect(res.rapport).toContain('territoire(s) retiré(s) du périmètre : FERKE')
  })
  it('e-mail inconnu : repli sur le nom, et anomalie signalée', () => {
    const res = simulerMerchDms(classeur(E, [ligne('C1', 'COULIBALY PADIE', 'inconnu@exemple.ci')]), null,
      donnees([profil('11111111-1111-1111-1111-111111111111', 'padie@exemple.ci', 'Padie Coulibaly')]), { debut: '2026-12-14' })
    expect(res.resume.affectes).toBe(1)
    expect(res.rapport).toContain('inconnu@exemple.ci sans compte merchandiser actif')
  })
  it('sans e-mail ni compte à ce nom : non affecté', () => {
    const res = simulerMerchDms(classeur(E, [ligne('C1', 'Myriam', '')]), null, donnees([profil('11111111-1111-1111-1111-111111111111', 'padie@exemple.ci', 'COULIBALY PADIE')]), { debut: '2026-12-14' })
    expect(res.resume).toMatchObject({ affectes: 0, sansCompte: 1 })
    expect(res.operations).toEqual([])
  })
  describe('option zonesFichier : on suit le fichier', () => {
    const ID = '11111111-1111-1111-1111-111111111111'
    const REGLE = '33333333-3333-3333-3333-333333333333'
    const d = () => {
      const x: any = donnees([
        profil(ID, 'padie@exemple.ci', 'COULIBALY PADIE'),
        { ...profil('44444444-4444-4444-4444-444444444444', 'atom@exemple.ci', 'AGENT ATOM'), employeur: 'atom', zone_assignee: 'YOPOUGON 4', territoires_assignes: ['YOPOUGON 4'] },
      ])
      x.territoires = [{ id: 1, code: 'KGO', nom: 'Korhogo', sous_region_code: 'CNE' }, { id: 2, code: 'BKE 1', nom: 'Bouake 1', sous_region_code: 'CNE' }]
      x.aliasTerritoire = []
      // C2 : rangé à Bouaké en base (GPS faux) ; C3 : rangé dans un territoire Atom.
      x.pdvClients.push({ pdv_id: 'P2', mdm: 'C2', zone: 'BOUAKE 1', territory_code: 'BKE 1', region: 'CNE', quartier: 'KOKO', area_code: 'A1', geolocation_lat: 7.69, geolocation_lng: -5.03 })
      x.pdvClients.push({ pdv_id: 'P3', mdm: 'C3', zone: 'YOPOUGON 4', territory_code: 'YOP 4', region: 'ABIDJAN 2', quartier: 'Q9', area_code: null, geolocation_lat: 5.3, geolocation_lng: -4.0 })
      x.visibles.push({ pdv_id: 'P2', zone: 'BOUAKE 1', quartier: 'KOKO' }, { pdv_id: 'P3', zone: 'YOPOUGON 4', quartier: 'Q9' })
      x.regles = [{ id: REGLE, user_id: ID, label: 'Portefeuille périmètre — KORHOGO', mode: 'perimetre', is_active: true, days_of_week: [1, 2, 3, 4, 5, 6] }]
      return x
    }
    const wb = () => classeur(E, ['C1', 'C2', 'C3'].map(c => ligne(c, 'Padié', 'padie@exemple.ci')))
    const res = simulerMerchDms(wb(), null, d(), { debut: '2026-12-14', pregenerer: 7, zonesFichier: true })
    const ops = res.operations as any[]

    it('PDV rangé ailleurs : réaligné sur la zone du fichier, quartier vidé, et en tournée', () => {
      expect(ops[0]).toEqual({ type: 'pdv.maj', lignes: [{ pdv_id: 'P2', valeurs: { zone: 'KORHOGO', territory_code: 'KGO', region: 'CNE', quartier: null, area_code: null } }] })
      expect(ops.find(o => o.type === 'regle_dms.remplacer').regle.pdv_ids.sort()).toEqual(['P1', 'P2'])
      expect(ops.find(o => o.type === 'profil.perimetre').territoires_assignes).toEqual(['KORHOGO'])
      expect(res.resume).toMatchObject({ realignes: 1, horsZones: 1 })
    })
    it('PDV d’un territoire Atom : non déplacé, hors tournée, listé', () => {
      expect(JSON.stringify(ops)).not.toContain('P3')
      expect(res.csv['pdv-hors-zones.csv']).toContain('territoire Atom')
    })
    it('ancienne règle « Portefeuille périmètre » désactivée, tournées recalculées', () => {
      expect(ops.find(o => o.type === 'regle.jours')).toEqual({ type: 'regle.jours', template_id: REGLE, days_of_week: [1, 2, 3, 4, 5, 6], is_active: false })
      expect(ops.at(-1)).toEqual({ type: 'tournees.recalculer', user_id: ID, debut: '2026-12-14', fin: '2026-12-20' })
    })
    it('retour arrière : territoire, quartier et règle d’avant', () => {
      const retour = res.retour as any[]
      expect(retour.find(o => o.type === 'pdv.maj').lignes[0]).toEqual({ pdv_id: 'P2', valeurs: { zone: 'BOUAKE 1', territory_code: 'BKE 1', region: 'CNE', quartier: 'KOKO', area_code: 'A1' } })
      expect(retour.find(o => o.type === 'regle.jours').is_active).toBe(true)
    })
    it('opérations et retour valides pour l’import merch-dms', () => {
      for (const op of [...ops, ...res.retour.filter(Boolean)]) if ((op as any).regle !== null) expect(() => validerOperation(op, OPERATIONS_PAR_IMPORT['merch-dms'])).not.toThrow()
    })
    it('« GAGNOA » en base vaut pour « Gagnoa 1 » du fichier : rien à réaligner', () => {
      const x = d()
      x.pdvClients[0].zone = 'GAGNOA'
      const l = ligne('C1', 'Padié', 'padie@exemple.ci'); l[13] = 'Gagnoa 1'
      expect(simulerMerchDms(classeur(E, [l]), null, x, { debut: '2026-12-14', zonesFichier: true }).resume).toMatchObject({ realignes: 0, horsZones: 0 })
    })
    it('sans l’option : comportement d’avant', () => {
      const r = simulerMerchDms(wb(), null, d(), { debut: '2026-12-14', pregenerer: 7 })
      expect((r.operations as any[]).map(o => o.type)).toEqual(['profil.perimetre', 'regle_dms.remplacer', 'tournees.generer'])
      expect(r.csv['pdv-hors-zones.csv']).toBeUndefined()
    })
  })
})
