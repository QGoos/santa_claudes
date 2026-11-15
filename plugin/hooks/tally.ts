// The session's tally (presents, coal and what the sleigh took), the
// season's count of presents kept across sessions, and the lists /santa list
// prints. Pure functions, so a state update can retry them.

import type { SantaClaudesTally } from '../types'
import { flake, type Charset, type Day } from './calendar'

export const EMPTY_TALLY: SantaClaudesTally = { presents: 0, coal: 0, delivered: 0, tools: {} }

/** One tool call's outcome. */
export function addTool(t: SantaClaudesTally, tool: string, isError: boolean): SantaClaudesTally {
  const was = t.tools[tool] ?? { wrapped: 0, coal: 0 }
  const now = isError ? { ...was, coal: was.coal + 1 } : { ...was, wrapped: was.wrapped + 1 }
  return { ...t, coal: t.coal + (isError ? 1 : 0), tools: { ...t.tools, [tool]: now } }
}

/** One answered turn, and what the sleigh took with it. */
export function addTurn(t: SantaClaudesTally, collected: number): SantaClaudesTally {
  return { ...t, presents: t.presents + 1, delivered: t.delivered + collected }
}

/** `3m 12s`, `45s`. */
export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** `1,204`. */
export function thousands(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/**
 * The status line entry. The season's count joins it once it holds more than
 * this session's presents.
 */
export function statusText(t: SantaClaudesTally, charset: Charset, season = 0): string {
  const parts = [plural(t.presents, 'present', 'presents')]
  if (t.coal > 0) {
    parts.push(plural(t.coal, 'lump of coal', 'lumps of coal'))
  }
  const tail = season > t.presents ? `; ${thousands(season)} this season` : ''
  return `${flake(charset)} ${parts.join(', ')}${tail}`
}

/** The season's presents as kept in the store: one year's count. */
export type SeasonTally = { readonly year: number; readonly presents: number }

/** Where the store keeps the season's count. */
export const SEASON_KEY = 'season'

/**
 * The season a day counts toward. A season ends on Christmas Day, so from
 * Dec 26 a day counts toward the next year's and the count starts over.
 */
export function seasonYear(day: Day): number {
  return day.m === 12 && day.d >= 26 ? day.y + 1 : day.y
}

/**
 * The season's count for `year` from what the store holds: anything else
 * (nothing yet, another year's, a value it can't read) counts as none.
 */
export function seasonOf(stored: unknown, year: number): SeasonTally {
  if (typeof stored === 'object' && stored !== null) {
    const { year: y, presents } = stored as Record<string, unknown>
    if (y === year && typeof presents === 'number' && Number.isFinite(presents) && presents >= 0) {
      return { year, presents: Math.floor(presents) }
    }
  }
  return { year, presents: 0 }
}

type Entry = { readonly tool: string; readonly n: number }

/** Each tool's count, most first, then by name. */
function ranked(t: SantaClaudesTally, of: 'wrapped' | 'coal'): Entry[] {
  return Object.entries(t.tools)
    .map(([tool, counts]) => ({ tool, n: counts[of] }))
    .filter(entry => entry.n > 0)
    .sort((a, b) => b.n - a.n || (a.tool < b.tool ? -1 : 1))
}

function table(entries: readonly Entry[], limit: number): string[] {
  const shown = entries.slice(0, limit)
  const wide = Math.max(...shown.map(entry => entry.tool.length))
  const lines = shown.map(entry => `  ${entry.tool.padEnd(wide)}  ${entry.n}`)
  if (entries.length > limit) {
    lines.push(`  and ${plural(entries.length - limit, 'more', 'more')}`)
  }
  return lines
}

/**
 * Who has been nice (tool calls wrapped) and who naughty (coal), as
 * /santa list prints them and the workshop shows them.
 */
export function naughtyOrNice(t: SantaClaudesTally, limit = 8): string[] {
  const nice = ranked(t, 'wrapped')
  const naughty = ranked(t, 'coal')
  const wrapped = nice.reduce((sum, entry) => sum + entry.n, 0)
  const lines: string[] = []
  if (nice.length === 0) {
    lines.push('Nice list: nobody yet. The elves are waiting.')
  } else {
    lines.push(`Nice list (${plural(wrapped, 'call', 'calls')} wrapped):`, ...table(nice, limit))
  }
  if (naughty.length === 0) {
    lines.push('Naughty list: nobody. Not a lump of coal this session.')
  } else {
    lines.push(`Naughty list (${plural(t.coal, 'lump', 'lumps')} of coal):`, ...table(naughty, limit))
  }
  return lines
}

/** How the season stands, for /santa and the workshop. */
export function seasonLine(season: SeasonTally): string {
  const n = season.presents
  return `This season (to Christmas ${season.year}): ${thousands(n)} ${n === 1 ? 'present' : 'presents'}.`
}
