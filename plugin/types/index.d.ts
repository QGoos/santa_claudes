// santa-claudes' state contract: every $.state value the hooks module names.
// `claude plugin validate` reads this interface literally, so each value is
// written out here rather than through an alias.

declare module 'claude-code' {
  interface PluginState {
    'santa-claudes': {
      /** Session state: /santa off sets it, /santa on clears it. */
      isOff: boolean
    }
  }
}

/** The session state, for code that reads it whole. */
export type SantaClaudesState = { isOff: boolean }
