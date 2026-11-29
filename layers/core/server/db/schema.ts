import { boolean, date, integer, jsonb, pgTable, primaryKey, real, serial, text, timestamp, unique, type AnyPgColumn } from 'drizzle-orm/pg-core'
import type { Crop } from '#shared/images'
import type { AdoptionStatus, Rating, ChallengeTranslations, CommissionStatus, ComplimentKind, PetSize, PhotoStatus, ReportReason, ReportStatus, RequestStatus, ShelterAccent, ShelterSocials, ShelterStatus, SonaSheet, Species, CategoryNames, SocialProvider } from '#shared/models'

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  // Vuota per chi si è iscritto con Discord, Bluesky o Telegram senza aggiungerla
  email: text('email').unique(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<'user' | 'admin'>().notNull().default('user'),
  // Account sospeso da un admin: non può accedere né usare la sessione
  bannedAt: timestamp('banned_at', { withTimezone: true }),
  // Siti con askCredit: chi si segna come artista si può indicare come autore dei disegni caricati da altri
  isArtist: boolean('is_artist').notNull().default(false),
  // Pagine social dell'artista (http/https), mostrate sul profilo
  artistLinks: jsonb('artist_links').$type<string[]>().notNull().default([]),
  // Quando ha accettato le regole della community (/rules) iscrivendosi; vuoto per chi si è iscritto prima
  rulesAcceptedAt: timestamp('rules_accepted_at', { withTimezone: true }),
  // Solo artisti: commissioni aperte o chiuse (vuoto = non lo dice) e dove chiederle
  commissions: text('commissions').$type<CommissionStatus>().notNull().default(''),
  commissionsUrl: text('commissions_url').notNull().default(''),
  // Cresce quando si esce da tutti i dispositivi o si cambia password: le sessioni con un numero vecchio non valgono più
  sessionVersion: integer('session_version').notNull().default(0),
  // Quando ha confermato l'email aprendo il link ricevuto; vuoto = non ancora confermata
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  // Verifica in due passaggi (app di autenticazione): segreto cifrato, quello in attesa di conferma durante
  // l'attivazione, ultimo passo usato (un codice vale una volta) e impronte dei codici di emergenza rimasti
  totpSecret: text('totp_secret'),
  totpPendingSecret: text('totp_pending_secret'),
  totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
  totpLastStep: integer('totp_last_step'),
  totpRecovery: jsonb('totp_recovery').$type<string[]>().notNull().default([]),
  // Due righe su di sé e pronomi, mostrati sul profilo (facoltativi)
  bio: text('bio').notNull().default(''),
  pronouns: text('pronouns').notNull().default(''),
  // Avatar e banner ritagliati da una propria immagine (photo_id): si vedono finché quella è approvata,
  // se viene eliminata si torna alla lettera. *_image è l'id dei file generati, *_crop il ritaglio scelto
  avatarPhotoId: integer('avatar_photo_id').references((): AnyPgColumn => photos.id, { onDelete: 'set null' }),
  avatarImage: text('avatar_image'),
  avatarCrop: jsonb('avatar_crop').$type<Crop>(),
  bannerPhotoId: integer('banner_photo_id').references((): AnyPgColumn => photos.id, { onDelete: 'set null' }),
  bannerImage: text('banner_image'),
  bannerCrop: jsonb('banner_crop').$type<Crop>(),
  // Siti con site.ratings: fin dove vuole vedere (mai oltre il massimo del sito), e quando ha confermato
  // di essere maggiorenne. Senza conferma vale 'safe'
  contentFilter: text('content_filter').$type<Rating>().notNull().default('safe'),
  adultConfirmedAt: timestamp('adult_confirmed_at', { withTimezone: true }),
  // Riepilogo del lunedì (idea 9): spento finché non lo si accende, come avviso e/o come email.
  // recap_locale: la lingua del sito quando lo si è acceso, per scrivere l'email senza che si apra il sito
  recapNotify: boolean('recap_notify').notNull().default(false),
  recapEmail: boolean('recap_email').notNull().default(false),
  recapLocale: text('recap_locale').notNull().default('en'),
  // Lunedì ("AAAA-MM-GG") della settimana dell'ultimo riepilogo: parte una volta sola a settimana
  recapSentWeek: text('recap_sent_week'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const pets = pgTable('pets', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  species: text('species').$type<Species>().notNull(),
  breed: text('breed').notNull().default(''),
  city: text('city').notNull().default(''),
  elo: real('elo').notNull().default(1500),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  // Scheda di adozione: solo per i pet di un rifugio verificato
  adoption: text('adoption').$type<AdoptionStatus>(),
  sex: text('sex').$type<'m' | 'f'>(),
  age: text('age').notNull().default(''),
  size: text('size').$type<PetSize>(),
  neutered: boolean('neutered'),
  about: text('about').notNull().default(''),
  // Il rifugio può tenerlo fuori da classifiche e sfide (resta nei duelli e in "Cerca casa")
  hideFromRankings: boolean('hide_from_rankings').notNull().default(false),
  // Siti con site.sona: scheda del personaggio (specie, pronomi, colori, regole per chi lo disegna, reference)
  sona: jsonb('sona').$type<SonaSheet>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Rifugio, canile o associazione: un account ne gestisce uno, visibile solo dopo la verifica di un moderatore
export const shelters = pgTable('shelters', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().unique().references(() => users.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  city: text('city').notNull(),
  description: text('description').notNull(),
  website: text('website').notNull().default(''),
  // Privati: servono solo ai moderatori e al rifugio stesso
  taxCode: text('tax_code').notNull(),
  contactEmail: text('contact_email').notNull(),
  phone: text('phone').notNull().default(''),
  status: text('status').$type<ShelterStatus>().notNull().default('pending'),
  // Pagina pubblica personalizzata dal rifugio
  tagline: text('tagline').notNull().default(''),
  help: text('help').notNull().default(''),
  needs: jsonb('needs').$type<string[]>().notNull().default([]),
  accent: text('accent').$type<ShelterAccent>().notNull().default('coral'),
  logo: text('logo'),
  banner: text('banner'),
  address: text('address').notNull().default(''),
  lat: real('lat'),
  lng: real('lng'),
  hours: text('hours').notNull().default(''),
  publicEmail: text('public_email').notNull().default(''),
  publicPhone: text('public_phone').notNull().default(''),
  socials: jsonb('socials').$type<ShelterSocials>().notNull().default({}),
  donateUrl: text('donate_url').notNull().default(''),
  iban: text('iban').notNull().default(''),
  // Link per le donazioni e IBAN nuovi, in attesa che un moderatore li controlli: fino ad allora
  // la pagina pubblica mostra quelli di prima. null = nessuna modifica in attesa
  pendingDonateUrl: text('pending_donate_url'),
  pendingIban: text('pending_iban'),
  rejectReason: text('reject_reason'),
  reviewedBy: integer('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Richiesta di adozione: arriva solo al rifugio, una per persona e per pet
export const adoptionRequests = pgTable('adoption_requests', {
  id: serial('id').primaryKey(),
  petId: integer('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
  shelterId: integer('shelter_id').notNull().references(() => shelters.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  message: text('message').notNull(),
  phone: text('phone').notNull().default(''),
  status: text('status').$type<RequestStatus>().notNull().default('new'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.petId, t.userId)])

// Ogni foto passa dalla coda di approvazione prima di diventare pubblica
export const photos = pgTable('photos', {
  id: serial('id').primaryKey(),
  petId: integer('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
  image: text('image').notNull().unique(),
  status: text('status').$type<PhotoStatus>().notNull().default('pending'),
  rejectReason: text('reject_reason'),
  reviewedBy: integer('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  // Autore e licenza da citare: foto di esempio (Wikimedia Commons) o artista indicato da chi carica (askCredit)
  credit: text('credit'),
  creditUrl: text('credit_url'),
  // Artista registrato scelto da chi carica: credit è il suo username e credit_url il suo profilo ("/u/…")
  artistId: integer('artist_id').references(() => users.id, { onDelete: 'set null' }),
  // Il proprietario sceglie quali immagini usare nei duelli; le altre restano nel profilo
  inDuels: boolean('in_duels').notNull().default(true),
  // Livello di maturità scelto da chi carica (un moderatore lo può correggere); 'safe' sui siti senza site.ratings
  rating: text('rating').$type<Rating>().notNull().default('safe'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const votes = pgTable('votes', {
  id: serial('id').primaryKey(),
  voterId: text('voter_id').notNull(),
  pairKey: text('pair_key').notNull(),
  winnerId: integer('winner_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
  loserId: integer('loser_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
  // Punti Elo passati dal perdente al vincitore con questo voto
  delta: real('delta').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.voterId, t.pairKey)])

// Sfida settimanale a tema: ha partecipanti, duelli e classifica propri
export const challenges = pgTable('challenges', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  emoji: text('emoji').notNull(),
  species: text('species').$type<Species>(),
  adoptionOnly: boolean('adoption_only').notNull().default(false),
  // Titolo e descrizione nelle altre lingue: { en: { title, description }, ... }
  translations: jsonb('translations').$type<ChallengeTranslations>().notNull().default({}),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Un pet partecipa una volta per sfida, con una foto; l'Elo della sfida parte da zero
export const challengeEntries = pgTable('challenge_entries', {
  id: serial('id').primaryKey(),
  challengeId: integer('challenge_id').notNull().references(() => challenges.id, { onDelete: 'cascade' }),
  petId: integer('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
  photoId: integer('photo_id').notNull().references(() => photos.id, { onDelete: 'cascade' }),
  elo: real('elo').notNull().default(1500),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.challengeId, t.petId)])

export const challengeVotes = pgTable('challenge_votes', {
  id: serial('id').primaryKey(),
  challengeId: integer('challenge_id').notNull().references(() => challenges.id, { onDelete: 'cascade' }),
  voterId: text('voter_id').notNull(),
  pairKey: text('pair_key').notNull(),
  winnerId: integer('winner_id').notNull().references(() => challengeEntries.id, { onDelete: 'cascade' }),
  loserId: integer('loser_id').notNull().references(() => challengeEntries.id, { onDelete: 'cascade' }),
  delta: real('delta').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.challengeId, t.voterId, t.pairKey)])

// Avvisi per il proprietario (foto moderate, risultati delle sfide, posizioni in classifica).
// "key" identifica l'evento: lo stesso avviso non si crea due volte
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  emoji: text('emoji').notNull(),
  // Con params, text è una chiave di traduzione (notif.*): il sito la traduce nella lingua di chi legge
  text: text('text').notNull(),
  params: text('params'),
  link: text('link'),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.userId, t.key)])

// Segnalazioni degli utenti su un'immagine pubblicata o su un profilo, per i moderatori.
// Una persona segnala la stessa cosa una volta sola; chiusa da un admin (resolved: si è intervenuti, dismissed: niente da fare)
export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  // Vuoto per chi segnala senza account: in quel caso ci sono la sua email e la lingua per la risposta
  reporterId: integer('reporter_id').references(() => users.id, { onDelete: 'cascade' }),
  reporterEmail: text('reporter_email'),
  reporterLocale: text('reporter_locale'),
  photoId: integer('photo_id').references(() => photos.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  reason: text('reason').$type<ReportReason>().notNull(),
  note: text('note').notNull().default(''),
  status: text('status').$type<ReportStatus>().notNull().default('open'),
  resolvedBy: integer('resolved_by').references(() => users.id, { onDelete: 'set null' }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.reporterId, t.photoId), unique().on(t.reporterId, t.userId)])

// Chi blocca un utente non vede più i suoi partecipanti nei duelli, e lui non può indicarlo come artista né fargli complimenti
export const blocks = pgTable('blocks', {
  blockerId: integer('blocker_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  blockedId: integer('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.blockerId, t.blockedId)])

// Chi segue un utente vede i nuovi lavori caricati da lui o che lo indicano come artista (/following)
export const follows = pgTable('follows', {
  followerId: integer('follower_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  followedId: integer('followed_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.followerId, t.followedId)])

// Partecipanti salvati tra i preferiti: li vede solo chi li ha salvati (/favorites)
export const favorites = pgTable('favorites', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  petId: integer('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.userId, t.petId)])

// Contatori dei limiti anti-spam (tentativi di accesso, voti per IP, raffiche): nel database così valgono
// anche dopo un riavvio e con più server. Una riga per chiave, che riparte da zero quando scade
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
})

// Complimenti già pronti a un partecipante: li vedono solo il proprietario e l'artista indicato
export const compliments = pgTable('compliments', {
  id: serial('id').primaryKey(),
  petId: integer('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<ComplimentKind>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.petId, t.userId, t.kind)])

// Raffiche di voti per lo stesso partecipante dalla stessa rete (server/utils/voter.ts), una riga per rete e giorno.
// network è un'impronta cifrata dell'IP, mai l'IP. Gli admin le vedono tra le segnalazioni
export const voteAlerts = pgTable('vote_alerts', {
  id: serial('id').primaryKey(),
  petId: integer('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
  // "main" o "c:<id sfida>"
  scope: text('scope').notNull(),
  network: text('network').notNull(),
  day: text('day').notNull(),
  hits: integer('hits').notNull(),
  seenAt: timestamp('seen_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.petId, t.network, t.day)])

// Pubblicità custom: card mostrata tra un duello e l'altro, ogni N voti
export const ads = pgTable('ads', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  advertiser: text('advertiser').notNull().default(''),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  cta: text('cta').notNull(),
  url: text('url').notNull(),
  // Immagine mostrata (già ritagliata) e originale caricato, per poterla ritagliare di nuovo
  image: text('image'),
  imageSource: text('image_source'),
  imageCrop: text('image_crop'),
  // Più alto = esce più spesso rispetto agli altri annunci attivi
  weight: integer('weight').notNull().default(1),
  active: boolean('active').notNull().default(true),
  startsAt: timestamp('starts_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  // Lingua di titolo, descrizione, pulsante e link; le altre lingue in translations (JSON, AdTranslations)
  defaultLang: text('default_lang').notNull().default('it'),
  translations: text('translations'),
  // JSON: pubblico (AdTargeting) e accordo con l'inserzionista (AdDeal)
  targeting: text('targeting'),
  deal: text('deal'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Visualizzazioni e clic, per CTR e utenti unici, con paese, città e lingua di chi li fa
export const adEvents = pgTable('ad_events', {
  id: serial('id').primaryKey(),
  adId: integer('ad_id').notNull().references(() => ads.id, { onDelete: 'cascade' }),
  type: text('type').$type<'view' | 'click'>().notNull(),
  voterId: text('voter_id').notNull(),
  country: text('country'),
  city: text('city'),
  lang: text('lang'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Riquadri del circuito esterno (Google) davvero mostrati: i clic restano dentro il riquadro di Google
export const adNetworkViews = pgTable('ad_network_views', {
  id: serial('id').primaryKey(),
  voterId: text('voter_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Account esterni collegati (Discord, Bluesky, Telegram) con cui si può entrare.
// subject è l'id che non cambia per quel servizio (id Discord, DID di Bluesky, id Telegram); handle il nome mostrato
export const userIdentities = pgTable('user_identities', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  provider: text('provider').$type<SocialProvider>().notNull(),
  subject: text('subject').notNull(),
  handle: text('handle').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique().on(t.provider, t.subject), unique().on(t.userId, t.provider)])

// Categorie del sito (specie per PetDuel, tipi per BikeDuel...), gestite dall'admin.
// id è il valore salvato nei pet e non cambia mai; slug è la parte dell'indirizzo della classifica.
// names: i nomi per lingua scritti dall'admin; per le categorie di partenza restano vuoti e valgono i file di lingua
export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  emoji: text('emoji').notNull().default(''),
  position: integer('position').notNull().default(0),
  hidden: boolean('hidden').notNull().default(false),
  names: jsonb('names').$type<CategoryNames>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Impostazioni modificabili dall'admin (valore JSON)
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

// Dispositivi su cui mandare le notifiche push (uno per browser o app installata).
// locale: la lingua scelta quando si sono attivate, per scrivere la notifica senza aprire il sito
export const pushSubscriptions = pgTable('push_subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  locale: text('locale').notNull().default('it'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Convention (idea 10, siti con site.conventions): le inserisce l'admin, con date, città e una sfida a tema facoltativa
export const conventions = pgTable('conventions', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  city: text('city').notNull().default(''),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on').notNull(),
  url: text('url').notNull().default(''),
  challengeId: integer('challenge_id').references(() => challenges.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Chi ha detto "ci sarò": il badge sul profilo finché la convention non è finita
export const conventionAttendees = pgTable('convention_attendees', {
  conventionId: integer('convention_id').notNull().references(() => conventions.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.conventionId, t.userId] })])

export type Pet = typeof pets.$inferSelect
export type Challenge = typeof challenges.$inferSelect
export type User = typeof users.$inferSelect
export type Shelter = typeof shelters.$inferSelect
export type Ad = typeof ads.$inferSelect
export type Report = typeof reports.$inferSelect

// Tenuto allineato a mano con le tabelle sopra finché non introduciamo drizzle-kit
// Link mandati per email: conferma dell'indirizzo e nuova password. Si salva solo l'impronta (sha256)
// del codice, che vale una volta sola e per poco tempo
export const emailTokens = pgTable('email_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'verify' | 'reset'>().notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
export type EmailTokenKind = 'verify' | 'reset'

// Nomi che un partecipante aveva prima di essere rinominato, come compaiono nell'indirizzo (entrySlug):
// /u/<proprietario>/<vecchio-nome> continua a portare alla sua pagina. Un nome in uso ha sempre la precedenza
export const petOldSlugs = pgTable('pet_old_slugs', {
  ownerId: integer('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull(),
  petId: integer('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
}, t => [unique().on(t.ownerId, t.slug)])

// Sessioni chiuse con "Esci", fino alla scadenza naturale del cookie (poi si tolgono)
export const revokedSessions = pgTable('revoked_sessions', {
  sid: text('sid').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
})

// Registro delle azioni degli admin: chi ha fatto cosa e quando (non si modifica dal sito)
export const adminLog = pgTable('admin_log', {
  id: serial('id').primaryKey(),
  adminId: integer('admin_id').references(() => users.id, { onDelete: 'set null' }),
  adminName: text('admin_name').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull().default(''),
  detail: text('detail').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const CREATE_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pets (
  id serial PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name text NOT NULL,
  species text NOT NULL,
  breed text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  elo real NOT NULL DEFAULT 1500,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pets_species_elo ON pets (species, elo);
CREATE INDEX IF NOT EXISTS pets_owner ON pets (owner_id);
ALTER TABLE pets ADD COLUMN IF NOT EXISTS adoption text;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS sex text;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS age text NOT NULL DEFAULT '';
ALTER TABLE pets ADD COLUMN IF NOT EXISTS size text;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS neutered boolean;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS about text NOT NULL DEFAULT '';
ALTER TABLE pets ADD COLUMN IF NOT EXISTS hide_from_rankings boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS pets_adoption ON pets (adoption) WHERE adoption IS NOT NULL;
CREATE TABLE IF NOT EXISTS shelters (
  id serial PRIMARY KEY,
  user_id integer NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  city text NOT NULL,
  description text NOT NULL,
  website text NOT NULL DEFAULT '',
  tax_code text NOT NULL,
  contact_email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  reject_reason text,
  reviewed_by integer REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS shelters_status ON shelters (status, created_at);
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS tagline text NOT NULL DEFAULT '';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS help text NOT NULL DEFAULT '';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS needs jsonb NOT NULL DEFAULT '[]';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS accent text NOT NULL DEFAULT 'coral';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS logo text;
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS banner text;
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS lat real;
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS lng real;
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS hours text NOT NULL DEFAULT '';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS public_email text NOT NULL DEFAULT '';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS public_phone text NOT NULL DEFAULT '';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS socials jsonb NOT NULL DEFAULT '{}';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS donate_url text NOT NULL DEFAULT '';
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS iban text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS adoption_requests (
  id serial PRIMARY KEY,
  pet_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  shelter_id integer NOT NULL REFERENCES shelters (id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  message text NOT NULL,
  phone text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pet_id, user_id)
);
CREATE INDEX IF NOT EXISTS adoption_requests_shelter ON adoption_requests (shelter_id, created_at);
CREATE INDEX IF NOT EXISTS adoption_requests_user ON adoption_requests (user_id, created_at);
CREATE TABLE IF NOT EXISTS photos (
  id serial PRIMARY KEY,
  pet_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  image text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending',
  reject_reason text,
  reviewed_by integer REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE photos ADD COLUMN IF NOT EXISTS credit text;
ALTER TABLE photos ADD COLUMN IF NOT EXISTS credit_url text;
ALTER TABLE photos ADD COLUMN IF NOT EXISTS artist_id integer REFERENCES users (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS photos_artist ON photos (artist_id) WHERE artist_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS photos_pet_status ON photos (pet_id, status);
CREATE INDEX IF NOT EXISTS photos_status_created ON photos (status, created_at);
ALTER TABLE photos ADD COLUMN IF NOT EXISTS rating text NOT NULL DEFAULT 'safe';
ALTER TABLE users ADD COLUMN IF NOT EXISTS content_filter text NOT NULL DEFAULT 'safe';
ALTER TABLE users ADD COLUMN IF NOT EXISTS adult_confirmed_at timestamptz;
CREATE TABLE IF NOT EXISTS votes (
  id serial PRIMARY KEY,
  voter_id text NOT NULL,
  pair_key text NOT NULL,
  winner_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  loser_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  delta real NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (voter_id, pair_key)
);
ALTER TABLE votes ADD COLUMN IF NOT EXISTS delta real NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS votes_created ON votes (created_at);
-- Cuori di un pet nel periodo (classifiche di settimana e mese)
CREATE INDEX IF NOT EXISTS votes_winner_created ON votes (winner_id, created_at);
CREATE TABLE IF NOT EXISTS challenges (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  emoji text NOT NULL,
  species text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_by integer REFERENCES users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS adoption_only boolean NOT NULL DEFAULT false;
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS translations jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS challenges_dates ON challenges (starts_at, ends_at);
CREATE TABLE IF NOT EXISTS challenge_entries (
  id serial PRIMARY KEY,
  challenge_id integer NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
  pet_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  photo_id integer NOT NULL REFERENCES photos (id) ON DELETE CASCADE,
  elo real NOT NULL DEFAULT 1500,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (challenge_id, pet_id)
);
CREATE INDEX IF NOT EXISTS challenge_entries_photo ON challenge_entries (photo_id);
CREATE TABLE IF NOT EXISTS challenge_votes (
  id serial PRIMARY KEY,
  challenge_id integer NOT NULL REFERENCES challenges (id) ON DELETE CASCADE,
  voter_id text NOT NULL,
  pair_key text NOT NULL,
  winner_id integer NOT NULL REFERENCES challenge_entries (id) ON DELETE CASCADE,
  loser_id integer NOT NULL REFERENCES challenge_entries (id) ON DELETE CASCADE,
  delta real NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (challenge_id, voter_id, pair_key)
);
CREATE TABLE IF NOT EXISTS reports (
  id serial PRIMARY KEY,
  reporter_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  photo_id integer REFERENCES photos (id) ON DELETE CASCADE,
  user_id integer REFERENCES users (id) ON DELETE CASCADE,
  reason text NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open',
  resolved_by integer REFERENCES users (id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, photo_id),
  UNIQUE (reporter_id, user_id),
  CHECK ((photo_id IS NULL) <> (user_id IS NULL))
);
CREATE INDEX IF NOT EXISTS reports_open ON reports (created_at) WHERE status = 'open';
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  blocked_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id)
);
CREATE INDEX IF NOT EXISTS blocks_blocked ON blocks (blocked_id);
CREATE TABLE IF NOT EXISTS follows (
  follower_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  followed_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (follower_id, followed_id)
);
CREATE INDEX IF NOT EXISTS follows_followed ON follows (followed_id);
CREATE TABLE IF NOT EXISTS favorites (
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  pet_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, pet_id)
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS commissions text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS commissions_url text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limits_expires ON rate_limits (expires_at);
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS compliments (
  id serial PRIMARY KEY,
  pet_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pet_id, user_id, kind)
);
CREATE TABLE IF NOT EXISTS vote_alerts (
  id serial PRIMARY KEY,
  pet_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  scope text NOT NULL,
  network text NOT NULL,
  day text NOT NULL,
  hits integer NOT NULL,
  seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pet_id, network, day)
);
CREATE TABLE IF NOT EXISTS notifications (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  key text NOT NULL,
  emoji text NOT NULL,
  text text NOT NULL,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, key)
);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS params TEXT;
CREATE INDEX IF NOT EXISTS notifications_user_created ON notifications (user_id, created_at);
ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_artist boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS artist_links jsonb NOT NULL DEFAULT '[]';
ALTER TABLE users ADD COLUMN IF NOT EXISTS rules_accepted_at timestamptz;
CREATE INDEX IF NOT EXISTS users_artists ON users (username) WHERE is_artist;
CREATE INDEX IF NOT EXISTS users_created ON users (created_at);
CREATE INDEX IF NOT EXISTS challenge_votes_created ON challenge_votes (created_at);
CREATE TABLE IF NOT EXISTS ads (
  id serial PRIMARY KEY,
  name text NOT NULL,
  advertiser text NOT NULL DEFAULT '',
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  cta text NOT NULL,
  url text NOT NULL,
  image text,
  weight integer NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ad_events (
  id serial PRIMARY KEY,
  ad_id integer NOT NULL REFERENCES ads (id) ON DELETE CASCADE,
  type text NOT NULL,
  voter_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ads ADD COLUMN IF NOT EXISTS image_source text;
ALTER TABLE ads ADD COLUMN IF NOT EXISTS image_crop text;
CREATE INDEX IF NOT EXISTS ad_events_ad_created ON ad_events (ad_id, created_at);
ALTER TABLE ads ADD COLUMN IF NOT EXISTS targeting text;
ALTER TABLE ads ADD COLUMN IF NOT EXISTS deal text;
ALTER TABLE ads ADD COLUMN IF NOT EXISTS default_lang text NOT NULL DEFAULT 'it';
ALTER TABLE ads ADD COLUMN IF NOT EXISTS translations text;
ALTER TABLE ad_events ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE ad_events ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE ad_events ADD COLUMN IF NOT EXISTS lang text;
CREATE TABLE IF NOT EXISTS ad_network_views (
  id serial PRIMARY KEY,
  voter_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ad_network_views_created ON ad_network_views (created_at);
CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value text NOT NULL
);
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
CREATE TABLE IF NOT EXISTS user_identities (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  subject text NOT NULL,
  handle text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, subject),
  UNIQUE (user_id, provider)
);
CREATE TABLE IF NOT EXISTS categories (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  emoji text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0,
  hidden boolean NOT NULL DEFAULT false,
  names jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS pronouns text NOT NULL DEFAULT '';
ALTER TABLE pets ADD COLUMN IF NOT EXISTS sona jsonb;
ALTER TABLE photos ADD COLUMN IF NOT EXISTS in_duels boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_photo_id integer REFERENCES photos(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS banner_photo_id integer REFERENCES photos(id) ON DELETE SET NULL;
ALTER TABLE users DROP COLUMN IF EXISTS banner_y;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_image text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_crop jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS banner_image text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS banner_crop jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS recap_notify boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS recap_email boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS recap_locale text NOT NULL DEFAULT 'en';
ALTER TABLE users ADD COLUMN IF NOT EXISTS recap_sent_week text;
CREATE TABLE IF NOT EXISTS conventions (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  city text NOT NULL DEFAULT '',
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  url text NOT NULL DEFAULT '',
  challenge_id integer REFERENCES challenges(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS convention_attendees (
  convention_id integer NOT NULL REFERENCES conventions(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (convention_id, user_id)
);
CREATE INDEX IF NOT EXISTS convention_attendees_user ON convention_attendees (user_id);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  locale text NOT NULL DEFAULT 'it',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions (user_id);
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS pending_donate_url text;
ALTER TABLE shelters ADD COLUMN IF NOT EXISTS pending_iban text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
CREATE TABLE IF NOT EXISTS email_tokens (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_tokens_user ON email_tokens (user_id, kind);
CREATE TABLE IF NOT EXISTS revoked_sessions (
  sid text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS pet_old_slugs (
  owner_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  slug text NOT NULL,
  pet_id integer NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  UNIQUE (owner_id, slug)
);
CREATE TABLE IF NOT EXISTS admin_log (
  id serial PRIMARY KEY,
  admin_id integer REFERENCES users (id) ON DELETE SET NULL,
  admin_name text NOT NULL,
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_log_created ON admin_log (created_at);
ALTER TABLE reports ALTER COLUMN reporter_id DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_secret text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step integer;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_recovery jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS reporter_email text;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS reporter_locale text;
-- Categorie salvate con nomi italiani, ora in inglese (2026-11-26). Ogni sito ha il suo database e i vecchi nomi
-- non si ripetono tra i siti (furry non ha categorie), quindi una sola tabella vale per tutti: "altro" di PetDuel
-- e "altra" di BikeDuel diventano entrambi "other". Si possono ripetere a ogni avvio
CREATE TEMP TABLE IF NOT EXISTS species_renames (old text PRIMARY KEY, new text NOT NULL);
INSERT INTO species_renames VALUES ('cane', 'dog'), ('gatto', 'cat'), ('coniglio', 'rabbit'), ('roditore', 'rodent'),
  ('uccello', 'bird'), ('rettile', 'reptile'), ('altro', 'other'), ('sportiva', 'sport'), ('epoca', 'vintage'), ('altra', 'other')
  ON CONFLICT DO NOTHING;
UPDATE pets p SET species = m.new FROM species_renames m WHERE p.species = m.old;
UPDATE challenges c SET species = m.new FROM species_renames m WHERE c.species = m.old;
-- Pubblico delle campagne (JSON in testo): l'elenco "species"
UPDATE ads SET targeting = jsonb_set(targeting::jsonb, '{species}', (
    SELECT coalesce(jsonb_agg(coalesce(m.new, s.v) ORDER BY s.i), '[]'::jsonb)
    FROM jsonb_array_elements_text(targeting::jsonb -> 'species') WITH ORDINALITY AS s(v, i)
    LEFT JOIN species_renames m ON m.old = s.v))::text
  WHERE targeting LIKE '%"species"%' AND jsonb_typeof(targeting::jsonb -> 'species') = 'array'
    AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(targeting::jsonb -> 'species') v JOIN species_renames m ON m.old = v);
-- Parametri degli avvisi di classifica (JSON in testo): "species"
UPDATE notifications n SET params = jsonb_set(n.params::jsonb, '{species}', to_jsonb(m.new))::text
  FROM species_renames m WHERE n.params LIKE '%"species"%' AND n.params::jsonb ->> 'species' = m.old;
DROP TABLE species_renames;
-- Valori salvati con nomi italiani, ora in inglese (2026-11-26): taglia dei pet e chiavi degli avvisi.
-- Si possono ripetere a ogni avvio; un avviso già convertito non viene duplicato
UPDATE pets SET size = CASE size WHEN 'piccola' THEN 'small' WHEN 'media' THEN 'medium' ELSE 'large' END
  WHERE size IN ('piccola', 'media', 'grande');
UPDATE notifications n SET key = m.new || substr(n.key, length(m.old) + 1)
  FROM (VALUES ('complimenti:', 'compliments:'), ('artista:', 'artist:'), ('seguiti:', 'following:'),
    ('segnalazione:', 'report:'), ('sfida:', 'challenge:'), ('cuori:', 'hearts:'),
    ('classifica:', 'ranking:'), ('donazioni:', 'donations:')) AS m(old, new)
  WHERE n.key LIKE m.old || '%' AND NOT EXISTS (
    SELECT 1 FROM notifications x WHERE x.user_id = n.user_id AND x.key = m.new || substr(n.key, length(m.old) + 1));
`
