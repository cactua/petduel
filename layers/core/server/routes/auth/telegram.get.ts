import { randomBytes } from 'node:crypto'

// Accesso con Telegram: si va alla pagina di conferma di Telegram, che torna su /social/telegram con i dati firmati
// nell'ancora dell'indirizzo (#tgAuthResult=...). La pagina li manda a /api/auth/telegram, che controlla la firma.
// Token del bot da .env (NUXT_TELEGRAM_BOT_TOKEN); con BotFather /setdomain il dominio del sito va collegato al bot
export default defineEventHandler(async (event) => {
  const token = useRuntimeConfig(event).telegramBotToken
  if (!token) throw createError({ statusCode: 404 })
  await rememberSocialRedirect(event)
  // Codice di questa richiesta: chi torna con dati di Telegram deve aver cominciato da qui, in questo browser
  const state = randomBytes(16).toString('base64url')
  await setUserSession(event, { secure: { telegramState: state } })
  const origin = getRequestURL(event).origin
  const url = new URL('https://oauth.telegram.org/auth')
  url.searchParams.set('bot_id', token.split(':')[0]!)
  url.searchParams.set('origin', origin)
  url.searchParams.set('request_access', 'read')
  url.searchParams.set('return_to', `${origin}/social/telegram?state=${state}`)
  return sendRedirect(event, url.toString())
})
