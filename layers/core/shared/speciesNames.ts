import it from '#site-it'
import type { Category, CategoryForm } from './models'

// Nomi italiani delle categorie per i testi che restano in italiano (pannello admin, card da condividere).
// Prima quelli scritti dall'admin, poi i file di lingua del sito (species.<id>.one|many|among) per le categorie di partenza
const names = (it.species ?? {}) as Record<string, Record<CategoryForm, string> | string>

export function speciesName(id: string, form: CategoryForm, categories: readonly Category[] = []) {
  const saved = categories.find(c => c.id === id)?.names.it?.[form]
  if (saved) return saved
  const n = names[id]
  return typeof n === 'object' ? n[form] : id
}
