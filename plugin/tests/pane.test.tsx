import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { ConfigRow, On } from 'claude-code'

import type { Grid } from '../hooks/grid'
import type { Look } from '../hooks/look'
import {
  addTool,
  addTurn,
  EMPTY_TALLY,
  naughtyOrNice,
  seasonLine,
  seasonOf,
  seasonYear,
  statusText,
  thousands,
} from '../hooks/tally'
import { elfName } from '../hooks/words'
import { benchLine, benchRoom, composeShop, MAX_SHOP_COLS, SHOP_ROWS, shopCols } from '../hooks/workshop'

const PLUGIN = 'santa-claudes'
const NOV_14 = new Date(2026, 10, 14, 12).getTime()
const DARK: Look = { palette: 'dark', colour: 'full', charset: 'unicode' }

const text = (g: Grid) => {
  let s = ''
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      s += String.fromCharCode(g.glyph[y * g.cols + x]!)
    }
    s += '\n'
  }
  return s
}

const bench = (id: string, tool = 'Bash') => ({ id, tool })

describe('the workshop picture', () => {
  test('fits the pane, up to the wall, and steps aside when too narrow', () => {
    expect(shopCols(200)).toBe(MAX_SHOP_COLS)
    expect(shopCols(40)).toBe(40)
    expect(shopCols(20)).toBe(0)
    expect(benchRoom(40)).toBe(3)
    expect(benchRoom(MAX_SHOP_COLS)).toBe(5)
  })

  test('with no calls in flight the elves are having cocoa', () => {
    const g = composeShop(64, DARK, [], 0)
    expect(g.rows).toBe(SHOP_ROWS)
    expect(text(g)).toContain('NORTH POLE WORKSHOP')
    expect(text(g)).toContain('The elves are having cocoa.')
    // A narrow pane shows the wall's left part, its beam still capped.
    const narrow = text(composeShop(40, DARK, [], 0))
    expect(narrow.split('\n')[0]!.endsWith(']')).toBe(true)
    expect(narrow).toContain('The elves are having cocoa.')
  })

  test('each call in flight gets a bench and its elf, by name', () => {
    const at = [bench('tu1'), bench('tu2', 'Read')]
    const drawn = text(composeShop(64, DARK, at, 0))
    expect(drawn).toContain('(..)')
    expect(drawn).toContain(elfName('tu1'))
    expect(drawn).toContain(elfName('tu2'))
    expect(drawn.includes('cocoa')).toBe(false)
    expect(benchLine(at)).toBe(`At the benches: Bash (${elfName('tu1')}), Read (${elfName('tu2')})`)
    expect(benchLine([])).toBe('The benches are quiet.')
  })

  test('the elves move as time passes', () => {
    const at = [bench('tu1')]
    const frames = new Set([0, 250, 500, 750].map(ms => text(composeShop(64, DARK, at, ms))))
    expect(frames.size).toBeGreaterThan(1)
  })

  test('more calls than benches says how many wait', () => {
    const at = ['a', 'b', 'c', 'd', 'e'].map(id => bench(id))
    expect(text(composeShop(40, DARK, at, 0))).toContain('+2 more')
  })
})

describe('the lists and the season', () => {
  test('nice and naughty, most first', () => {
    let t = addTool(addTool(addTool(EMPTY_TALLY, 'Read', false), 'Bash', false), 'Bash', false)
    t = addTool(t, 'Bash', true)
    expect(naughtyOrNice(t)).toEqual([
      'Nice list (3 calls wrapped):',
      '  Bash  2',
      '  Read  1',
      'Naughty list (1 lump of coal):',
      '  Bash  1',
    ])
  })

  test('an empty session is nobody on either list', () => {
    expect(naughtyOrNice(EMPTY_TALLY)).toEqual([
      'Nice list: nobody yet. The elves are waiting.',
      'Naughty list: nobody. Not a lump of coal this session.',
    ])
  })

  test('a long list is cut short', () => {
    let t = EMPTY_TALLY
    for (const tool of ['A', 'B', 'C', 'D']) {
      t = addTool(t, tool, false)
    }
    expect(naughtyOrNice(t, 2).slice(0, 4)).toEqual(['Nice list (4 calls wrapped):', '  A  1', '  B  1', '  and 2 more'])
  })

  test('a season ends on Christmas Day', () => {
    expect(seasonYear({ y: 2026, m: 11, d: 14 })).toBe(2026)
    expect(seasonYear({ y: 2026, m: 12, d: 25 })).toBe(2026)
    expect(seasonYear({ y: 2026, m: 12, d: 26 })).toBe(2027)
    expect(seasonYear({ y: 2027, m: 1, d: 3 })).toBe(2027)
  })

  test("another year's count, or one it can't read, is none", () => {
    expect(seasonOf({ year: 2026, presents: 12 }, 2026)).toEqual({ year: 2026, presents: 12 })
    expect(seasonOf({ year: 2025, presents: 12 }, 2026)).toEqual({ year: 2026, presents: 0 })
    expect(seasonOf('lots', 2026)).toEqual({ year: 2026, presents: 0 })
    expect(seasonOf({ year: 2026, presents: -3 }, 2026)).toEqual({ year: 2026, presents: 0 })
    expect(seasonOf(undefined, 2026)).toEqual({ year: 2026, presents: 0 })
  })

  test('the status line adds the season once it holds more than the session', () => {
    const t = addTurn(EMPTY_TALLY, 0)
    expect(statusText(t, 'unicode', 1)).toBe('❄ 1 present')
    expect(statusText(t, 'unicode', 1_204)).toBe('❄ 1 present; 1,204 this season')
    expect(thousands(1_234_567)).toBe('1,234,567')
    expect(seasonLine({ year: 2026, presents: 1 })).toBe('This season (to Christmas 2026): 1 present.')
  })
})

