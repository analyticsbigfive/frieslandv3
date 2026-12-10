import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { estLienPlayStore, lireManifesteApk, nomFichierApk, PACKAGE_APP, URL_PLAY_STORE } from '../utils/apkManifest'

// L'APK 1.0.10 livré est versionné dans dist-apk/ : il sert de référence.
const APK_1_0_10 = resolve(__dirname, '../dist-apk/friesland-bonnet-rouge-1.0.10-release.apk')

describe('lecture du manifeste APK', () => {
  it.skipIf(!existsSync(APK_1_0_10))('lit versionCode, versionName et package de l’APK 1.0.10', async () => {
    const m = await lireManifesteApk(new Uint8Array(readFileSync(APK_1_0_10)))
    expect(m).toEqual({ versionCode: 13, versionName: '1.0.10', package: PACKAGE_APP })
  })

  it('refuse un fichier qui n’est pas un APK', async () => {
    await expect(lireManifesteApk(new TextEncoder().encode('pas un zip'))).rejects.toThrow(/APK/)
  })

  it('nomme le fichier publié d’après la version', () => {
    expect(nomFichierApk('1.0.11')).toBe('friesland-bonnet-rouge-1.0.11.apk')
  })
})

// Un téléphone installé depuis Play ne peut pas installer l'APK direct par-dessus :
// le bouton de mise à jour doit savoir s'il mène au Play Store.
describe('estLienPlayStore', () => {
  it('reconnaît la page Play Store de l’app', () => {
    expect(URL_PLAY_STORE).toBe('https://play.google.com/store/apps/details?id=com.bdco.bonnetrouge')
    expect(estLienPlayStore(URL_PLAY_STORE)).toBe(true)
    expect(estLienPlayStore('market://details?id=com.bdco.bonnetrouge')).toBe(true)
  })

  it('refuse le lien de l’APK direct et les valeurs vides', () => {
    expect(estLienPlayStore('https://x.supabase.co/storage/v1/object/public/apk/friesland-bonnet-rouge-latest.apk')).toBe(false)
    expect(estLienPlayStore(null)).toBe(false)
    expect(estLienPlayStore('pas une url')).toBe(false)
  })
})
