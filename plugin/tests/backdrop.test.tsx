import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { ConfigRow, On } from 'claude-code'

import { BACKDROP_ID, backdropAlt, backdropSvg, FLAKES, MAX_SVG } from '../hooks/backdrop'

const PLUGIN = 'santa-claudes'
const NOV_14 = new Date(2026, 10, 14, 12).getTime()

const count = (s: string, needle: string) => s.split(needle).length - 1

describe('the backdrop scene', () => {
  test('fits what the engine draws, at every snow', () => {
    for (const snow of ['blizzard', 'steady', 'flurries', 'still'] as const) {
      for (const motion of ['full', 'calm', 'off'] as const) {
        const svg = backdropSvg({ palette: 'dark', snow, motion, seed: 7 })
        expect(svg.length).toBeLessThan(MAX_SVG)
        expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
        expect(svg.endsWith('</svg>')).toBe(true)
      }
    }
  })

  test('the snow falls, as much as the option says', () => {
    const svg = backdropSvg({ palette: 'light', snow: 'steady', motion: 'full', seed: 7 })
    expect(count(svg, 'attributeName="cy"')).toBe(FLAKES.steady)
    expect(count(backdropSvg({ palette: 'light', snow: 'blizzard', motion: 'full', seed: 7 }), 'attributeName="cy"')).toBe(
      FLAKES.blizzard,
    )
  })

  test('motion off and still snow hang the flakes without a single animation', () => {
    for (const [snow, motion] of [
      ['steady', 'off'],
      ['still', 'full'],
    ] as const) {
      const svg = backdropSvg({ palette: 'dark', snow, motion, seed: 7 })
      expect(svg.includes('<animate')).toBe(false)
      expect(svg.includes('<circle')).toBe(true)
    }
  })

  test('calm falls slower', () => {
    const durations = (svg: string) =>
      [...svg.matchAll(/attributeName="cy"[^>]*dur="([\d.]+)s"/g)].map(m => Number(m[1])).reduce((a, b) => a + b, 0)
    const full = durations(backdropSvg({ palette: 'dark', snow: 'steady', motion: 'full', seed: 7 }))
    const calm = durations(backdropSvg({ palette: 'dark', snow: 'steady', motion: 'calm', seed: 7 }))
    expect(calm).toBeGreaterThan(full * 1.5)
  })

  test('night has the moon and stars; day has neither', () => {
    expect(backdropSvg({ palette: 'dark', snow: 'still', motion: 'off', seed: 7 })).toContain('fill="#fff4d6"')
    expect(backdropSvg({ palette: 'light', snow: 'still', motion: 'off', seed: 7 }).includes('#fff4d6')).toBe(false)
    expect(backdropAlt('dark')).toContain('moon')
  })

  test('the same seed draws the same scene, and no script anywhere', () => {
    const a = backdropSvg({ palette: 'dark', snow: 'steady', motion: 'full', seed: 3 })
    expect(backdropSvg({ palette: 'dark', snow: 'steady', motion: 'full', seed: 3 })).toBe(a)
    expect(backdropSvg({ palette: 'dark', snow: 'steady', motion: 'full', seed: 4 })).not.toBe(a)
    expect(/<script|\son\w+=/i.test(a)).toBe(false)
  })
})

type Heard = { sets: unknown[]; clears: number; played: unknown[]; toasts: string[] }

