import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { ConfigRow, On } from 'claude-code'

import { sprites } from '../hooks/art.gen'
import { newGrid, stamp } from '../hooks/grid'
import type { Look } from '../hooks/look'
import {
  advanceScene,
  compose,
  isSolid,
  landTeam,
  launchTeam,
  layoutFor,
  newScene,
  PILE_MAX,
  pileFits,
  placePile,
  setWorld,
  teamX,
  type Scene,
} from '../hooks/scene'
import { addTool, addTurn, EMPTY_TALLY, formatDuration, statusText } from '../hooks/tally'
import { elfLine, elfNames } from '../hooks/words'

const PLUGIN = 'santa-claudes'
const NOV_14 = new Date(2026, 10, 14, 12).getTime()
const DARK: Look = { palette: 'dark', colour: 'full', charset: 'unicode' }

const sceneOf = (cols: number): Scene => {
  const layout = layoutFor(cols, 20, 'scene')
  if (layout.kind !== 'scene') {
    throw new Error('no scene')
  }
  return newScene(layout, DARK, 'still', 1)
}

const rowText = (scene: Scene, y: number) => {
  const g = compose(scene)
  let s = ''
  for (let x = 0; x < g.cols; x++) {
    s += String.fromCharCode(g.glyph[y * g.cols + x]!)
  }
  return s
}

const count = (s: string, needle: string) => s.split(needle).length - 1

describe('the pile', () => {
  test('presents line up beside the tree, sitting on the ground', () => {
    const placed = placePile([0, 1, 2], 120)
    expect(placed.map(p => p.x)).toEqual([11, 18, 23])
    expect(placed.map(p => p.top + p.sprite.h)).toEqual([6, 6, 6])
  })

  test('it holds ten on a wide band and fewer on a narrow one', () => {
    const ten = Array.from({ length: PILE_MAX }, (_, i) => i)
    expect(pileFits(ten, 120)).toBe(true)
    expect(pileFits([...ten, 10], 120)).toBe(false)
    expect(pileFits(ten, 60)).toBe(false)
    expect(placePile(ten, 60).length).toBeGreaterThan(2)
  })

  test('snow settles on the presents', () => {
    const s = sceneOf(120)
    setWorld(s, { pile: [0], coal: 0, reindeer: 1 })
    expect(isSolid(s, 12, 4)).toBe(true) // present-a's box
    expect(isSolid(s, 12, 2)).toBe(false)
  })
})

describe('the team', () => {
  test('takes off from the right and flies left', () => {
    const s = sceneOf(80)
    launchTeam(s)
    expect(teamX(s)).toBe(80)
    advanceScene(s, 1_000, false)
    expect(teamX(s)).toBe(71)
  })

  test('finishes its lap after the turn, then lands', () => {
    const s = sceneOf(80)
    launchTeam(s)
    advanceScene(s, 2_000, false)
    landTeam(s)
    advanceScene(s, 5_000, false)
    expect(teamX(s)).not.toBeNull() // still on the lap it was on
    advanceScene(s, 10_000, false)
    expect(teamX(s)).toBeNull()
  })

  test('one reindeer, plus one per subagent, then the sleigh', () => {
    const s = sceneOf(120)
    setWorld(s, { pile: [], coal: 0, reindeer: 3 })
    launchTeam(s)
    advanceScene(s, 5_000, false) // well into the band
    const antlers = rowText(s, 0)
    expect(count(antlers, 'Y Y')).toBe(3)
    expect(rowText(s, 2)).toContain('( \\_____/') // the sleigh
  })
})

