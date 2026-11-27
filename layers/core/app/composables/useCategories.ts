import { rankingPath, type Category, type CategoryForm, type Species } from '#shared/models'
import { speciesName } from '#shared/speciesNames'

/**
 * Categorie del sito (specie, tipi...) come le ha impostate l'admin.
 * list: quelle che si possono scegliere; all: anche le nascoste, per i nomi dei contenuti che le hanno ancora
 */
export function useCategories() {
  const all = useState<Category[]>('categories', () => [])
  const list = computed(() => all.value.filter(c => !c.hidden))
  const ids = computed(() => list.value.map(c => c.id))
  const find = (id: Species | null | undefined) => (id ? all.value.find(c => c.id === id) : undefined)

  async function refresh() {
    all.value = await $fetch<Category[]>('/api/categories')
    setKnownCategories(all.value)
  }

  return {
    all,
    list,
    ids,
    emoji: (id: Species | null | undefined) => find(id)?.emoji ?? '',
    fromSlug: (slug: unknown) => all.value.find(c => c.slug === slug)?.id,
    rankingPath: (id: Species | null | undefined) => rankingPath(id, all.value),
    /** Nome in italiano, per il pannello admin */
    italian: (id: Species, form: CategoryForm) => speciesName(id, form, all.value),
    refresh,
  }
}
