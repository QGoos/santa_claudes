import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions, Register } from 'claude-code'

import { sprites } from './art.gen'
import {
  asCharset,
  asSeason,
  countdown,
  dayOf,
  flake,
  inSeason,
  seasonStart,
  shortDate,
  type Charset,
  type Day,
  type Season,
} from './calendar'
import { closingWord, rewritesSpinner, spinnerWord } from './words'

const PLUGIN = 'santa-claudes'

/** /santa off: put the skin away for this session. */
const isOff = atom({ plugin: 'santa-claudes', key: 'isOff' } as const, false)

/** The options this module reads, settled once per load. */
type Settings = {
  readonly season: Season
  readonly charset: Charset
  readonly options: PluginOptions
}

// The engine follows `$` only into functions declared at the top of a file,
// so every helper that takes it lives out here.

async function today($: EngineInterface): Promise<Day> {
  return dayOf(await $.clock.now())
}

/** Whether the skin shows now: not switched off, and in season. */
async function isShowing($: EngineInterface, settings: Settings): Promise<boolean> {
  return !(await read($, isOff)) && inSeason(await today($), settings.season)
}

/** What /santa prints. */
async function status($: EngineInterface, settings: Settings): Promise<string> {
  const { season, charset, options } = settings
  const day = await today($)
  let state: string
  if (await read($, isOff)) {
    state = `${PLUGIN} is put away for this session. /santa on brings it back.`
  } else if (!inSeason(day, season)) {
    state = `${PLUGIN} is resting until ${shortDate(seasonStart(season, day.y))} (season: ${season}).`
  } else {
    state = `${PLUGIN} is on. ${countdown(day, charset)}.`
  }
  const shown = [
    `season ${season}`,
    `snow ${String(options.snow)}`,
    `motion ${String(options.motion)}`,
    `colour ${String(options.colour)}`,
    `charset ${charset}`,
  ].join(', ')
  return `${state}\nSettings: ${shown}. ${Object.keys(sprites).length} sprites in the sack.`
}

/** /santa on or off. */
async function switchTo($: EngineInterface, settings: Settings, off: boolean): Promise<string> {
  await update($, isOff, () => off)
  return off
    ? `${PLUGIN} is put away for this session. /santa on brings it back.`
    : `${flake(settings.charset)} ${PLUGIN} is back. Ho ho ho.`
}

export const register: Register = (on, options) => {
  const settings: Settings = {
    season: asSeason(options.season),
    charset: asCharset(options.charset),
    options,
  }

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'santa',
      description: 'Santa claudes: show the skin, or switch it off or on for this session',
      argumentHint: 'on | off',
    })
    return next(e)
  })

  on('command.run', { command: 'santa' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'off' || arg === 'on') {
      return { text: await switchTo($, settings, arg === 'off') }
    }
    if (arg !== '') {
      return { text: `/santa takes on or off, or nothing to show what's on.` }
    }
    return { text: await status($, settings) }
  })

  // The working line: festive words by what Claude is doing.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (!rewritesSpinner(e.surface, e.props.word) || !(await isShowing($, settings))) {
      return next(e)
    }
    // The engine samples its word once a turn, so it seeds a word that holds
    // steady through the turn and changes with the next one.
    const word = spinnerWord(e.props.mode, `${e.requestId}|${e.props.word}`)
    return next({ ...e, props: { ...e.props, word } })
  })

  // The turn's closing line: `Wrapped for 3s`.
  on('ui.render', { component: 'TurnDuration' }, async ($, e, next) => {
    if (!(await isShowing($, settings))) {
      return next(e)
    }
    const word = closingWord(e.props.durationMs, e.requestId)
    return next({ ...e, props: { ...e.props, word } })
  })

  // The hint under the prompt: the countdown, after the engine's own line.
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    if (!(await isShowing($, settings))) {
      return next(e)
    }
    const tail = countdown(await today($), settings.charset)
    return next({ ...e, props: { ...e.props, tail: e.props.tail ? `${e.props.tail}  ${tail}` : tail } })
  })
}