test('the team flies in front as a solid silhouette', () => {
  const behind = () => {
    const g = newGrid(9, 4)
    for (let i = 0; i < 36; i++) {
      g.glyph[i] = 0x78 // 'x' everywhere
    }
    return g
  }
  const between = (g: ReturnType<typeof newGrid>) => String.fromCharCode(g.glyph[3 * 9 + 4]!) // between the legs
  const see = behind()
  stamp(see, sprites.reindeer, 0, 0, 0, DARK)
  expect(between(see)).toBe('x')
  const solid = behind()
  stamp(solid, sprites.reindeer, 0, 0, 0, DARK, true)
  expect(between(solid)).toBe(' ')
  expect(String.fromCharCode(solid.glyph[3 * 9 + 0]!)).toBe('x') // outside the silhouette
})

test('coal fills a stocking by the tree', () => {
  const s = sceneOf(80)
  setWorld(s, { pile: [], coal: 3, reindeer: 1 })
  expect(rowText(s, 1)).toContain('[==]')
  expect(rowText(s, 5)).toContain('(@)x3')
})

describe('the tally', () => {
  test('adds up presents, coal and what the sleigh took', () => {
    let t = addTool(EMPTY_TALLY, 'Bash', false)
    t = addTool(t, 'Bash', true)
    t = addTurn(t, 0)
    t = addTurn(t, 10)
    expect(t).toEqual({ presents: 2, coal: 1, delivered: 10, tools: { Bash: { wrapped: 1, coal: 1 } } })
    expect(statusText(t, 'ascii')).toBe('* 2 presents, 1 lump of coal')
    expect(formatDuration(192_000)).toBe('3m 12s')
    expect(formatDuration(45_000)).toBe('45s')
  })

  test('an elf takes each tool row', () => {
    const elf = elfLine('tu1', true, false, 'ascii')
    expect(elf.startsWith('(..) ')).toBe(true)
    expect(elfNames.some(name => elf.includes(name))).toBe(true)
    expect(elfLine('tu1', false, false, 'ascii')).toContain('wrapped it')
    expect(elfLine('tu1', false, true, 'ascii')).toContain('left coal')
  })
})

// --- through the engine ---------------------------------------------------

type Heard = { toasts: string[]; status: (string | undefined)[] }

