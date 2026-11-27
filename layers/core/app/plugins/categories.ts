import type { Category } from '#shared/models'

// Categorie del sito (gestite dall'admin): lette dal server una volta per pagina e passate al browser con il resto.
// Servono quasi ovunque (filtri, nomi nelle card, classifiche), quindi non si aspettano pagina per pagina
export default defineNuxtPlugin(async () => {
  const state = useState<Category[] | null>('categories', () => null)
  if (state.value === null) state.value = await $fetch<Category[]>('/api/categories').catch(() => [])
  setKnownCategories(state.value)
})
