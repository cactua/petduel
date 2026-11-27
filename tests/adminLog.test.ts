import { describe, expect, it } from 'vitest'
import { describeAdminAction as describe_ } from '../layers/core/shared/adminLog'
import itMessages from '../layers/core/i18n/locales/it.json'

// Traduttore minimo sui testi italiani: {param} e {'@'} come vue-i18n
const t = (key: string, params: Record<string, unknown> = {}) => {
  const raw = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], itMessages)
  return typeof raw === 'string' ? raw.replace(/\{'([^']*)'\}/g, '$1').replace(/\{(\w+)\}/g, (m, k: string) => String(params[k] ?? m)) : key
}
const describeAdminAction = (action: string, detail: string) => describe_(action, detail, t)

describe('registro admin in parole', () => {
  it('segnalazione archiviata su un utente', () => {
    const r = describeAdminAction('POST reports', '{"action":"dismiss","target":"user","id":166}')
    expect(r).toMatchObject({ kind: 'reports', text: 'Ha archiviato le segnalazioni sull\'utente #166' })
  })
  it('foto rifiutata con il motivo', () => {
    const r = describeAdminAction('POST photos/12', '{"action":"reject","reason":"Sfocata"}')
    expect(r).toMatchObject({ kind: 'photos', tone: 'bad', text: 'Ha rifiutato la foto #12 · “Sfocata”' })
  })
  it('più cambi su un utente in una frase', () => {
    expect(describeAdminAction('PATCH users/4', '{"role":"admin","password":"***"}').text)
      .toBe('Ha reso admin l\'utente #4 e ha cambiato la password dell\'utente #4')
  })
  it('sfida programmata e campagna in pausa', () => {
    expect(describeAdminAction('POST challenges', '{"title":"Linguaccia","startDate":"2026-12-07"}').text).toBe('Ha programmato la sfida “Linguaccia” dal 7/12/2026')
    expect(describeAdminAction('PATCH ads/3', '{"active":false}').text).toBe('Ha messo in pausa la campagna #3')
  })
  it('azione sconosciuta o dati illeggibili: resta il testo grezzo', () => {
    expect(describeAdminAction('POST nuova-cosa', 'non json')).toMatchObject({ kind: 'other', text: 'POST nuova-cosa' })
  })
})

describe('impostazioni nel registro', () => {
  it('dice cosa è cambiato, da cosa a cosa', () => {
    const detail = JSON.stringify({ changes: [{ key: 'maxPetsPerUser', from: null, to: 3 }, { key: 'uploadsOpen', from: true, to: false }] })
    expect(describeAdminAction('PUT settings', detail)).toMatchObject({
      kind: 'settings',
      text: 'Ha cambiato le impostazioni · Voci per utente: nessun limite → 3 · Caricamenti aperti: sì → no',
    })
  })
})