/** The engine beneath the plugin, recording toasts and the status line. */
const world = async ($: Engine, on: On): Promise<Heard> => {
  const heard: Heard = { toasts: [], status: [] }
  mock.clock(on, { now: NOV_14 })
  on('ui.blit', () => ({ value: {} }))
  on('config.list', () => ({ value: [{ key: 'theme', value: 'dark' } as unknown as ConfigRow] }))
  on('ui.toast', (_, e) => {
    heard.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.status', (_, e) => {
    heard.status.push(e.text)
    return { value: undefined }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => ({ isError: true as const, result: 'exit 1', text: 'exit 1' }))
  on('command.register', () => ({ value: { command: 'santa' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  return heard
}

const turn = ($: Engine, turnId: string, durationMs = 4_000, agentId?: string) =>
  $.turn.complete({
    turnId,
    answer: 'done',
    durationMs,
    isAborted: false,
    reason: 'answer',
    ...(agentId ? { agentId } : {}),
  })

const santa = ($: Engine, args = '') =>
  $.command.run({ command: 'santa', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } })

const BAND = (bodyColumns: number, isWorking: boolean) =>
  ({
    plugin: PLUGIN,
    component: 'AbovePrompt',
    requestId: 'band',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking,
      maxRows: 20,
      bodyColumns,
      scroll: { offset: 0, bodyRows: 20 },
      view: {},
    },
  }) as const

const TOOL_ROW = (over: Partial<{ isRunning: boolean; isErrored: boolean; isInterrupted: boolean }>) =>
  ({
    plugin: PLUGIN,
    component: 'ToolUse',
    requestId: 'tu1',
    props: {
      tool_use_id: 'tu1',
      tool: 'Bash',
      input: { command: 'ls' },
      isRunning: false,
      isErrored: false,
      isInterrupted: false,
      ...over,
    },
  }) as const

describe('a session', () => {
  test('ten turns build a pile, and the eleventh calls the sleigh', async ($, on) => {
    const heard = await world($, on)
    const wide = await $.ui.mount({ ...BAND(120, false), surface: 'terminal' })
    await wide.unmount()

    for (let i = 1; i <= 10; i++) {
      await turn($, `turn-${i}`)
    }
    expect((await santa($)).text).toContain('Santa has collected 0')
    expect(heard.toasts).toEqual([])

    await turn($, 'turn-11')
    expect(heard.toasts).toEqual(['Santa took 10 presents. Ho ho ho.'])
    expect((await santa($)).text).toContain('11 presents; Santa has collected 10')
    expect(heard.status.at(-1)).toBe('\u2744 11 presents')
  })

  test('a long turn brings the sleigh back with a toast', async ($, on) => {
    const heard = await world($, on)
    await turn($, 'slow', 192_000)
    expect(heard.toasts).toEqual(["The sleigh's back! Delivered presents for 3m 12s."])
  })

  test('a failing Bash call leaves coal in the stocking', async ($, on) => {
    const heard = await world($, on)
    await $.tool.call({ tool: 'Bash', command: 'false' })
    expect(heard.status.at(-1)).toBe('\u2744 0 presents, 1 lump of coal')
    const ui = await $.ui.mount({ ...BAND(80, false), surface: 'desktop' })
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('[==]')
    expect(drawn).toContain('(@)')
    await ui.unmount()
  })

  test('a run with two subagents shows three reindeer', async ($, on) => {
    await world($, on)
    await $.turn.start({ text: 'look into it', turnId: 'a', agentId: 'agent-1' })
    await $.turn.start({ text: 'and this', turnId: 'b', agentId: 'agent-2' })
    const ui = await $.ui.mount({ ...BAND(120, true), surface: 'desktop' })
    expect(count(JSON.stringify(await ui.drawn()), 'Y')).toBe(6) // two antlers each

    await turn($, 'a', 4_000, 'agent-1')
    await ui.redraw(BAND(120, true).props)
    expect(count(JSON.stringify(await ui.drawn()), 'Y')).toBe(4)
    await ui.unmount()
  })

  test('a subagent finishing leaves no present', async ($, on) => {
    await world($, on)
    await turn($, 'a', 4_000, 'agent-1')
    expect((await santa($)).text).toContain('0 presents')
  })

  test('/santa off counts nothing and clears the status line', async ($, on) => {
    const heard = await world($, on)
    await santa($, 'off')
    expect(heard.status.at(-1)).toBeUndefined()
    await turn($, 'quiet')
    await $.tool.call({ tool: 'Bash', command: 'false' })
    await santa($, 'on')
    expect(heard.status.at(-1)).toBe('\u2744 0 presents')
  })
})

describe('tool rows', () => {
  test('an elf takes the call, then wraps it or leaves coal', async ($, on) => {
    await world($, on)
    for (const [over, words] of [
      [{ isRunning: true }, 'is on it'],
      [{}, 'wrapped it'],
      [{ isErrored: true }, 'left coal'],
    ] as const) {
      for (const surface of ['terminal', 'desktop'] as const) {
        const ui = await $.ui.mount({ ...TOOL_ROW(over), surface })
        expect(JSON.stringify(await ui.drawn())).toContain(words)
        expect(await ui.keepsBeneath()).toBe(true) // the engine's own row stays
        await ui.unmount()
      }
    }
  })

  test('an interrupted call gets no elf', async ($, on) => {
    await world($, on)
    const ui = await $.ui.mount({ ...TOOL_ROW({ isInterrupted: true }), surface: 'terminal' })
    expect(JSON.stringify(await ui.drawn()).includes('wrapped')).toBe(false)
    await ui.unmount()
  })

  test('elves off leaves the rows alone', { options: { elves: 'off' } }, async ($, on) => {
    await world($, on)
    const ui = await $.ui.mount({ ...TOOL_ROW({ isRunning: true }), surface: 'terminal' })
    expect(JSON.stringify(await ui.drawn()).includes('is on it')).toBe(false)
    await ui.unmount()
  })
})
