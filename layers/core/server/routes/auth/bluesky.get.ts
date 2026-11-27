// Accesso con Bluesky (OAuth di atproto): si scrive il proprio handle (es. nome.bsky.social), si conferma su Bluesky.
// Si chiede solo "atproto": l'identità (DID), nessun permesso di scrivere. L'handle da mostrare si legge dal profilo pubblico.
// Attivo con NUXT_BLUESKY_LOGIN=1. In sviluppo Bluesky torna su 127.0.0.1: va aperto il sito da lì, non da localhost
const handler = defineOAuthBlueskyEventHandler({
  async onSuccess(event, { user }) {
    let handle = 'handle' in user && typeof user.handle === 'string' ? user.handle : ''
    if (!handle) {
      handle = await $fetch<{ handle?: string }>('https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile', { query: { actor: user.did }, timeout: 5000 })
        .then(p => p.handle ?? '').catch(() => '')
    }
    return sendRedirect(event, await finishSocialLogin(event, { provider: 'bluesky', subject: user.did, handle }))
  },
  onError: (event, error) => socialError(event, 'bluesky', error),
})

export default defineEventHandler(async (event) => {
  if (!useRuntimeConfig(event).blueskyLogin) throw createError({ statusCode: 404 })
  if (!getQuery(event).code) await rememberSocialRedirect(event)
  return handler(event)
})
