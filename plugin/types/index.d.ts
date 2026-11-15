// santa-claudes' state contract: every $.state value the hooks module names.
// `claude plugin validate` reads the PluginState keys literally, so each one
// is written out here.

/** One tool's calls this session: wrapped (fine) or coal (errored). */
export type SantaClaudesToolTally = { wrapped: number; coal: number }

/** The session's tally. */
export type SantaClaudesTally = {
  /** Answered turns: one present each. */
  presents: number
  /** Tool calls that errored: one lump each. */
  coal: number
  /** Presents the sleigh has collected from the pile. */
  delivered: number
  tools: Record<string, SantaClaudesToolTally>
}

/** A tool call in flight: an elf at a workshop bench. */
export type SantaClaudesBench = { id: string; tool: string }

declare module 'claude-code' {
  interface PluginState {
    'santa-claudes': {
      /** /santa off sets it, /santa on clears it. */
      isOff: boolean
      /** The presents under the tree, oldest first, as seeds that pick their wrapping. */
      pile: Shaped<number[]>
      tally: Shaped<SantaClaudesTally>
      /** Subagents running now: one more reindeer each. */
      agents: Shaped<string[]>
      /** Tool calls in flight, oldest first: one workshop bench each. */
      benches: Shaped<SantaClaudesBench[]>
    }
  }
}
