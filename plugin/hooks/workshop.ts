// The workshop pane's picture: the back wall, and in front of it one bench
// per tool call in flight, its elf hammering or sawing at a toy. When no call
// is in flight the elves are having cocoa.

import type { SantaClaudesBench } from '../types'
import { sprites, type Sprite } from './art.gen'
import { newGrid, put, stamp, type Grid } from './grid'
import { colourOf, type Look } from './look'
import { elfName, hash } from './words'

/** The wall's height; the benches stand in front of it. */
const WALL_ROWS = sprites.workshop.h
/** The wall, four rows of elves, the floor and the elves' names. */
export const SHOP_ROWS = WALL_ROWS + 6
/** The widest picture: the wall's own width. A wider pane shows it at the left. */
export const MAX_SHOP_COLS = sprites.workshop.w
/** Narrower than this, the pane shows its lists alone. */
export const MIN_SHOP_COLS = 24
/** One bench: the elf, the toy and a gap. */
export const SLOT_W = 12

const ELF_TOP = WALL_ROWS
const FLOOR_ROW = WALL_ROWS + 4
const NAME_ROW = WALL_ROWS + 5

/** The picture's width for a pane body `bodyColumns` wide; 0 when none fits. */
export function shopCols(bodyColumns: number): number {
  return bodyColumns < MIN_SHOP_COLS ? 0 : Math.min(bodyColumns, MAX_SHOP_COLS)
}

/** How many benches stand in a picture `cols` wide. */
export function benchRoom(cols: number): number {
  return Math.max(1, Math.floor((cols - 1) / SLOT_W))
}

/** Hammering or sawing, by the call. */
export function elfFor(id: string): Sprite {
  return hash(`${id}|elf`) % 2 === 0 ? sprites.elf : sprites['elf-saw']
}

/** Which of the toys the call's elf is making. */
export function toyFor(id: string): number {
  return hash(`${id}|toy`) % sprites.toy.frames.length
}

/** The frame a sprite shows `elapsedMs` in, offset so elves don't move in step. */
function frameAt(sprite: Sprite, elapsedMs: number, offset = 0): number {
  return Math.floor((elapsedMs * sprite.fps) / 1000) + offset
}

function write(g: Grid, x: number, y: number, text: string, fg: number): void {
  for (let i = 0; i < text.length; i++) {
    put(g, x + i, y, text.charCodeAt(i), fg)
  }
}

/** The picture `cols` wide, `elapsedMs` into its animation. */
export function composeShop(cols: number, look: Look, benches: readonly SantaClaudesBench[], elapsedMs: number): Grid {
  const g = newGrid(cols, SHOP_ROWS)
  stamp(g, sprites.workshop, frameAt(sprites.workshop, elapsedMs), 0, 0, look)
  // A narrower pane cuts the wall short: the beam still ends in its cap.
  const floor = colourOf('b', look)
  put(g, cols - 1, 0, 0x5d /* ] */, floor)

  for (let x = 0; x < cols; x++) {
    put(g, x, FLOOR_ROW, 0x3d /* = */, floor)
  }

  const name = colourOf('s', look)
  if (benches.length === 0) {
    write(g, 1, ELF_TOP + 2, '(-.-) c[_] The elves are having cocoa.', colourOf('w', look))
    return g
  }

  const room = benchRoom(cols)
  benches.slice(0, room).forEach((bench, i) => {
    const x = 1 + i * SLOT_W
    const elf = elfFor(bench.id)
    stamp(g, elf, frameAt(elf, elapsedMs, hash(bench.id) % 2), x, ELF_TOP, look)
    stamp(g, sprites.toy, toyFor(bench.id), x + 6, ELF_TOP + 2, look)
    const label = elfName(bench.id)
    write(g, x + Math.max(0, Math.floor((10 - label.length) / 2)), NAME_ROW, label, name)
  })
  if (benches.length > room) {
    const more = `+${benches.length - room} more`
    write(g, Math.max(0, cols - more.length - 1), ELF_TOP + 1, more, colourOf('w', look))
  }
  return g
}

/** The line under the picture: who is at which bench. */
export function benchLine(benches: readonly SantaClaudesBench[]): string {
  if (benches.length === 0) {
    return 'The benches are quiet.'
  }
  return `At the benches: ${benches.map(b => `${b.tool} (${elfName(b.id)})`).join(', ')}`
}
