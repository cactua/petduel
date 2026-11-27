// Accesso con Discord (OAuth). Si chiede solo "identify": id e nome, niente email né server.
// Chiavi da .env: NUXT_OAUTH_DISCORD_CLIENT_ID e NUXT_OAUTH_DISCORD_CLIENT_SECRET; nel portale Discord
// l'indirizzo di ritorno è <sito>/auth/discord
const handler = defineOAuthDiscordEventHandler({
  config: { scope: ['identify'] },
  async onSuccess(event, { user }: { user: { id: string, username: string } }) {
    return sendRedirect(event, await finishSocialLogin(event, { provider: 'discord', subject: String(user.id), handle: user.username }))
  },
  onError: (event, error) => socialError(event, 'discord', error),
})

export default defineEventHandler(async (event) => {
  if (!socialProviders().includes('discord')) throw createError({ statusCode: 404 })
  const query = getQuery(event)
  // Ha rifiutato su Discord: si torna al login senza errori rumorosi
  if (query.error) return socialError(event, 'discord')
  if (!query.code) await rememberSocialRedirect(event)
  return handler(event)
})
