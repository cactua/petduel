// Serie di giorni con almeno un voto e obiettivo del giorno (idea 5): un motivo leggero per tornare.
// I giorni sono quelli di chi vota (fuso orario del suo dispositivo), non del server

// Voti da dare ogni giorno: abbastanza per qualche minuto di gioco, non tanti da diventare un lavoro
export const DAILY_GOAL = 20

// Giorno locale "AAAA-MM-GG" di un istante, dato lo scarto del fuso come lo dà Date.getTimezoneOffset()
// (minuti da aggiungere all'ora locale per avere UTC: Roma d'inverno = -60)
export function localDay(at: Date, offsetMinutes: number): string {
  return new Date(at.getTime() - offsetMinutes * 60_000).toISOString().slice(0, 10)
}

const prevDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

/**
 * Giorni di fila con almeno un voto. Conta fino a oggi se oggi hai già votato, altrimenti fino a ieri:
 * la serie non si rompe finché la giornata non è finita.
 * days: i giorni locali con almeno un voto, in qualsiasi ordine (anche ripetuti)
 */
export function streakDays(days: Iterable<string>, today: string): number {
  const set = new Set(days)
  let day = set.has(today) ? today : prevDay(today)
  let n = 0
  while (set.has(day)) {
    n++
    day = prevDay(day)
  }
  return n
}

// Scarto del fuso accettato dal server: da -14 a +12 ore, il resto è un valore inventato
export function cleanOffset(raw: unknown): number {
  const n = Number(raw)
  return Number.isInteger(n) && n >= -840 && n <= 720 ? n : 0
}
