import { HAS_CONVENTIONS, type Convention } from '#shared/models'

// Le prossime convention (siti con site.conventions), con il "ci sarò" di chi guarda
export default defineEventHandler(async (event): Promise<Convention[]> => {
  if (!HAS_CONVENTIONS) throw createError({ statusCode: 404 })
  const user = await optionalUser(event)
  return upcomingConventions(user?.id ?? null)
})
