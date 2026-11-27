import { createHash, createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { checkTelegramLogin } from '../layers/core/server/utils/telegram'

const TOKEN = '123456:test-token'
const NOW = Date.UTC(2026, 10, 27, 12)

// Firma come la fa Telegram: HMAC-SHA256 delle righe chiave=valore in ordine, con chiave SHA256(token)
function signed(fields: Record<string, string | number>, token = TOKEN) {
  const check = Object.entries(fields).map(([k, v]) => `${k}=${v}`).sort().join('\n')
  const hash = createHmac('sha256', createHash('sha256').update(token).digest()).update(check).digest('hex')
  return { ...fields, hash }
}

describe('accesso con Telegram', () => {
  const fresh = { id: 42, first_name: 'Volpe', username: 'volpe', auth_date: NOW / 1000 - 60 }

  it('accetta i dati firmati con il token del bot', () => {
    expect(checkTelegramLogin(signed(fresh), TOKEN, NOW)).toBe('ok')
  })

  it('rifiuta i dati cambiati dopo la firma', () => {
    expect(checkTelegramLogin({ ...signed(fresh), id: 43 }, TOKEN, NOW)).toBe('bad')
  })

  it('rifiuta una firma fatta con un altro bot', () => {
    expect(checkTelegramLogin(signed(fresh, '999:altro'), TOKEN, NOW)).toBe('bad')
  })

  it('rifiuta dati firmati più di un giorno fa', () => {
    expect(checkTelegramLogin(signed({ ...fresh, auth_date: NOW / 1000 - 2 * 86_400 }), TOKEN, NOW)).toBe('expired')
  })

  it('rifiuta un hash che non è esadecimale', () => {
    expect(checkTelegramLogin({ ...fresh, hash: 'nope' }, TOKEN, NOW)).toBe('bad')
  })
})
