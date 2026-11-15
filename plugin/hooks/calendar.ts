// The calendar santa-claudes keeps: the countdown to Christmas and when the
// season is on. All of it works on local calendar days, never on hours, so
// a change of clocks can't make a day count twice.

export type Season = 'always' | 'december' | 'advent'

export const SEASONS: readonly Season[] = ['always', 'december', 'advent']

/** A local calendar day; `m` is 1 to 12. */
export type Day = { readonly y: number; readonly m: number; readonly d: number }

/** The local day at `ms` (what `$.clock.now()` answers). */
export function dayOf(ms: number): Day {
  const t = new Date(ms)
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() }
}

/** Days since the epoch, for counting between days. */
function serial(day: Day): number {
  return Math.round(Date.UTC(day.y, day.m - 1, day.d) / 86_400_000)
}

/** Sleeps till the next Christmas Day: 0 on the day itself. */
export function sleepsTillChristmas(day: Day): number {
  const thisYear: Day = { y: day.y, m: 12, d: 25 }
  const next = serial(day) <= serial(thisYear) ? thisYear : { y: day.y + 1, m: 12, d: 25 }
  return serial(next) - serial(day)
}

/** Advent Sunday: the fourth Sunday before Christmas, Nov 27 to Dec 3. */
export function adventStart(y: number): Day {
  const eve = new Date(Date.UTC(y, 11, 24))
  const sunday = new Date(Date.UTC(y, 11, 24 - eve.getUTCDay() - 21))
  return { y, m: sunday.getUTCMonth() + 1, d: sunday.getUTCDate() }
}

/** The first day the season shows in year `y`. */
export function seasonStart(season: Season, y: number): Day {
  switch (season) {
    case 'always':
      return { y, m: 1, d: 1 }
    case 'december':
      return { y, m: 12, d: 1 }
    case 'advent':
      return adventStart(y)
  }
}

/**
 * Whether the skin shows on `day`. `december` and `advent` both run on to
 * Twelfth Night (Jan 6).
 */
export function inSeason(day: Day, season: Season): boolean {
  if (season === 'always' || (day.m === 1 && day.d <= 6)) {
    return true
  }
  return serial(day) >= serial(seasonStart(season, day.y))
}

/** An option value read as a season; anything else is the default. */
export function asSeason(value: unknown): Season {
  return SEASONS.find(s => s === value) ?? 'always'
}

export type Charset = 'unicode' | 'ascii'

export function asCharset(value: unknown): Charset {
  return value === 'ascii' ? 'ascii' : 'unicode'
}

/** The flake that starts a festive line. */
export function flake(charset: Charset): string {
  return charset === 'ascii' ? '*' : '❄'
}

/** The countdown for the hint under the prompt. */
export function countdown(day: Day, charset: Charset): string {
  const lead = `${flake(charset)} `
  if (day.m === 12 && day.d === 25) {
    return `${lead}Merry Christmas!`
  }
  if (day.m === 12 && day.d === 24) {
    return `${lead}Christmas Eve!`
  }
  if (day.m === 12 && day.d === 31) {
    return `${lead}New Year's Eve!`
  }
  if (day.m === 1 && day.d === 1) {
    return `${lead}Happy New Year!`
  }
  const n = sleepsTillChristmas(day)
  return `${lead}${n} sleep${n === 1 ? '' : 's'} till Christmas`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** `Nov 29`. */
export function shortDate(day: Day): string {
  return `${MONTHS[day.m - 1] ?? '?'} ${day.d}`
}
