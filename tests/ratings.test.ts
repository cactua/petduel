import { describe, expect, it } from 'vitest'
import { SITE_SETTINGS_DEFAULT, lowerRating, ratingsUpTo, siteSettingsSchema } from '#shared/models'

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
