import type { Register } from 'claude-code'

import { sprites } from './art.gen'

// P0: the skeleton. It loads, reads the generated art and changes nothing
// yet. The words (P1) and the band (P2) hook in here; see notes/plan.md.
export const register: Register = (on, options) => {
  on('session.start', async ($, e, next) => {
    $.ui.log(
      `santa-claudes ${Object.keys(sprites).length} sprites loaded (season: ${String(options.season)})`,
    )
    return next(e)
  })
}
