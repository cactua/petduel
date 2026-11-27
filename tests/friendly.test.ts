import { describe, expect, it } from 'vitest'
import { COMPLIMENTS, NEW_ACCOUNT_VOTE_WEIGHT, PHOTO_REPORT_REASONS, artistSettingsSchema, entryIdUrl, entrySlug, entryUrl, rankingPath, reportSchema, signupSchema, type Species } from '#shared/models'
import { BURST_LIMIT, BURST_WINDOW_MS, NEW_ACCOUNT_DAYS, USER_DAILY_CAP, accountVoteWeight, burstWindow, isBurst } from '#shared/voteRules'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 10, 3, 12)

describe('peso dei voti con account', () => {
  const old = new Date(NOW - 30 * DAY)

  it('un account vecchio vota a peso pieno', () => {
    expect(accountVoteWeight(1, old, NOW)).toBe(1)
  })

  it('un account nuovo vota a peso ridotto finché non passano i giorni', () => {
    expect(accountVoteWeight(1, new Date(NOW - DAY), NOW)).toBe(NEW_ACCOUNT_VOTE_WEIGHT)
    expect(accountVoteWeight(1, new Date(NOW - NEW_ACCOUNT_DAYS * DAY - 1), NOW)).toBe(1)
  })

  it('oltre il tetto giornaliero il voto non conta', () => {
    expect(accountVoteWeight(USER_DAILY_CAP, old, NOW)).toBe(1)
    expect(accountVoteWeight(USER_DAILY_CAP + 1, old, NOW)).toBe(0)
  })

  it('un account che non esiste più non vota a peso pieno', () => {
    expect(accountVoteWeight(1, null, NOW)).toBe(NEW_ACCOUNT_VOTE_WEIGHT)
  })
})

describe('raffiche di voti', () => {
  it('scatta solo oltre la soglia', () => {
    expect(isBurst(BURST_LIMIT)).toBe(false)
    expect(isBurst(BURST_LIMIT + 1)).toBe(true)
  })

  it('ogni ora è una finestra nuova', () => {
    const start = burstWindow(NOW) * BURST_WINDOW_MS
    expect(burstWindow(start + BURST_WINDOW_MS - 1)).toBe(burstWindow(start))
    expect(burstWindow(start + BURST_WINDOW_MS)).toBe(burstWindow(start) + 1)
  })
})

describe('iscrizione e regole', () => {
  const base = { email: 'a@example.test', username: 'prova_utente', password: 'Una-password-lunga-1' }

  it('senza accettare le regole non ci si iscrive', () => {
    expect(signupSchema.safeParse({ ...base, rules: false }).success).toBe(false)
    expect(signupSchema.safeParse(base).success).toBe(false)
  })

  it('senza confermare i 14 anni non ci si iscrive', () => {
    expect(signupSchema.safeParse({ ...base, rules: true, age: false }).success).toBe(false)
  })

  it('accettando le regole e confermando l\'età sì', () => {
    expect(signupSchema.safeParse({ ...base, rules: true, age: true }).success).toBe(true)
  })
})

describe('segnalazioni', () => {
  it('le immagini fatte con l\'IA si possono segnalare', () => {
    expect(PHOTO_REPORT_REASONS).toContain('ai')
    expect(reportSchema.safeParse({ target: 'photo', id: 1, reason: 'ai', note: '' }).success).toBe(true)
  })

  it('un motivo da immagine non vale per un profilo', () => {
    expect(reportSchema.safeParse({ target: 'user', username: 'qualcuno', reason: 'ai', note: '' }).success).toBe(false)
  })
})

describe('impostazioni da artista', () => {
  it('le commissioni sono facoltative', () => {
    const parsed = artistSettingsSchema.parse({ isArtist: true, links: [] })
    expect(parsed.commissions).toBe('')
  })

  it('accetta solo stati noti', () => {
    expect(artistSettingsSchema.safeParse({ isArtist: true, links: [], commissions: 'open', commissionsUrl: 'https://ko-fi.com/x' }).success).toBe(true)
    expect(artistSettingsSchema.safeParse({ isArtist: true, links: [], commissions: 'forse' }).success).toBe(false)
  })
})

describe('complimenti', () => {
  it('sono una lista chiusa, senza testo libero', () => {
    expect(COMPLIMENTS.length).toBeGreaterThan(0)
    expect(new Set(COMPLIMENTS).size).toBe(COMPLIMENTS.length)
  })
})

describe('indirizzi', () => {
  it('la pagina di un partecipante ha proprietario e nome, senza numeri', () => {
    expect(entryUrl({ owner: 'cactua', name: 'Cactua' })).toBe('/u/cactua/cactua')
    expect(entryUrl({ owner: 'giulia', name: 'Mr. Biscotto Jr' })).toBe('/u/giulia/mr-biscotto-jr')
  })

  it('il nome nell\x27indirizzo toglie accenti e simboli ma tiene gli altri alfabeti', () => {
    expect(entrySlug('Ñoño  Pérez!')).toBe('nono-perez')
    expect(entrySlug('Luna')).toBe(entrySlug('luna'))
    expect(entrySlug('猫ちゃん')).toBe('猫ちゃん')
    expect(entryUrl({ owner: 'a', name: '猫' })).toBe('/u/a/%E7%8C%AB')
  })

  it('un nome di soli simboli usa la parola del sito', () => {
    expect(entrySlug('🐱🐱')).toBe('pet')
  })

  it('il vecchio indirizzo con il numero usa la parola del sito', () => {
    expect(entryIdUrl(7)).toBe('/pet/7')
  })

  it('senza categoria la coccarda porta alla classifica generale', () => {
    const cats = [{ id: 'cat', slug: 'cats' }]
    expect(rankingPath('' as Species, cats)).toBe('/leaderboard')
    expect(rankingPath(undefined, cats)).toBe('/leaderboard')
    expect(rankingPath('cat', cats)).toBe('/leaderboard/cats')
    expect(rankingPath('dog', cats)).toBe('/leaderboard')
  })
})
