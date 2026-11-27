// Registro admin: da "POST reports" + {"action":"dismiss",...} a una frase che si legge al volo.
// Il server salva metodo, percorso e campi inviati; la frase si costruisce qui, così vale anche per le righe vecchie.
// I testi stanno nei file di lingua (admin.logText.*): t è il traduttore della pagina
import type { SiteSettings } from './models'

export type AdminLogKind = 'photos' | 'reports' | 'users' | 'challenges' | 'ads' | 'votes' | 'settings' | 'other'
// Colore dell'icona: buono, cattivo o neutro
export type AdminLogTone = 'ok' | 'bad' | 'neutral'
export type Translate = (key: string, params?: Record<string, unknown>) => string

export interface AdminLogEntry {
  kind: AdminLogKind
  tone: AdminLogTone
  icon: string
  text: string
}

/** Categorie del filtro, nell'ordine in cui compaiono (nome: admin.logKinds.<kind>) */
export const ADMIN_LOG_KINDS: AdminLogKind[] = ['photos', 'reports', 'users', 'challenges', 'ads', 'votes', 'settings', 'other']

type Body = Record<string, unknown>

function parse(detail: string): Body {
  try {
    const v = JSON.parse(detail)
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  }
  catch {
    return {}
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export function describeAdminAction(action: string, detail: string, t: Translate): AdminLogEntry {
  const [method = '', path = ''] = action.split(' ')
  const [section = '', rawId = ''] = path.split('/')
  const id = rawId ? `#${rawId}` : ''
  const b = parse(detail)
  const e = (kind: AdminLogKind, tone: AdminLogTone, icon: string, text: string): AdminLogEntry => ({ kind, tone, icon, text })
  const L = (key: string, params: Record<string, unknown> = {}) => t(`admin.logText.${key}`, { id, ...params })
  const why = () => (str(b.reason) ? ` · “${str(b.reason)}”` : '')

  switch (`${method} ${section}${rawId ? '/:id' : ''}`) {
    case 'POST photos/:id':
      if (b.action === 'approve') return e('photos', 'ok', '✓', L('photoApproved'))
      if (b.action === 'reject') return e('photos', 'bad', '✕', L('photoRejected') + why())
      if (b.action === 'remove') return e('photos', 'bad', '🗑', L('photoRemoved') + why())
      break
    case 'POST reports': {
      const target = `#${b.id}`
      if (b.action === 'dismiss') return e('reports', 'neutral', '⚑', L(b.target === 'user' ? 'reportsDismissedUser' : 'reportsDismissedPhoto', { id: target }))
      if (b.action === 'remove') return e('reports', 'bad', '🗑', L('reportedPhotoRemoved', { id: target }) + why())
      if (b.action === 'ban') return e('reports', 'bad', '⛔', L('reportedUserBanned', { id: target }))
      break
    }
    case 'POST users':
      return e('users', 'ok', '👤', L(b.role === 'admin' ? 'userCreatedAdmin' : 'userCreated', { user: str(b.username) }))
    case 'PATCH users/:id': {
      const parts: string[] = []
      if (b.role === 'admin') parts.push(L('madeAdmin'))
      if (b.role === 'user') parts.push(L('removedAdmin'))
      if (b.banned === true) parts.push(L('banned'))
      if (b.banned === false) parts.push(L('unbanned'))
      if ('password' in b) parts.push(L('passwordChanged'))
      if (!parts.length) break
      const text = parts.join(t('admin.logText.and'))
      return e('users', b.banned === true ? 'bad' : 'neutral', b.banned === true ? '⛔' : b.role ? '🛡' : '👤', text.charAt(0).toUpperCase() + text.slice(1))
    }
    case 'DELETE users/:id':
      return e('users', 'bad', '🗑', L('userDeleted'))
    case 'POST challenges':
      return e('challenges', 'ok', '🏁', L(str(b.startDate) ? 'challengeScheduledFrom' : 'challengeScheduled', { title: str(b.title), date: shortDate(str(b.startDate)) }))
    case 'PATCH challenges/:id':
      return e('challenges', 'neutral', '✎', L('challengeEdited', { title: str(b.title) ? `“${str(b.title)}”` : id }))
    case 'DELETE challenges/:id':
      return e('challenges', 'bad', '🗑', L('challengeDeleted'))
    case 'POST categories':
      return e('other', 'ok', '🏷️', L('categoryCreated', { slug: str(b.slug) }))
    case 'PATCH categories/:id':
      return e('other', 'neutral', '✎', L('categoryEdited', { id: rawId }))
    case 'DELETE categories/:id':
      return e('other', 'bad', '🗑', L('categoryDeleted', { id: rawId }))
    case 'POST categories/:id':
      if (rawId === 'order') return e('other', 'neutral', '↕', L('categoriesReordered'))
      break
    case 'POST ads':
      return e('ads', 'ok', '📣', L('adCreated'))
    case 'POST ads/:id':
      return e('ads', 'neutral', '✎', L('adEdited'))
    case 'PATCH ads/:id':
      return b.active === false
        ? e('ads', 'neutral', '⏸', L('adPaused'))
        : e('ads', 'ok', '▶', L('adResumed'))
    case 'DELETE ads/:id':
      return e('ads', 'bad', '🗑', L('adDeleted'))
    case 'PUT ad-settings':
      return e('ads', 'neutral', '⚙', L('adSettings'))
    case 'PUT settings': {
      const changes = Array.isArray(b.changes) ? (b.changes as { key: keyof SiteSettings, from: unknown, to: unknown }[]) : []
      const list = changes.map(c => `${t(`admin.settings.labels.${c.key}`)}: ${settingValue(c.from, t)} → ${settingValue(c.to, t)}`)
      return e('settings', 'neutral', '⚙', list.length ? `${L('settings')} · ${list.join(' · ')}` : L('settings'))
    }
    case 'POST vote-alerts/:id':
      return e('votes', 'neutral', '👁', L('voteAlertSeen'))
  }
  return e('other', 'neutral', '•', action)
}

// Valore di un'impostazione in parole: null = nessun limite, sì/no per gli interruttori
function settingValue(v: unknown, t: Translate) {
  if (v === null || v === undefined) return t('admin.logText.noLimit')
  if (typeof v === 'boolean') return v ? t('admin.logText.yes') : t('admin.logText.no')
  return String(v)
}

// "2026-12-07" → "7/12/2026"
function shortDate(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return y && m && d ? `${d}/${m}/${y}` : day
}
