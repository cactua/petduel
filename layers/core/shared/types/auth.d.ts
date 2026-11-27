declare module '#auth-utils' {
  interface User {
    id: number
    username: string
    role: 'user' | 'admin'
    // Iscritto prima che ci fossero le regole: gliele si chiede una volta
    needsRules?: boolean
    // Versione delle sessioni dell'account (users.session_version): se nel database è più alta, questa non vale più.
    // Assente nelle sessioni aperte prima che esistesse: vale 0
    sessionVersion?: number
    // Ha confermato l'email aprendo il link ricevuto. Assente nelle sessioni aperte prima: si aggiorna alla prossima lettura
    emailVerified?: boolean
    // Ha attivato la verifica in due passaggi (obbligatoria per gli admin)
    totp?: boolean
    // Codice della sessione, per chiuderla all'uscita. Assente nelle sessioni aperte prima: valgono fino alla scadenza
    sid?: string
    // Siti con site.ratings: fin dove vuole vedere (già 'safe' senza la conferma di maggiore età)
    contentFilter?: import('#shared/models').Rating
    // Ha dichiarato di essere maggiorenne
    adult?: boolean
  }

  interface UserSession {
    // Chi vota: "u:<id>" se ha un account, altrimenti un id anonimo
    voterId?: string
    // Ultimi pet mostrati, per non riproporli subito
    recent?: number[]
  }

  // Solo sul server, mai mandato al browser: l'account esterno appena verificato, in attesa che si scelga il nome utente
  interface SecureSessionData {
    pendingSocial?: {
      provider: import('../models').SocialProvider
      subject: string
      handle: string
      suggested: string
      at: number
    }
    // Dove tornare dopo l'accesso con un account esterno
    socialRedirect?: string
    // Codice dell'accesso con Telegram in corso (contro chi prova a far collegare il proprio account a un altro)
    telegramState?: string
  }
}

export {}
