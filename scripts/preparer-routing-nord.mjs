#!/usr/bin/env node
/**
 * Prépare le fichier client « ROUTING MERCHANDISEURS NORTH.xlsx » pour les
 * imports DMS (scripts/importer-dms-pdv.mjs puis scripts/affecter-merch-dms.mjs).
 *
 * Le fichier client n'est pas un routing : c'est l'export clients DMS du Nord
 * (feuille « ROUTING NORTH ») plus un tableau zone → territoire → Sales Officer
 * (feuille « NORTH », en-têtes en ligne 4). La feuille cachée « Sheet2 » (export
 * des 4 régions) est ignorée.
 *
 * Sortie : un classeur d'une seule feuille, une ligne par customer_code, colonnes
 * DMS d'origine plus Zone, Territoire, Merchandiseur (nom du compte) et Email
 * merchandiseur. Un client présent sur plusieurs lignes garde la première qui a
 * un GPS. N'écrit rien en base (lecture seule du référentiel des territoires).
 *
 * Usage :
 *   node scripts/preparer-routing-nord.mjs [--source=chemin.xlsx] [--sortie=dossier] [--seuil-depot=10]
 */
import ExcelJS from 'exceljs'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { arg, chemin, clientServiceRole, DOWNLOADS, lireClasseur, nombre } from './lib/cli-import.mjs'
import { aGps, cleNom, csvTexte, lireCsv, norm, texteCellule } from './lib/commun.mjs'

// Sales Officer (libellé du fichier, normalisé) → compte merchandiser.
// Myriam n'a pas encore de compte : ses clients sortent sans e-mail.
const COMPTES = {
  DJESSOU: { nom: 'DJESSOU JEMIMA', email: 'jemima.djessou@frieslandcampina.com' },
  EBROTIE: { nom: 'EBROTTIE MIAN CHRISTIAN INNOCENT', email: 'fcouestsanpedro@gmail.com' },
  HERMANE: { nom: 'Guea Hermann', email: 'cnefcbouake01@gmail.com' },
  PADIE: { nom: 'COULIBALY PADIE', email: 'cnefckorhogo@gmail.com' },
  SINWINDE: { nom: 'SEWINDE NOUHOUN', email: 'nsinwinde@gmail.com' },
  'ZANGA OUATTARA': { nom: 'ZANGA OUATTARA', email: 'cnefcabengourou@gmail.com' },
  MYRIAM: { nom: 'Myriam', email: '' },
}

// Le référentiel nomme « WEST » la sous-région que le client appelle « CNO ».
const SOUS_REGION = { CNO: 'WEST' }

const source = chemin(arg('source', 'docs/routings/ROUTING MERCHANDISEURS NORTH.xlsx'))
const sortie = chemin(arg('sortie', join(DOWNLOADS, 'imports-terrain', 'preparation-routing-nord')))
const seuilDepot = nombre('seuil-depot', 10)
const txt = v => String(texteCellule(v) ?? '').trim()

const wb = await lireClasseur(source)
const feuille = nom => wb.worksheets.find(w => w.name.trim() === nom)
const wsZones = feuille('NORTH'), wsDms = feuille('ROUTING NORTH')
if (!wsZones || !wsDms) throw new Error(`Feuilles « NORTH » et « ROUTING NORTH » attendues dans ${source}`)

// ---------- Zone → territoire → Sales Officer ----------
const zones = new Map()
let colsZ = null
wsZones.eachRow((row) => {
  const vals = []
  row.eachCell({ includeEmpty: true }, (c, i) => { vals[i] = txt(c.value) })
  if (!colsZ) {
    const z = vals.findIndex(v => norm(v) === 'ZONE'), t = vals.findIndex(v => norm(v).startsWith('TERRITOIRE')), s = vals.findIndex(v => norm(v) === 'SALES OFFICER')
    if (z > 0 && t > 0 && s > 0) colsZ = { z, t, s }
    return
  }
  if (!vals[colsZ.z]) return
  const officer = vals[colsZ.s]
  const compte = COMPTES[norm(officer)]
  if (!compte) throw new Error(`Sales Officer « ${officer} » (zone ${vals[colsZ.z]}) : aucun compte prévu dans COMPTES`)
  zones.set(norm(vals[colsZ.z]), { zone: vals[colsZ.z], territoire: vals[colsZ.t], officer, compte })
})
if (!zones.size) throw new Error('Tableau ZONE / TERRITOIRES / Sales Officer introuvable dans la feuille « NORTH »')

