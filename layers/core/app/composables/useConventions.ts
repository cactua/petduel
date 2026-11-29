import { HAS_CONVENTIONS, type Convention } from '#shared/models'

// Giorni prima dell'inizio in cui la convention compare sopra il duello
export const CONVENTION_SOON_DAYS = 30
const DISMISSED_KEY = 'furduel:convention-dismissed'

/** Giorni da oggi (giorno locale) all'inizio: 0 se è oggi o è già cominciata */
export function daysUntil(startsOn: string) {
  const now = new Date()
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(0, Math.round((Date.parse(`${startsOn}T00:00:00Z`) - today) / 86_400_000))
}

/**
 * Le prossime convention (siti con site.conventions), condivise tra home e Sfide, con "ci sarò" da toccare
 * dove compaiono. Senza account il pulsante porta all'accesso e poi torna qui
 */
export function useConventions() {
  const { data, refresh } = useLazyFetch<Convention[]>('/api/conventions', {
    key: 'conventions',
    server: false,
    default: () => [],
    immediate: HAS_CONVENTIONS,
  })
  // Prima la più vicina (il server le ordina per data d'inizio)
  const next = computed(() => data.value[0] ?? null)

  // Avviso sopra il duello chiuso con ✕: per quella convention non torna più su questo dispositivo
  const dismissed = useState<string[]>('convention-dismissed', () => [])
  onMounted(() => {
    try {
      dismissed.value = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]')
    }
    catch { /* senza storage vale solo per questa visita */ }
  })
  function dismiss(slug: string) {
    dismissed.value = [...dismissed.value, slug]
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed.value.slice(-20)))
    }
    catch { /* senza storage vale solo per questa visita */ }
  }
  const soon = computed(() => {
    const c = next.value
    return c && daysUntil(c.startsOn) <= CONVENTION_SOON_DAYS && !dismissed.value.includes(c.slug) ? c : null
  })

  const busy = ref<number | null>(null)
  const error = ref('')
  async function toggle(c: Convention) {
    error.value = ''
    busy.value = c.id
    try {
      await $fetch(`/api/conventions/${c.id}/going`, { method: 'PUT', body: { going: !c.going } })
      await refresh()
    }
    catch (e) {
      error.value = errorMessage(e)
    }
    finally {
      busy.value = null
    }
  }

  return { list: data, next, soon, dismiss, toggle, busy, error, refresh }
}
