import { describe, expect, it } from 'vitest'
import { SITE_SETTINGS_DEFAULT, lowerRating, ratingsUpTo, siteSettingsSchema } from '#shared/models'
import { canSeePublicImage } from '../layers/core/server/utils/ratings'

describe('livelli di maturità', () => {
  it('ogni livello comprende quelli prima', () => {
    expect(ratingsUpTo('safe')).toEqual(['safe'])
    expect(ratingsUpTo('suggestive')).toEqual(['safe', 'suggestive'])
    expect(ratingsUpTo('explicit')).toEqual(['safe', 'suggestive', 'explicit'])
  })

  it('il filtro di chi guarda non supera il massimo del sito', () => {
    expect(lowerRating('explicit', 'safe')).toBe('safe')
    expect(lowerRating('explicit', 'suggestive')).toBe('suggestive')
    expect(lowerRating('safe', 'explicit')).toBe('safe')
  })

  it('il sito parte solo sicuro, e le impostazioni salvate prima valgono ancora', () => {
    expect(SITE_SETTINGS_DEFAULT.maxRating).toBe('safe')
    const { maxRating: _, ...old } = SITE_SETTINGS_DEFAULT
    expect(siteSettingsSchema.safeParse({ ...SITE_SETTINGS_DEFAULT, ...old }).success).toBe(true)
    expect(siteSettingsSchema.safeParse({ ...SITE_SETTINGS_DEFAULT, maxRating: 'nsfw' }).success).toBe(false)
  })
})

describe('immagini aperte con il link diretto', () => {
  it('una foto sicura e approvata si apre a tutti', () => {
    expect(canSeePublicImage({ status: 'approved', rating: 'safe' }, ['safe'])).toBe(true)
  })

  it('una foto esplicita si apre solo a chi ha scelto quel livello', () => {
    const photo = { status: 'approved', rating: 'explicit' } as const
    expect(canSeePublicImage(photo, ['safe'])).toBe(false)
    expect(canSeePublicImage(photo, ['safe', 'suggestive'])).toBe(false)
    expect(canSeePublicImage(photo, ratingsUpTo('explicit'))).toBe(true)
  })

  it('in attesa o rifiutata non si apre, qualunque sia il filtro', () => {
    expect(canSeePublicImage({ status: 'pending', rating: 'safe' }, ratingsUpTo('explicit'))).toBe(false)
    expect(canSeePublicImage({ status: 'rejected', rating: 'safe' }, ratingsUpTo('explicit'))).toBe(false)
  })
})
