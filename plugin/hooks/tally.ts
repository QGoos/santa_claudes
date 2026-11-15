// The session's tally: presents, coal and what the sleigh took. Pure
// functions, so a state update can retry them.

import type { SantaClaudesTally } from '../types'
import { flake, type Charset } from './calendar'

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

/** The status line entry. */
export function statusText(t: SantaClaudesTally, charset: Charset): string {
  const parts = [plural(t.presents, 'present', 'presents')]
  if (t.coal > 0) {
    parts.push(plural(t.coal, 'lump of coal', 'lumps of coal'))
  }
  return `${flake(charset)} ${parts.join(', ')}`
}
