import { z } from 'zod'

// Tutti i campi firmati da Telegram contano per la firma, anche quelli che qui non servono (passthrough)
const bodySchema = z.object({
  state: z.string().min(10).max(100),
  data: z.object({
    id: z.union([z.number().int().positive(), z.string().regex(/^\d{1,20}$/)]),
    first_name: z.string().max(200).optional(),
    username: z.string().max(64).optional(),
    auth_date: z.union([z.number().int().positive(), z.string().regex(/^\d{1,12}$/)]),
    hash: z.string().regex(/^[0-9a-f]{64}$/),
  }).catchall(z.union([z.string().max(500), z.number(), z.boolean()])),
})

// Ritorno dall'accesso con Telegram: controlla il codice della richiesta (iniziata in questo browser) e la firma
export default defineEventHandler(async (event) => {
  const token = useRuntimeConfig(event).telegramBotToken
  if (!token) throw createError({ statusCode: 404 })
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'errors.socialFailed' })
  const { state, data } = parsed.data

  const session = await getUserSession(event)
  if (!session.secure?.telegramState || session.secure.telegramState !== state) throw createError({ statusCode: 400, statusMessage: 'errors.socialFailed' })
  await setUserSession(event, { secure: { telegramState: undefined } })

  const result = checkTelegramLogin(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'boolean' ? String(v) : v])), token)
  if (result !== 'ok') throw createError({ statusCode: 400, statusMessage: result === 'expired' ? 'errors.socialExpired' : 'errors.socialFailed' })

  const to = await finishSocialLogin(event, { provider: 'telegram', subject: String(data.id), handle: data.username ?? data.first_name ?? '' })
  return { to }
})