type Heard = {
  status: (string | undefined)[]
  opened: unknown[]
  blits: { key: string; cells: string }[]
  /** Once set, blits are refused as the engine refuses an unmounted Raster's. */
  unmounted: boolean
  refused: number
  clock: ReturnType<typeof mock.clock>
  /** Lets the tool call in flight finish. */
  finish: () => void
  /** Settles once a tool call has reached the engine. */
  reached: () => Promise<void>
}

/**
 * The engine beneath the plugin. Its tool calls wait until `finish`, so a
 * test can look at the workshop while one is in flight.
 */
const world = async ($: Engine, on: On, store: Record<string, unknown> = {}): Promise<Heard> => {
  let finish = () => {}
  let reached = () => {}
  let isReached = new Promise<void>(resolve => (reached = resolve))
  const heard: Heard = {
    status: [],
    opened: [],
    blits: [],
    unmounted: false,
    refused: 0,
    clock: mock.clock(on, { now: NOV_14 }),
    finish: () => finish(),
    reached: () => isReached,
  }
  mock.store(on, store)
  on('ui.blit', (_, e) => {
    if (heard.unmounted) {
      heard.refused++
      return { value: { deny: 'not mounted' } }
    }
    if ('cells' in e) {
      heard.blits.push({ key: e.key, cells: e.cells })
    }
    return { value: {} }
  })
  on('config.list', () => ({ value: [{ key: 'theme', value: 'dark' } as unknown as ConfigRow] }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', (_, e) => {
    heard.status.push(e.text)
    return { value: undefined }
  })
  on('ui.open', (_, e) => {
    heard.opened.push(e)
    return { value: { isPlaced: true as const } }
  })
  on('ui.close', () => ({ value: undefined }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', async () => {
    const done = new Promise<void>(resolve => (finish = resolve))
    reached()
    await done
    isReached = new Promise<void>(resolve => (reached = resolve))
    return { result: 'ok', text: 'ok' }
  })
  on('command.register', () => ({ value: { command: 'santa' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  return heard
}

const santa = ($: Engine, args = '') =>
  $.command.run({ command: 'santa', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } })

const turn = ($: Engine, turnId: string) =>
  $.turn.complete({ turnId, answer: 'done', durationMs: 4_000, isAborted: false, reason: 'answer' })

const PANE = (bodyColumns = 64) =>
  ({
    plugin: PLUGIN,
    component: 'Pane',
    requestId: 'workshop',
    props: {
      title: 'Workshop',
      isFocused: false,
      bodyColumns,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
  }) as const

describe('the workshop pane', () => {
  test('/santa workshop opens it', async ($, on) => {
    const heard = await world($, on)
    expect((await santa($, 'workshop')).text).toBe('The workshop is open. Esc or ctrl+x x closes it.')
    expect(heard.opened).toEqual([expect.objectContaining({ id: 'workshop', title: 'Workshop', closeOnEscape: true })])
  })

  test('opens, animates a bench for a call in flight, and closes cleanly', async ($, on) => {
    const heard = await world($, on)
    const call = $.tool.call({ tool: 'Bash', command: 'sleep 5' })
    await heard.reached()

    const ui = await $.ui.mount({ ...PANE(), surface: 'terminal' })
    expect(await ui.find({ type: 'Raster' })).toBeDefined()
    const named = await ui.find({ type: 'Text', text: /At the benches: Bash/ })
    expect(named).toBeDefined()

    // The elf works: blits, and the frames differ.
    await heard.clock.advance(1_000)
    const shop = heard.blits.filter(b => b.key === 'shop')
    expect(shop.length).toBeGreaterThanOrEqual(9)
    expect(new Set(shop.map(b => b.cells)).size).toBeGreaterThan(1)

    // The call ends: the bench empties and the picture holds still.
    heard.finish()
    await call
    await ui.redraw(PANE().props)
    expect(await ui.find({ type: 'Text', text: /benches are quiet/ })).toBeDefined()
    const after = heard.blits.length
    await heard.clock.advance(5_000)
    expect(heard.blits.length).toBe(after)
    await ui.unmount()
  })

  test('once the pane is gone while a call runs, its timer stops', async ($, on) => {
    const heard = await world($, on)
    const call = $.tool.call({ tool: 'Bash', command: 'sleep 5' })
    await heard.reached()
    const ui = await $.ui.mount({ ...PANE(), surface: 'terminal' })
    await heard.clock.advance(500)
    expect(heard.blits.length).toBeGreaterThan(0)

    // Closed, or another tab shown: the engine refuses the next blit.
    await ui.unmount()
    heard.unmounted = true
    await heard.clock.advance(5_000)
    const gone = heard.blits.length
    await heard.clock.advance(5_000)
    expect(heard.blits.length).toBe(gone)
    expect(heard.refused).toBe(1)

    heard.finish()
    await call
  })

  test('motion off draws the bench but never ticks', { options: { motion: 'off' } }, async ($, on) => {
    const heard = await world($, on)
    const call = $.tool.call({ tool: 'Read', file_path: '/a' })
    await heard.reached()
    const ui = await $.ui.mount({ ...PANE(), surface: 'terminal' })
    await heard.clock.advance(5_000)
    expect(heard.blits.length).toBe(0)
    heard.finish()
    await call
    await ui.unmount()
  })

  test('other surfaces get the picture as one Svg, and the lists', async ($, on) => {
    const heard = await world($, on)
    const call = $.tool.call({ tool: 'Bash', command: 'ls' })
    await heard.reached()
    heard.finish()
    await call
    for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...PANE(50), surface })
      expect(await ui.find({ type: 'Svg' })).toBeDefined()
      const drawn = JSON.stringify(await ui.drawn())
      expect(drawn).toContain('NORTH POLE')
      expect(drawn).toContain('Nice list (1 call wrapped):')
      expect(drawn).toContain('This season (to Christmas 2026): 0 presents.')
      await ui.unmount()
    }
  })

  test('a narrow pane keeps its lists and drops the picture', async ($, on) => {
    await world($, on)
    const ui = await $.ui.mount({ ...PANE(20), surface: 'terminal' })
    expect(await ui.find({ type: 'Raster' })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /Nice list/ })).toBeDefined()
    await ui.unmount()
  })

  test('/santa off puts the workshop away too', async ($, on) => {
    await world($, on)
    await santa($, 'off')
    expect((await santa($, 'workshop')).text).toContain('put away')
    const ui = await $.ui.mount({ ...PANE(), surface: 'terminal' })
    expect(await ui.find({ type: 'Text', text: /put away for this session/ })).toBeDefined()
    expect(await ui.find({ type: 'Raster' })).toBeUndefined()
    await ui.unmount()
  })
})

describe('/santa list and the season', () => {
  test('/santa list says who is nice and who is naughty', async ($, on) => {
    const heard = await world($, on)
    for (const tool of ['Bash', 'Read', 'Bash'] as const) {
      const call = $.tool.call({ tool, command: 'ls', file_path: '/a' } as never)
      await heard.reached()
      heard.finish()
      await call
    }
    const listed = (await santa($, 'list')).text
    expect(listed).toContain('Nice list (3 calls wrapped):\n  Bash  2\n  Read  1')
    expect(listed).toContain('Naughty list: nobody.')
  })

  test('the season keeps counting across sessions', async ($, on) => {
    const heard = await world($, on, { season: { year: 2026, presents: 1_203 } })
    await turn($, 't1')
    expect(heard.status.at(-1)).toBe('❄ 1 present; 1,204 this season')
    expect((await santa($)).text).toContain('This season (to Christmas 2026): 1,204 presents.')
  })

  test("last season's count starts over", async ($, on) => {
    const heard = await world($, on, { season: { year: 2025, presents: 900 } })
    await turn($, 't1')
    expect(heard.status.at(-1)).toBe('❄ 1 present')
    expect((await santa($, 'list')).text).toContain('This season (to Christmas 2026): 1 present.')
  })
})
