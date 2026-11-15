import { describe, expect, test } from 'claude-code/testing'

import { base64, encodeCells, newGrid, put, runs } from '../hooks/grid'
import { blend, colourOf, DEFAULT_COLOUR, hex, paletteFor, type Look } from '../hooks/look'
import { advanceScene, compose, isSolid, layoutFor, newScene, SCENE_ROWS, type Scene } from '../hooks/scene'
import { isQuiet, MAX_DEPTH } from '../hooks/snow'

const DARK: Look = { palette: 'dark', colour: 'full', charset: 'unicode' }

const sceneOf = (cols = 80, look = DARK, intensity: 'steady' | 'still' | 'blizzard' = 'steady'): Scene => {
  const layout = layoutFor(cols, 20, 'scene')
  if (layout.kind !== 'scene') {
    throw new Error('no scene')
  }
  return newScene(layout, look, intensity, 42)
}

const glyphAt = (scene: Scene, x: number, y: number) => {
  const g = compose(scene)
  return String.fromCharCode(g.glyph[y * g.cols + x]!)
}

const run = (scene: Scene, ms: number, spawning: boolean) => {
  for (let t = 0; t < ms; t += 100) {
    advanceScene(scene, 100, spawning)
  }
}

describe('cells', () => {
  test('base64 pads like everyone else', () => {
    const bytes = (s: string) => new Uint8Array([...s].map(c => c.charCodeAt(0)))
    expect(base64(bytes(''))).toBe('')
    expect(base64(bytes('f'))).toBe('Zg==')
    expect(base64(bytes('fo'))).toBe('Zm8=')
    expect(base64(bytes('foo'))).toBe('Zm9v')
    expect(base64(bytes('foob'))).toBe('Zm9vYg==')
  })

  test('a cell packs as little-endian code point, foreground, background', () => {
    const g = newGrid(1, 1)
    put(g, 0, 0, 0x41, 0xff8800)
    const want = new Uint8Array([0x41, 0, 0, 0, 0x00, 0x88, 0xff, 0, 0, 0, 0, 0x01])
    expect(encodeCells(g)).toBe(base64(want))
  })

  test('runs split a row where the colours change, spaces joining the run they are in', () => {
    const g = newGrid(5, 1)
    put(g, 0, 0, 0x41, 0xff0000)
    put(g, 2, 0, 0x42, 0xff0000)
    put(g, 3, 0, 0x43, 0x00ff00)
    expect(runs(g)).toEqual([
      [
        { text: 'A B', fg: 0xff0000, bg: DEFAULT_COLOUR },
        { text: 'C ', fg: 0x00ff00, bg: DEFAULT_COLOUR },
      ],
    ])
  })
})

describe('colour', () => {
  test('letters paint the palette; spaces and mono paint the terminal own', () => {
    expect(colourOf('r', DARK)).toBe(0xe63946)
    expect(colourOf('r', { ...DARK, palette: 'light' })).toBe(0xc1121f)
    expect(colourOf(' ', DARK)).toBe(DEFAULT_COLOUR)
    expect(colourOf('r', { ...DARK, colour: 'mono' })).toBe(DEFAULT_COLOUR)
    expect(colourOf('r', { ...DARK, colour: 'soft' })).toBe(blend(0xe63946, 0x000000, 0.4))
    expect(hex(0x1f8a3a)).toBe('#1f8a3a')
    expect(hex(DEFAULT_COLOUR)).toBeUndefined()
  })

  test('auto follows the theme, and an option wins', () => {
    expect(paletteFor('auto', 'light-daltonized')).toBe('light')
    expect(paletteFor('auto', 'dark-ansi')).toBe('dark')
    expect(paletteFor('auto', undefined)).toBe('dark')
    expect(paletteFor('light', 'dark')).toBe('light')
  })
})

describe('layout', () => {
  test('the scene, the strip, or nothing, by the room there is', () => {
    expect(layoutFor(120, 20, 'scene')).toEqual({ kind: 'scene', cols: 120, rows: SCENE_ROWS })
    expect(layoutFor(45, 20, 'scene')).toEqual({ kind: 'strip', cols: 45, rows: 1 })
    expect(layoutFor(120, 5, 'scene')).toEqual({ kind: 'strip', cols: 120, rows: 1 })
    expect(layoutFor(120, 20, 'strip')).toEqual({ kind: 'strip', cols: 120, rows: 1 })
    expect(layoutFor(25, 20, 'scene')).toEqual({ kind: 'none' })
    expect(layoutFor(120, 20, 'off')).toEqual({ kind: 'none' })
  })
})

describe('the scene', () => {
  test('the tree stands bottom-left on snowy ground', () => {
    const s = sceneOf()
    expect(glyphAt(s, 5, 0)).toBe('*') // the star
    expect([4, 5, 6].map(x => glyphAt(s, x, 5)).join('')).toBe('|_|')
    expect(glyphAt(s, 30, SCENE_ROWS - 1)).toBe('▁')
    expect(glyphAt(sceneOf(80, { ...DARK, charset: 'ascii' }), 30, SCENE_ROWS - 1)).toBe('.')
  })

  test('the lights change as the scene runs', () => {
    const s = sceneOf()
    const at = () => compose(s).fg[2 * 80 + 4]
    const first = at()
    run(s, 600, false)
    expect(at()).not.toBe(first)
  })

  test('snow piles up while it falls, and goes quiet once it stops', () => {
    const s = sceneOf()
    run(s, 60_000, true)
    expect(s.snow.flakes.length).toBeGreaterThan(0)
    expect(Math.max(...s.snow.depth)).toBe(MAX_DEPTH)
    run(s, 30_000, false)
    expect(isQuiet(s.snow)).toBe(true)
  })

  test('a flake lands on the tree and rests above it', () => {
    const s = sceneOf()
    expect(isSolid(s, 3, 2)).toBe(true)
    expect(isSolid(s, 3, 1)).toBe(false)
    s.snow.flakes.push({ x: 3.5, y: 1.5, speed: 1, phase: 0, size: 0 })
    run(s, 700, false)
    expect(s.snow.perched.has(1 * 80 + 3)).toBe(true)
    expect(glyphAt(s, 3, 1)).toBe('·')
  })

  test('the same seed makes the same storm', () => {
    const a = sceneOf()
    const b = sceneOf()
    run(a, 5_000, true)
    run(b, 5_000, true)
    expect(encodeCells(compose(a))).toBe(encodeCells(compose(b)))
  })

  test('still snow hangs in the air and needs no timer', () => {
    const s = sceneOf(80, DARK, 'still')
    expect(s.snow.flakes.length).toBeGreaterThan(0)
    expect(isQuiet(s.snow)).toBe(true)
  })

  test('the strip blows flakes past the little tree, then empties', () => {
    const layout = layoutFor(40, 20, 'scene')
    if (layout.kind !== 'strip') {
      throw new Error('no strip')
    }
    const s = newScene(layout, DARK, 'blizzard', 7)
    expect(String.fromCharCode(compose(s).glyph[0]!)).toBe('▲')
    run(s, 5_000, true)
    expect(s.snow.flakes.length).toBeGreaterThan(0)
    run(s, 20_000, false)
    expect(isQuiet(s.snow)).toBe(true)
  })
})
