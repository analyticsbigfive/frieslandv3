import { describe, it, expect } from 'vitest'
import { photoPdv, lienItineraire } from '../utils/reperePdv'

describe('photoPdv', () => {
  it('rend une URL complète', () => {
    expect(photoPdv({ image_url: 'https://x.supabase.co/storage/v1/object/public/visite-images/a.jpg' }))
      .toBe('https://x.supabase.co/storage/v1/object/public/visite-images/a.jpg')
  })

  it('ignore un chemin AppSheet non migré ou une photo absente', () => {
    expect(photoPdv({ image_url: 'PDV_Images/912fa7e5.Image.142401.jpg' })).toBeNull()
    expect(photoPdv({ image_url: null })).toBeNull()
    expect(photoPdv(null)).toBeNull()
  })
})

describe('lienItineraire', () => {
  it('rend un itinéraire Google Maps vers le PDV', () => {
    expect(lienItineraire({ geolocation_lat: 5.2981, geolocation_lng: -4.0012 }))
      .toBe('https://www.google.com/maps/dir/?api=1&destination=5.2981,-4.0012')
  })

  it('accepte des coordonnées en texte', () => {
    expect(lienItineraire({ geolocation_lat: '5.3', geolocation_lng: '-4' }))
      .toBe('https://www.google.com/maps/dir/?api=1&destination=5.3,-4')
  })

  it('pas de lien sans GPS valable', () => {
    expect(lienItineraire({ geolocation_lat: null, geolocation_lng: -4 })).toBe('')
    expect(lienItineraire({ geolocation_lat: 0, geolocation_lng: 0 })).toBe('')
    expect(lienItineraire({ geolocation_lat: 'abc', geolocation_lng: '-4' })).toBe('')
    expect(lienItineraire(undefined)).toBe('')
  })
})
