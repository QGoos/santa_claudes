import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions, Register, Timer } from 'claude-code'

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
import { encodeCells, runs } from './grid'
import { asColour, asPaletteOption, hex, paletteFor, type Look, type PaletteOption } from './look'
import {
  advanceScene,
  asBand,
  compose,
  landTeam,
  launchTeam,
  layoutFor,
  MAX_REINDEER,
  newScene,
  pileFits,
  PILE_MAX,
  placeTeamAt,
  setWorld,
  type BandOption,
  type Scene,
  type World,
} from './scene'
import { asIntensity, isQuiet, type Intensity } from './snow'
import { addTool, addTurn, EMPTY_TALLY, formatDuration, statusText } from './tally'
import { closingWord, elfLine, hash, LONG_TURN_MS, rewritesSpinner, spinnerWord } from './words'

const PLUGIN = 'santa-claudes'

/** /santa off: put the skin away for this session. */
const isOff = atom({ plugin: 'santa-claudes', key: 'isOff' } as const, false)
/** The presents under the tree. */
const pile = atom({ plugin: 'santa-claudes', key: 'pile' } as const, [], { shape: 'pile-1' })
/** Presents, coal and what the sleigh took. */
const tally = atom({ plugin: 'santa-claudes', key: 'tally' } as const, EMPTY_TALLY, { shape: 'tally-1' })
/** Subagents running now. */
const agents = atom({ plugin: 'santa-claudes', key: 'agents' } as const, [], { shape: 'agents-1' })

/** The options this module reads, settled once per load. */
type Settings = {
  readonly season: Season
  readonly charset: Charset
  readonly snow: Intensity
  readonly motion: 'full' | 'calm' | 'off'
  readonly colour: Look['colour']
  readonly palette: PaletteOption
  readonly band: BandOption
  readonly elves: boolean
  readonly options: PluginOptions
}

/** The band's animation: one tick a frame while it runs. */
const TICK_MS: Readonly<Record<'full' | 'calm', number>> = { full: 100, calm: 250 }
/** Calm also slows everything down. */
const PACE: Readonly<Record<'full' | 'calm', number>> = { full: 1, calm: 0.5 }
/** After a turn the snow keeps falling this long, then lets what's in the air land. */
const SNOW_AFTER_TURN_MS = 3_000
/** Where the team hangs in the sky on a surface that draws one still frame. */
const STILL_TEAM_AT = 0.3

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

/** What the band shows besides snow. Reading it subscribes the band to it. */
async function worldOf($: EngineInterface): Promise<World> {
  const running = await read($, agents)
  return {
    pile: await read($, pile),
    coal: (await read($, tally)).coal,
    reindeer: Math.min(MAX_REINDEER, 1 + running.length),
  }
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
  const t = await read($, tally)
  const shown = [
    `season ${season}`,
    `snow ${String(options.snow)}`,
    `motion ${String(options.motion)}`,
    `colour ${String(options.colour)}`,
    `charset ${charset}`,
  ].join(', ')
  return [
    state,
    `This session: ${statusText(t, charset).slice(2)}; Santa has collected ${t.delivered}.`,
    `Settings: ${shown}. ${Object.keys(sprites).length} sprites in the sack.`,
  ].join('\n')
}

/** /santa on or off. */
async function switchTo($: EngineInterface, settings: Settings, off: boolean): Promise<string> {
  await update($, isOff, () => off)
  if (off) {
    $.ui.status(undefined)
    return `${PLUGIN} is put away for this session. /santa on brings it back.`
  }
  await showTally($, settings)
  return `${flake(settings.charset)} ${PLUGIN} is back. Ho ho ho.`
}

/** The status line entry. */
async function showTally($: EngineInterface, settings: Settings): Promise<void> {
  $.ui.status(statusText(await read($, tally), settings.charset))
}

/** One tool call: wrapped, or coal. */
async function recordTool($: EngineInterface, settings: Settings, tool: string, isError: boolean): Promise<void> {
  await update($, tally, t => addTool(t, tool, isError))
  await showTally($, settings)
}

/**
 * One answered turn: a present under the tree. When the pile is full (or no
 * longer fits the band), the sleigh takes it first.
 */
