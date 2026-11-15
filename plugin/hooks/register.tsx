import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions, Register, Timer } from 'claude-code'

import { sprites } from './art.gen'
import { encodeCells, runs } from './grid'
import { asColour, asPaletteOption, hex, paletteFor, type Look, type PaletteOption } from './look'
import { advanceScene, asBand, compose, layoutFor, newScene, type BandOption, type Scene } from './scene'
import { asIntensity, isQuiet, type Intensity } from './snow'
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
import { closingWord, hash, rewritesSpinner, spinnerWord } from './words'

const PLUGIN = 'santa-claudes'

/** /santa off: put the skin away for this session. */
const isOff = atom({ plugin: 'santa-claudes', key: 'isOff' } as const, false)

/** The options this module reads, settled once per load. */
type Settings = {
  readonly season: Season
  readonly charset: Charset
  readonly snow: Intensity
  readonly motion: 'full' | 'calm' | 'off'
  readonly colour: Look['colour']
  readonly palette: PaletteOption
  readonly band: BandOption
  readonly options: PluginOptions
}

/** The band's animation: one tick a frame while it runs. */
const TICK_MS: Readonly<Record<'full' | 'calm', number>> = { full: 100, calm: 250 }
/** Calm also slows everything down. */
const PACE: Readonly<Record<'full' | 'calm', number>> = { full: 1, calm: 0.5 }
/** After a turn the snow keeps falling this long, then lets what's in the air land. */
const SNOW_AFTER_TURN_MS = 3_000

/** The band as last drawn, and its timer. */
type Band = {
  readonly requestId: string
  /** Layout and palette: a change starts a fresh scene. */
  readonly shape: string
  readonly scene: Scene
  working: boolean
  idleMs: number
  collapsed: boolean
  timer: Timer | undefined
}

// The engine follows `$` only into functions declared at the top of a file,
// so every helper that takes it lives out here.

/** The look for this draw: the palette follows the person's theme under `auto`. */
async function lookFor($: EngineInterface, settings: Settings): Promise<Look> {
  let theme: unknown
  if (settings.palette === 'auto') {
    try {
      theme = (await $.config.list()).find(row => row.key === 'theme')?.value
    } catch {
      theme = undefined
    }
  }
  return { palette: paletteFor(settings.palette, theme), colour: settings.colour, charset: settings.charset }
}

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
  const motion = options.motion === 'calm' || options.motion === 'off' ? options.motion : 'full'
  const settings: Settings = {
    season: asSeason(options.season),
    charset: asCharset(options.charset),
    snow: asIntensity(options.snow),
    motion,
    colour: asColour(options.colour),
    palette: asPaletteOption(options.palette),
    band: asBand(options.band),
    options,
  }

  // The band lives in this load's memory: a reload starts a fresh storm,
  // and the engine drops the old load's timers.
  let band: Band | undefined

  const stopBand = () => {
    band?.timer?.cancel()
    if (band) {
      band.timer = undefined
    }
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

  // The band above the prompt: the snowy scene. A survey always comes first.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await isShowing($, settings))) {
      stopBand()
      return next(e)
    }
    const layout = layoutFor(e.props.bodyColumns, e.props.maxRows, settings.band)
    if (layout.kind === 'none') {
      stopBand()
      return next(e)
    }
    const look = await lookFor($, settings)
    const shape = `${layout.kind} ${layout.cols}x${layout.rows} ${look.palette}`
    if (!band || band.shape !== shape || band.requestId !== e.requestId) {
      stopBand()
      band = {
        requestId: e.requestId,
        shape,
        scene: newScene(layout, look, settings.snow, hash(e.requestId)),
        // A band that appears while Claude is idle has no turn to snow after.
        working: false,
        idleMs: SNOW_AFTER_TURN_MS,
        collapsed: false,
        timer: undefined,
      }
    }
    const b = band
    b.collapsed = e.props.isCollapsed
    if (e.props.isWorking !== b.working) {
      b.working = e.props.isWorking
      b.idleMs = 0
    }

    if (e.surface !== 'terminal') {
      // No Raster here: the scene as coloured text, drawn on events alone.
      const { Box, Text } = $.ui.resolve(e)
      return (
        <Box flexDirection="column">
          {runs(compose(b.scene)).map(row => (
            <Text wrap="truncate-end">
              {row.map(run => (
                <Text color={hex(run.fg)} backgroundColor={hex(run.bg)}>
                  {run.text}
                </Text>
              ))}
            </Text>
          ))}
        </Box>
      )
    }

    const settled = !b.working && b.idleMs >= SNOW_AFTER_TURN_MS && isQuiet(b.scene.snow)
    const animates = settings.motion !== 'off' && !b.collapsed && !settled
    if (animates && !b.timer) {
      const tick = TICK_MS[settings.motion]
      const pace = PACE[settings.motion]
      b.timer = $.clock.every(tick, () => {
        if (!b.working) {
          b.idleMs += tick
        }
        advanceScene(b.scene, tick, b.working || b.idleMs < SNOW_AFTER_TURN_MS, pace)
        void $.ui.blit({ requestId: b.requestId, key: 'scene', cells: encodeCells(compose(b.scene)) })
        const done = !b.working && b.idleMs >= SNOW_AFTER_TURN_MS && isQuiet(b.scene.snow)
        if (b.collapsed || done) {
          b.timer?.cancel()
          b.timer = undefined
        }
      })
    } else if (!animates) {
      b.timer?.cancel()
      b.timer = undefined
    }

    const { Raster } = $.ui.resolve(e)
    return <Raster key="scene" columns={layout.cols} rows={layout.rows} cells={encodeCells(compose(b.scene))} />
  })
}
