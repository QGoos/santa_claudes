import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'
import type { ConfigRow, On } from 'claude-code'

const PLUGIN = 'santa-claudes'
const NOV_14 = new Date(2026, 10, 14, 12).getTime()
const JUL_1 = new Date(2026, 6, 1, 12).getTime()

const props = (over: Partial<{ isWorking: boolean; isCollapsed: boolean; hasSurvey: boolean; bodyColumns: number }> = {}) => ({
  hasSurvey: false,
  isCollapsed: false,
  isWorking: true,
  maxRows: 20,
  bodyColumns: 80,
  scroll: { offset: 0, bodyRows: 20 },
  view: {},
  ...over,
})

const band = (over: Parameters<typeof props>[0] = {}) =>
  ({ plugin: PLUGIN, component: 'AbovePrompt', requestId: 'band', props: props(over) }) as const

type World = { clock: MockClock; blits: () => number }

/** The engine beneath the plugin: a clock, the theme, and a count of blits. */
const world = (on: On, now = NOV_14, theme = 'dark'): World => {
  const clock = mock.clock(on, { now })
  let blits = 0
  on('ui.blit', () => {
    blits++
    return { value: {} }
  })
  on('config.list', () => ({ value: [{ key: 'theme', value: theme } as unknown as ConfigRow] }))
  return { clock, blits: () => blits }
}

const raster = async (ui: { find: (q: { type: string }) => Promise<{ props: Record<string, unknown> } | undefined> }) =>
  (await ui.find({ type: 'Raster' }))?.props

describe('on the terminal', () => {
  test('the scene is a Raster the width of the band, repainted while Claude works', async ($, on) => {
    const w = world(on)
    const ui = await $.ui.mount({ ...band(), surface: 'terminal' })
    expect(await raster(ui)).toMatchObject({ key: 'scene', columns: 80, rows: 7 })
    await w.clock.advance(1_000)
    expect(w.blits()).toBeGreaterThanOrEqual(9)
    await ui.unmount()
  })

  test('the timer stops once a turn ends and the snow has landed', async ($, on) => {
    const w = world(on)
    const ui = await $.ui.mount({ ...band(), surface: 'terminal' })
    await w.clock.advance(2_000)
    await ui.redraw(props({ isWorking: false }))
    const atTurnEnd = w.blits()
    await w.clock.advance(30_000)
    const settled = w.blits()
    expect(settled).toBeGreaterThan(atTurnEnd) // it snowed on a little after the turn
    await w.clock.advance(60_000)
    expect(w.blits()).toBe(settled)

    await ui.redraw(props({ isWorking: true }))
    await w.clock.advance(1_000)
    expect(w.blits()).toBeGreaterThan(settled) // and starts again with the next turn
    await ui.unmount()
  })

  test('an idle band draws its picture and runs no timer', async ($, on) => {
    const w = world(on)
    const ui = await $.ui.mount({ ...band({ isWorking: false }), surface: 'terminal' })
    expect(await raster(ui)).toMatchObject({ rows: 7 })
    await w.clock.advance(10_000)
    expect(w.blits()).toBe(0)
    await ui.unmount()
  })

  test('a collapsed band runs no timer', async ($, on) => {
    const w = world(on)
    const ui = await $.ui.mount({ ...band({ isCollapsed: true }), surface: 'terminal' })
    await w.clock.advance(5_000)
    expect(w.blits()).toBe(0)
    await ui.unmount()
  })

  test('motion off draws still frames only', { options: { motion: 'off' } }, async ($, on) => {
    const w = world(on)
    const ui = await $.ui.mount({ ...band(), surface: 'terminal' })
    expect(await raster(ui)).toMatchObject({ rows: 7 })
    await w.clock.advance(5_000)
    expect(w.blits()).toBe(0)
    await ui.unmount()
  })

  test('calm ticks slower', { options: { motion: 'calm' } }, async ($, on) => {
    const w = world(on)
    const ui = await $.ui.mount({ ...band(), surface: 'terminal' })
    await w.clock.advance(1_000)
    expect(w.blits()).toBe(4)
    await ui.unmount()
  })

  test('a narrow band gets the strip, a very narrow one nothing', async ($, on) => {
    world(on)
    const strip = await $.ui.mount({ ...band({ bodyColumns: 40 }), surface: 'terminal' })
    expect(await raster(strip)).toMatchObject({ columns: 40, rows: 1 })
    await strip.unmount()

    const none = await $.ui.mount({ ...band({ bodyColumns: 20 }), surface: 'terminal' })
    expect(await none.keepsBeneath()).toBe(true)
    await none.unmount()
  })
})

describe('the band steps aside', () => {
  test('for a survey', async ($, on) => {
    world(on)
    const ui = await $.ui.mount({ ...band({ hasSurvey: true }), surface: 'terminal' })
    expect(await ui.keepsBeneath()).toBe(true)
    await ui.unmount()
  })

  test('when the band option is off', { options: { band: 'off' } }, async ($, on) => {
    world(on)
    const ui = await $.ui.mount({ ...band(), surface: 'terminal' })
    expect(await ui.keepsBeneath()).toBe(true)
    await ui.unmount()
  })

  test('out of season', { options: { season: 'december' } }, async ($, on) => {
    world(on, JUL_1)
    const ui = await $.ui.mount({ ...band(), surface: 'terminal' })
    expect(await ui.keepsBeneath()).toBe(true)
    await ui.unmount()
  })
})

describe('on the desktop', () => {
  test('the scene is one coloured picture, with no timer, on every app', async ($, on) => {
    const w = world(on)
    for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...band(), surface })
      const svg = await ui.find({ type: 'Svg' })
      expect(svg).toBeDefined()
      const drawn = JSON.stringify(await ui.drawn())
      expect(drawn).toContain('|_|')
      expect(drawn).toContain('#2dc653') // the tree's green on a dark theme
      expect(await ui.find({ type: 'Raster' })).toBeUndefined()
      await ui.unmount()
    }
    await w.clock.advance(5_000)
    expect(w.blits()).toBe(0)
  })

  test('auto follows a light theme', async ($, on) => {
    world(on, NOV_14, 'light')
    const ui = await $.ui.mount({ ...band(), surface: 'desktop' })
    expect(JSON.stringify(await ui.drawn())).toContain('#1f8a3a')
    await ui.unmount()
  })
})
