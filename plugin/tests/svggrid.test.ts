import { describe, expect, test } from 'claude-code/testing'

import { newGrid, put } from '../hooks/grid'
import { DEFAULT_COLOUR, type Look } from '../hooks/look'
import { CELL_H, CELL_W, gridSvg } from '../hooks/svggrid'

const DARK: Look = { palette: 'dark', colour: 'full', charset: 'unicode' }

const write = (g: ReturnType<typeof newGrid>, x: number, y: number, s: string, fg = DEFAULT_COLOUR, bg?: number) => {
  for (let i = 0; i < s.length; i++) {
    put(g, x + i, y, s.charCodeAt(i), fg, bg)
  }
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.01

const attr = (tag: string, name: string) => Number(new RegExp(`${name}="([\\d.]+)"`).exec(tag)?.[1])

describe('a grid as a picture', () => {
  test('is the grid’s size, a cell to every column and row', () => {
    const svg = gridSvg(newGrid(10, 3), DARK)
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(near(attr(svg, 'width'), 10 * CELL_W)).toBe(true)
    expect(near(attr(svg, 'height'), 3 * CELL_H)).toBe(true)
    expect(svg.includes('<text')).toBe(false) // nothing drawn on blank cells
  })

  test('every stretch of glyphs starts on its own column, held to its cells', () => {
    const g = newGrid(30, 2)
    write(g, 2, 0, '/o\\', 0x2dc653)
    write(g, 12, 1, 'NORTH POLE')
    const texts = gridSvg(g, DARK).match(/<text[^>]*>[^<]*<\/text>/g) ?? []
    expect(texts.length).toBe(2)
    const [tree, sign] = texts as [string, string]
    expect(near(attr(tree, 'x'), 2 * CELL_W)).toBe(true)
    expect(near(attr(tree, 'textLength'), 3 * CELL_W)).toBe(true)
    expect(tree).toContain('fill="#2dc653"')
    expect(near(attr(sign, 'x'), 12 * CELL_W)).toBe(true)
    expect(attr(sign, 'y')).toBeGreaterThan(CELL_H) // the second row
    expect(sign).toContain('>NORTH POLE<') // one inner space stays in its stretch
    expect(sign).toContain('fill="#d4d4d4"') // the art's own colour: the theme's text
  })

  test('two spaces start a new stretch at its own column', () => {
    const g = newGrid(20, 1)
    write(g, 0, 0, 'Y Y   Y Y')
    const xs = [...gridSvg(g, DARK).matchAll(/<text x="([\d.]+)"/g)].map(m => Number(m[1]))
    expect(xs.map(x => Math.round(x / CELL_W))).toEqual([0, 6])
  })

  test('a background is a rect exactly under its cells, never a padded chip', () => {
    const g = newGrid(20, 2)
    write(g, 4, 1, '[==]', 0xffffff, 0xd62828)
    const svg = gridSvg(g, DARK)
    const rect = /<rect[^>]*>/.exec(svg)?.[0] ?? ''
    expect(near(attr(rect, 'x'), 4 * CELL_W)).toBe(true)
    expect(near(attr(rect, 'y'), CELL_H)).toBe(true)
    expect(near(attr(rect, 'width'), 4 * CELL_W)).toBe(true)
    expect(near(attr(rect, 'height'), CELL_H)).toBe(true)
    expect(rect).toContain('fill="#d62828"')
  })

  test('a light palette writes dark text, and markup characters are escaped', () => {
    const g = newGrid(10, 1)
    write(g, 0, 0, '<&>')
    const svg = gridSvg(g, { ...DARK, palette: 'light' })
    expect(svg).toContain('>&lt;&amp;&gt;<')
    expect(svg).toContain('fill="#2b2b2b"')
  })
})
