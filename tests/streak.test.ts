import { describe, expect, it } from 'vitest'
import { cleanOffset, localDay, streakDays } from '../layers/core/shared/streak'

describe('localDay', () => {
  it('usa il fuso di chi vota', () => {
    const at = new Date('2026-11-28T23:30:00Z')
    expect(localDay(at, 0)).toBe('2026-11-28')
    // Roma d'inverno (UTC+1): è già il 29
    expect(localDay(at, -60)).toBe('2026-11-29')
    // New York (UTC-5): è ancora il 28
    expect(localDay(at, 300)).toBe('2026-11-28')
  })
})

describe('streakDays', () => {
  it('conta i giorni di fila fino a oggi', () => {
    expect(streakDays(['2026-11-26', '2026-11-27', '2026-11-28'], '2026-11-28')).toBe(3)
  })

  it('se oggi non hai ancora votato la serie arriva a ieri e non è rotta', () => {
    expect(streakDays(['2026-11-26', '2026-11-27'], '2026-11-28')).toBe(2)
  })

  it('un giorno saltato la interrompe', () => {
    expect(streakDays(['2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28'], '2026-11-28')).toBe(2)
    expect(streakDays(['2026-11-25', '2026-11-26'], '2026-11-28')).toBe(0)
  })

  it('passa il cambio di mese e ignora i doppioni', () => {
    expect(streakDays(['2026-10-31', '2026-11-01', '2026-11-01'], '2026-11-01')).toBe(2)
  })

  it('nessun voto, nessuna serie', () => {
    expect(streakDays([], '2026-11-28')).toBe(0)
  })
})

describe('cleanOffset', () => {
  it('accetta solo scarti di fuso veri', () => {
    expect(cleanOffset('-60')).toBe(-60)
    expect(cleanOffset(330)).toBe(330)
    expect(cleanOffset('abc')).toBe(0)
    expect(cleanOffset(5000)).toBe(0)
    expect(cleanOffset(1.5)).toBe(0)
  })
})