async function recordTurn(
  $: EngineInterface,
  settings: Settings,
  turnId: string,
  durationMs: number,
  cols: number,
): Promise<void> {
  const seed = hash(turnId)
  let collected = 0
  await update($, pile, list => {
    const grown = [...list, seed]
    collected = list.length >= PILE_MAX || !pileFits(grown, cols) ? list.length : 0
    return collected > 0 ? [seed] : grown
  })
  await update($, tally, t => addTurn(t, collected))
  await showTally($, settings)
  if (collected > 0) {
    $.ui.toast(`Santa took ${collected} presents. Ho ho ho.`)
  } else if (durationMs >= LONG_TURN_MS) {
    $.ui.toast(`The sleigh's back! Delivered presents for ${formatDuration(durationMs)}.`)
  }
}

async function agentStarted($: EngineInterface, id: string): Promise<void> {
  await update($, agents, list => (list.includes(id) ? list : [...list, id]))
}

async function agentEnded($: EngineInterface, id: string): Promise<void> {
  await update($, agents, list => list.filter(one => one !== id))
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
    elves: options.elves !== 'off',
    options,
  }

  // The band lives in this load's memory: a reload starts a fresh storm,
  // and the engine drops the old load's timers.
  let band: Band | undefined
  /** The band's width, which decides how many presents the pile holds. */
  let bandCols = 80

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

  // Subagents: one more reindeer each while they run.
  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) {
      await agentStarted($, e.agentId)
    }
    return next(e)
  })

  // A turn's end: a subagent leaves the team; an answered main turn leaves a present.
  on('turn.complete', async ($, e, next) => {
    const answer = await next(e)
    if (e.agentId !== undefined) {
      await agentEnded($, e.agentId)
    } else if (e.reason === 'answer' && (await isShowing($, settings))) {
      await recordTurn($, settings, e.turnId, e.durationMs, bandCols)
    }
    return answer
  })

  // Every tool call: an elf wraps it, or leaves coal. Never in the call's way.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (result.deny === undefined && (await isShowing($, settings))) {
      await recordTool($, settings, String(e.tool), result.isError === true)
    }
    return result
  }).catch(($, e, next) => next(e))

  // Under each tool row, the elf who took it.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const row = await next(e)
    if (!settings.elves || e.props.isInterrupted || !(await isShowing($, settings))) {
      return row
    }
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {row}
        <Text dimColor>
          {'  '}
          {elfLine(e.props.tool_use_id, e.props.isRunning, e.props.isErrored, settings.charset)}
        </Text>
      </Box>
    )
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

  // The band above the prompt: the scene. A survey always comes first.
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
    bandCols = layout.cols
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
    setWorld(b.scene, await worldOf($))
    b.collapsed = e.props.isCollapsed
    if (e.props.isWorking !== b.working) {
      b.working = e.props.isWorking
      b.idleMs = 0
    }

    if (e.surface !== 'terminal') {
      // No Raster here: one still frame as coloured text, drawn on events alone,
      // with the team hanging in the sky while Claude works.
      if (b.working) {
        placeTeamAt(b.scene, Math.round(layout.cols * STILL_TEAM_AT))
      } else {
        b.scene.team = null
      }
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

    if (b.working && settings.motion !== 'off') {
      launchTeam(b.scene)
    } else {
      landTeam(b.scene)
    }
    const isSettled = () =>
      !b.working && b.idleMs >= SNOW_AFTER_TURN_MS && isQuiet(b.scene.snow) && b.scene.team === null
    const animates = settings.motion !== 'off' && !b.collapsed && !isSettled()
    if (animates && !b.timer) {
      const tick = TICK_MS[settings.motion]
      const pace = PACE[settings.motion]
      b.timer = $.clock.every(tick, () => {
        if (!b.working) {
          b.idleMs += tick
        }
        advanceScene(b.scene, tick, b.working || b.idleMs < SNOW_AFTER_TURN_MS, pace)
        void $.ui.blit({ requestId: b.requestId, key: 'scene', cells: encodeCells(compose(b.scene)) })
        if (b.collapsed || isSettled()) {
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