/** The engine beneath the plugin, answering the theme and the audio. */
const world = async ($: Engine, on: On, now = NOV_14): Promise<Heard> => {
  const heard: Heard = { sets: [], clears: 0, played: [], toasts: [] }
  mock.clock(on, { now })
  mock.store(on)
  on('config.list', () => ({ value: [{ key: 'theme', value: 'dark' } as unknown as ConfigRow] }))
  on('theme.set', (_, e) => {
    heard.sets.push(e)
    return { value: { isDrawn: true as const, requestId: 'backdrop' } }
  })
  on('theme.clear', () => {
    heard.clears++
    return { value: { isDrawn: false as const, reason: 'cleared' } }
  })
  on('audio.play', (_, e) => {
    heard.played.push(e)
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    heard.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.status', () => ({ value: undefined }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('command.register', () => ({ value: { command: 'santa' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // Stands for the engine drawing whatever the plugin leaves.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  return heard
}

const santa = ($: Engine, args = '') =>
  $.command.run({ command: 'santa', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } })

const turn = ($: Engine, durationMs: number) =>
  $.turn.complete({ turnId: `t-${durationMs}`, answer: 'done', durationMs, isAborted: false, reason: 'answer' })

const BACKDROP = (id = BACKDROP_ID, plugin = PLUGIN) =>
  ({
    plugin: PLUGIN,
    component: 'Backdrop',
    requestId: 'backdrop',
    props: { id, plugin, glass: { blur: 18, opacity: 0.62 }, colorScheme: 'dark' },
  }) as const

describe('the backdrop behind the conversation', () => {
  test('is set when the session starts', async ($, on) => {
    const heard = await world($, on)
    expect(heard.sets).toEqual([{ backdrop: { id: 'snow', glass: { blur: 18, opacity: 0.62 }, colorScheme: 'dark' } }])
  })

  test('backdrop off leaves the theme alone, even at /santa off', { options: { backdrop: 'off' } }, async ($, on) => {
    const heard = await world($, on)
    await santa($, 'off')
    await santa($, 'on')
    expect(heard.sets).toEqual([])
    expect(heard.clears).toBe(0)
  })

  test('a light palette says the scene is light', { options: { palette: 'light' } }, async ($, on) => {
    const heard = await world($, on)
    expect(heard.sets).toEqual([expect.objectContaining({ backdrop: expect.objectContaining({ colorScheme: 'light' }) })])
  })

  test('out of season there is none', { options: { season: 'december' } }, async ($, on) => {
    expect((await world($, on)).sets).toEqual([])
  })

  test('/santa off takes it down and /santa on puts it back', async ($, on) => {
    const heard = await world($, on)
    await santa($, 'off')
    expect(heard.clears).toBe(1)
    await santa($, 'off') // already down: nothing else of anyone's is cleared
    expect(heard.clears).toBe(1)
    await santa($, 'on')
    expect(heard.sets.length).toBe(2)
  })

  test('draws the snow as an animated Svg on the desktop and mobile', async ($, on) => {
    await world($, on)
    for (const surface of ['desktop', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...BACKDROP(), surface })
      const svg = await ui.find({ type: 'Svg' })
      expect(svg).toBeDefined()
      expect(JSON.stringify(svg)).toContain('<animate')
      expect(JSON.stringify(svg)).toContain('isInteractive')
      await ui.unmount()
    }
  })

  test("another plugin's backdrop is its own", async ($, on) => {
    await world($, on)
    for (const [id, plugin] of [
      ['lagoon', 'someone-else'],
      ['snow', 'someone-else'],
    ] as const) {
      const ui = await $.ui.mount({ ...BACKDROP(id, plugin), surface: 'desktop' })
      expect(await ui.find({ type: 'Svg' })).toBeUndefined()
      expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
      await ui.unmount()
    }
  })
})

describe('sleigh bells', () => {
  test('ring after a long turn when they are on', { options: { bells: 'on' } }, async ($, on) => {
    const heard = await world($, on)
    await turn($, 4_000)
    await santa($)
    expect(heard.played).toEqual([])
    await turn($, 150_000)
    await santa($) // the bells aren't awaited by the turn: let them start
    expect(heard.played).toEqual([expect.objectContaining({ clip: { asset: 'sounds/bells.wav' } })])
    expect(heard.toasts).toEqual(["The sleigh's back! Delivered presents for 2m 30s."])
  })

  test('stay quiet by default', async ($, on) => {
    const heard = await world($, on)
    await turn($, 150_000)
    await santa($)
    expect(heard.played).toEqual([])
  })
})
