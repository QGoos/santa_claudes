// A grid of cells (glyph, foreground, background): what a scene is composed
// into, then packed for a terminal Raster or split into coloured Text runs.

import type { Sprite } from './art.gen'
import { colourOf, DEFAULT_COLOUR, type Look } from './look'

export type Grid = {
  readonly cols: number
  readonly rows: number
  readonly glyph: Uint32Array
  readonly fg: Uint32Array
  readonly bg: Uint32Array
}

const SPACE = 0x20

export function newGrid(cols: number, rows: number): Grid {
  const n = cols * rows
  return {
    cols,
    rows,
    glyph: new Uint32Array(n).fill(SPACE),
    fg: new Uint32Array(n).fill(DEFAULT_COLOUR),
    bg: new Uint32Array(n).fill(DEFAULT_COLOUR),
  }
}

/** Paints one cell; off the grid does nothing. A missing `bg` keeps the cell's. */
export function put(g: Grid, x: number, y: number, glyph: number, fg: number, bg?: number): void {
  if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) {
    return
  }
  const i = y * g.cols + x
  g.glyph[i] = glyph
  g.fg[i] = fg
  if (bg !== undefined) {
    g.bg[i] = bg
  }
}

/** The frame's rows for the look's charset. */
export function frameRows(sprite: Sprite, frame: number, look: Look): readonly string[] {
  const f = sprite.frames[frame % sprite.frames.length]
  if (!f) {
    return []
  }
  return look.charset === 'ascii' && f.ascii ? f.ascii : f.glyphs
}

/**
 * Stamps a sprite's frame with its top-left at (x, top). A cell that is a
 * space with no background is transparent: what's beneath shows. With
 * `opaque`, a row's spaces between its first and last mark are drawn too, so
 * a sprite in front reads as a solid silhouette (a reindeer's legs hide the
 * bow of the present it flies past).
 */
export function stamp(
  g: Grid,
  sprite: Sprite,
  frame: number,
  x: number,
  top: number,
  look: Look,
  opaque = false,
): void {
  const f = sprite.frames[frame % sprite.frames.length]
  if (!f) {
    return
  }
  const rows = frameRows(sprite, frame, look)
  for (let dy = 0; dy < sprite.h; dy++) {
    const glyphs = rows[dy] ?? ''
    const colors = f.colors[dy] ?? ''
    const background = f.background[dy] ?? ''
    const first = opaque ? glyphs.search(/\S/) : -1
    const last = opaque ? glyphs.trimEnd().length - 1 : -1
    for (let dx = 0; dx < sprite.w; dx++) {
      const ch = glyphs.charCodeAt(dx)
      const bgLetter = background[dx] ?? ' '
      if ((Number.isNaN(ch) || ch === SPACE) && bgLetter === ' ') {
        if (first >= 0 && dx > first && dx < last) {
          put(g, x + dx, top + dy, SPACE, DEFAULT_COLOUR, DEFAULT_COLOUR)
        }
        continue
      }
      const bg = bgLetter === ' ' ? undefined : colourOf(bgLetter, look)
      put(g, x + dx, top + dy, Number.isNaN(ch) ? SPACE : ch, colourOf(colors[dx] ?? ' ', look), bg)
    }
  }
}

/** Whether a sprite's frame covers the cell (dx, dy) of its own box. */
export function covers(sprite: Sprite, frame: number, dx: number, dy: number, look: Look): boolean {
  const f = sprite.frames[frame % sprite.frames.length]
  if (!f || dx < 0 || dy < 0 || dx >= sprite.w || dy >= sprite.h) {
    return false
  }
  const ch = frameRows(sprite, frame, look)[dy]?.[dx] ?? ' '
  return ch !== ' ' || (f.background[dy]?.[dx] ?? ' ') !== ' '
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** Standard padded base64. */
export function base64(bytes: Uint8Array): string {
  const out: string[] = []
  let i = 0
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!
    out.push(B64[n >> 18]!, B64[(n >> 12) & 63]!, B64[(n >> 6) & 63]!, B64[n & 63]!)
  }
  const left = bytes.length - i
  if (left === 1) {
    const n = bytes[i]! << 16
    out.push(B64[n >> 18]!, B64[(n >> 12) & 63]!, '==')
  } else if (left === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8)
    out.push(B64[n >> 18]!, B64[(n >> 12) & 63]!, B64[(n >> 6) & 63]!, '=')
  }
  return out.join('')
}

/**
 * The grid as a Raster's `cells`: row-major little-endian u32 triplets
 * `[codePoint, foreground, background]`, base64.
 */
export function encodeCells(g: Grid): string {
  const n = g.cols * g.rows
  const view = new DataView(new ArrayBuffer(n * 12))
  for (let i = 0; i < n; i++) {
    view.setUint32(i * 12, g.glyph[i]!, true)
    view.setUint32(i * 12 + 4, g.fg[i]!, true)
    view.setUint32(i * 12 + 8, g.bg[i]!, true)
  }
  return base64(new Uint8Array(view.buffer))
}

/** A stretch of one row in one colour pair. */
export type Run = { readonly text: string; readonly fg: number; readonly bg: number }

/** Each row split into runs of one colour pair, for surfaces without Raster. */
export function runs(g: Grid): Run[][] {
  const out: Run[][] = []
  for (let y = 0; y < g.rows; y++) {
    const row: Run[] = []
    let text = ''
    let fg = -1
    let bg = -1
    for (let x = 0; x < g.cols; x++) {
      const i = y * g.cols + x
      const ch = String.fromCharCode(g.glyph[i]!)
      // A space's foreground doesn't show, so it joins whatever run it's in.
      const cellFg = ch === ' ' && fg !== -1 ? fg : g.fg[i]!
      if (cellFg !== fg || g.bg[i] !== bg) {
        if (text !== '') {
          row.push({ text, fg, bg })
        }
        text = ''
        fg = cellFg
        bg = g.bg[i]!
      }
      text += ch
    }
    if (text !== '') {
      row.push({ text, fg, bg })
    }
    out.push(row)
  }
  return out
}