// ---------- Clients ----------
const entetes = []
wsDms.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { entetes[i] = txt(c.value) })
const col = (debut) => { const i = entetes.findIndex(h => h && h.toLowerCase().startsWith(debut)); if (i < 0) throw new Error(`Colonne « ${debut} » introuvable`); return i }
const C = { code: col('customer_code'), nom: col('customer_name'), district: col('address3'), lat: col('latitude'), lng: col('longitude'), dist: col('distributor_name'), vendeur: col('salesman_name') }

const parCode = new Map()
let lignes = 0
const zonesInconnues = new Map()
wsDms.eachRow((row, n) => {
  if (n === 1) return
  const vals = []
  for (let i = 1; i < entetes.length; i++) vals[i] = row.getCell(i).value
  const code = txt(vals[C.code])
  if (!code) return
  lignes++
  const l = { vals, code, district: txt(vals[C.district]), lat: Number(txt(vals[C.lat])), lng: Number(txt(vals[C.lng])), dist: txt(vals[C.dist]), vendeur: txt(vals[C.vendeur]) }
  l.gps = aGps(l.lat, l.lng)
  if (!parCode.has(code)) parCode.set(code, [])
  parCode.get(code).push(l)
})

const clients = [...parCode.values()].map((ls) => {
  const garde = ls.find(l => l.gps) || ls[0]
  return { ...garde, doublons: ls }
})
for (const c of clients) {
  c.z = zones.get(norm(c.district))
  if (!c.z) zonesInconnues.set(c.district, (zonesInconnues.get(c.district) || 0) + 1)
}

// ---------- Classeur de sortie ----------
const out = new ExcelJS.Workbook()
const ws = out.addWorksheet('DMS NORD')
ws.addRow([...entetes.slice(1), 'Zone', 'Territoire', 'Merchandiseur', 'Email merchandiseur'])
for (const c of clients) {
  ws.addRow([...c.vals.slice(1).map(v => (v instanceof Date ? v : texteCellule(v) ?? '')), c.z?.zone || '', c.z?.territoire || '', c.z?.compte.nom || '', c.z?.compte.email || ''])
}
mkdirSync(sortie, { recursive: true })
const fichierSortie = join(sortie, 'dms-nord-prepare.xlsx')
await out.xlsx.writeFile(fichierSortie)

// ---------- Anomalies ----------
const sansGps = clients.filter(c => !c.gps)
const point = c => `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`
const parPoint = new Map()
clients.filter(c => c.gps).forEach(c => parPoint.set(point(c), (parPoint.get(point(c)) || 0) + 1))
const depots = [...parPoint].filter(([, n]) => n >= seuilDepot).sort((a, b) => b[1] - a[1])
const multi = clients.filter(c => c.doublons.length > 1)

// Territoire du fichier ≠ sous-région du référentiel (lecture seule).
let ecartsTerritoire = null
try {
  const { data, error } = await clientServiceRole().from('territoire').select('nom,sous_region_code').eq('actif', true)
  if (error) throw error
  const ref = new Map(data.map(t => [norm(t.nom), t.sous_region_code]))
  ecartsTerritoire = [...zones.values()].map(z => ({ ...z, ref: ref.get(norm(z.zone)) })).filter(z => z.ref !== (SOUS_REGION[z.territoire] || z.territoire))
} catch (e) { console.warn(`⚠️  Référentiel des territoires non lu (${e.message})`) }

