import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

// Dati firmati validi per un giorno
const MAX_AGE_S = 86_400

/**
 * Controlla i dati che Telegram firma con il token del bot (come nel Login Widget): l'impronta è
 * HMAC-SHA256 delle coppie chiave=valore in ordine alfabetico, una per riga, con chiave SHA256(token).
 * 'ok', 'bad' (firma sbagliata) o 'expired' (firmati da più di un giorno)
 */
export function checkTelegramLogin(data: Record<string, string | number | undefined>, token: string, nowMs = Date.now()) {
  const { hash, ...fields } = data
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) return 'bad'
  const check = Object.entries(fields).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).sort().join('\n')
  const expected = createHmac('sha256', createHash('sha256').update(token).digest()).update(check).digest()
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return 'bad'
  return nowMs / 1000 - Number(fields.auth_date) > MAX_AGE_S ? 'expired' : 'ok'
}
