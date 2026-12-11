import { describe, it, expect } from 'vitest'
// @ts-ignore module JS sans types
import { simulerMerchDms } from '../scripts/lib/imports/merch-dms.mjs'
// @ts-ignore module JS sans types
import { lireDmsClasseur } from '../scripts/lib/commun.mjs'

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
  describe('option zonesFichier', () => {
    const d = () => {
      const x = donnees([profil('11111111-1111-1111-1111-111111111111', 'padie@exemple.ci', 'COULIBALY PADIE')])
      // C2 : client du fichier « Korhogo » dont le PDV est rangé à Yopougon en base.
      x.pdvClients.push({ pdv_id: 'P2', mdm: 'C2', zone: 'YOPOUGON 4', quartier: 'Q9', geolocation_lat: 5.3, geolocation_lng: -4.0 })
      return x
    }
    const wb = () => classeur(E, [ligne('C1', 'Padié', 'padie@exemple.ci'), ligne('C2', 'Padié', 'padie@exemple.ci')])
    it('PDV hors zone du fichier : hors tournée, hors périmètre, listé', () => {
      const res = simulerMerchDms(wb(), null, d(), { debut: '2026-12-14', zonesFichier: true })
      const ops = res.operations as any[]
      expect(ops.find(o => o.type === 'profil.perimetre').territoires_assignes).toEqual(['KORHOGO'])
      expect(ops.find(o => o.type === 'regle_dms.remplacer').regle.pdv_ids).toEqual(['P1'])
      expect(res.resume.horsZones).toBe(1)
      expect(res.csv['pdv-hors-zones.csv']).toContain('YOPOUGON 4')
    })
    it('« GAGNOA » en base vaut pour « Gagnoa 1 » du fichier', () => {
      const x = d()
      x.pdvClients[0].zone = 'GAGNOA'
      const l = ligne('C1', 'Padié', 'padie@exemple.ci'); l[13] = 'Gagnoa 1'
      const res = simulerMerchDms(classeur(E, [l]), null, x, { debut: '2026-12-14', zonesFichier: true })
      expect(res.resume.horsZones).toBe(0)
      expect((res.operations as any[])[0].territoires_assignes).toEqual(['GAGNOA'])
    })
    it('sans l’option : comportement d’avant, les deux PDV gardés', () => {
      const res = simulerMerchDms(wb(), null, d(), { debut: '2026-12-14' })
      expect((res.operations as any[]).find(o => o.type === 'regle_dms.remplacer').regle.pdv_ids.sort()).toEqual(['P1', 'P2'])
      expect(res.csv['pdv-hors-zones.csv']).toBeUndefined()
    })
  })
})