// Responsable différent de « VISITE - ZONE SECTEUR ».
const ecartsResponsable = []
const csvZones = 'csv/VISITE - ZONE SECTEUR.csv'
if (existsSync(csvZones)) {
  const repParZone = new Map()
  for (const l of lireCsv(readFileSync(csvZones, 'utf8'))) {
    const z = norm(l.Zone || '')
    if (!repParZone.has(z)) repParZone.set(z, new Set())
    if (l['Sales rep']) repParZone.get(z).add(l['Sales rep'].trim())
  }
  for (const z of zones.values()) {
    const reps = [...(repParZone.get(norm(z.zone)) || [])]
    if (reps.length && !reps.some(r => cleNom(r) === cleNom(z.compte.nom))) ecartsResponsable.push({ ...z, reps })
  }
}

const parOfficer = new Map()
for (const c of clients.filter(c => c.z)) {
  const k = c.z.officer
  if (!parOfficer.has(k)) parOfficer.set(k, { z: c.z, zones: new Set(), clients: 0, sansGps: 0 })
  const o = parOfficer.get(k)
  o.zones.add(c.z.zone); o.clients++; if (!c.gps) o.sansGps++
}

const rapport = `# Préparation du routing Nord

Source : \`${source}\` — ${lignes} lignes, ${clients.length} clients (customer_code), ${zones.size} zones.
Sortie : \`${fichierSortie}\`

## Sales Officers

| Sales Officer | Territoire | Zones | Clients | sans GPS | Compte |
|---|---|---|---|---|---|
${[...parOfficer.values()].sort((a, b) => b.clients - a.clients).map(o => `| ${o.z.officer} | ${o.z.territoire} | ${[...o.zones].join(', ')} | ${o.clients} | ${o.sansGps} | ${o.z.compte.email || '**aucun compte**'} |`).join('\n')}

## Anomalies

- ${sansGps.length} clients sans GPS (0 ou vide) : ils entrent en tournée sans position.
- ${depots.length} points GPS partagés par ${seuilDepot} clients ou plus (${depots.reduce((s, [, n]) => s + n, 0)} clients) : probablement des dépôts.
- ${multi.length} clients présents sur plusieurs lignes (plusieurs distributeurs ou vendeurs) : une seule ligne gardée, détail dans \`clients-plusieurs-lignes.csv\`.
${zonesInconnues.size ? `- Zones absentes du tableau « NORTH » : ${[...zonesInconnues].map(([z, n]) => `${z || '(vide)'} (${n})`).join(', ')} — clients sans merchandiser.\n` : ''}${ecartsTerritoire == null ? '- Référentiel des territoires non lu : écarts de sous-région non contrôlés.\n' : ecartsTerritoire.map(z => `- ${z.zone} : ${z.territoire} dans le fichier, ${z.ref || 'absent'} dans le référentiel (non modifié).`).join('\n') + (ecartsTerritoire.length ? '\n' : '')}${ecartsResponsable.map(z => `- ${z.zone} : ${z.officer} dans le fichier, ${z.reps.join(' / ')} dans « VISITE - ZONE SECTEUR ».`).join('\n')}
`
writeFileSync(join(sortie, 'rapport.md'), rapport, 'utf8')
writeFileSync(join(sortie, 'clients-plusieurs-lignes.csv'), csvTexte(['customer_code', 'customer_name', 'Ligne gardée', 'Zone', 'Distributeur', 'Vendeur', 'Latitude', 'Longitude'],
  multi.flatMap(c => c.doublons.map(l => [c.code, txt(c.vals[C.nom]), l === c.doublons.find(x => x.gps) || (!c.doublons.some(x => x.gps) && l === c.doublons[0]) ? 'oui' : '', l.district, l.dist, l.vendeur, l.lat || '', l.lng || '']))), 'utf8')
writeFileSync(join(sortie, 'clients-sans-gps.csv'), csvTexte(['customer_code', 'customer_name', 'Zone', 'Sales Officer'], sansGps.map(c => [c.code, txt(c.vals[C.nom]), c.district, c.z?.officer || ''])), 'utf8')
console.log(rapport)
