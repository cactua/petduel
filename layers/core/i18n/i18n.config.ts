import site from '#site'

// Il nome del sito è lo stesso in ogni lingua: i testi lo richiamano con "@:site.name"
const base = { site: { name: site.name } }

// Lingua principale: l'inglese. Una voce che manca in una lingua si mostra in inglese
export default defineI18nConfig(() => ({
  fallbackLocale: 'en',
  messages: { it: base, en: base, es: base, fr: base, de: base },
}))
