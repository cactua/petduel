import type { PendingSocial } from '#shared/models'

// L'account esterno in attesa di iscrizione: il servizio, il nome e il nome utente proposto
export default defineEventHandler(async (event): Promise<PendingSocial | null> => {
  const p = await pendingSocial(event)
  return p && { provider: p.provider, handle: p.handle, suggested: p.suggested }
})
