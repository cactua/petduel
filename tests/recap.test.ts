import { describe, expect, it } from 'vitest'
import { recapDue, recapMessage } from '../layers/core/server/utils/recapText'

describe('recapDue', () => {
  it('lunedì parte dalle 9 ora italiana', () => {
    // 30 novembre 2026 è lunedì; d'inverno Roma è UTC+1
    expect(recapDue(new Date('2026-11-30T07:59:00Z'))).toBe(false)
    expect(recapDue(new Date('2026-11-30T08:00:00Z'))).toBe(true)
  })

  it('gli altri giorni recupera un riepilogo saltato', () => {
    expect(recapDue(new Date('2026-12-01T03:00:00Z'))).toBe(true)
    expect(recapDue(new Date('2026-12-06T22:00:00Z'))).toBe(true)
  })
})

describe('recapMessage', () => {
  const hearts = { n: 12, name: 'Kopa', petId: 7 }
  const challenge = { slug: 'neve-2026-11-30', title: 'Neve', translations: { en: { title: 'Snow', description: '' } } }

  it('cuori e sfida insieme', () => {
    const m = recapMessage({ hearts, challenge })!
    expect(m.text).toBe('notif.recapBoth')
    expect(m.params).toMatchObject({ n: 12, name: 'Kopa', challenge: 'Neve', challengeSlug: 'neve-2026-11-30', challenge_en: 'Snow' })
    expect(m.link).toContain('7')
  })

  it('solo la sfida porta alla sfida', () => {
    const m = recapMessage({ hearts: null, challenge })!
    expect(m.text).toBe('notif.recapChallenge')
    expect(m.link).toBe('/challenges/neve-2026-11-30')
  })

  it('solo i cuori', () => {
    expect(recapMessage({ hearts, challenge: null })!.text).toBe('notif.recapHearts')
  })

  it('niente da dire, niente riepilogo', () => {
    expect(recapMessage({ hearts: null, challenge: null })).toBeNull()
  })
})
