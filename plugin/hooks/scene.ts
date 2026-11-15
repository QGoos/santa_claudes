// The band above the prompt: its layout for the room it has, and each frame
// of the snowy scene composed into a grid.

import { sprites } from './art.gen'
import { covers, newGrid, put, stamp, type Grid } from './grid'
import { colourOf, type Look } from './look'
import { newSnow, stepSnow, type Intensity, type Snow } from './snow'

export type BandOption = 'scene' | 'strip' | 'off'

export function asBand(value: unknown): BandOption {
  return value === 'strip' || value === 'off' ? value : 'scene'
}

export type Layout =
  | { readonly kind: 'scene' | 'strip'; readonly cols: number; readonly rows: number }
  | { readonly kind: 'none' }

/** Six rows of sky and tree, and the ground. */
export const SCENE_ROWS = 7
export const MIN_SCENE_COLS = 50
export const MIN_STRIP_COLS = 30

/** What fits in `cols` by `maxRows`, as the `band` option allows. */
export function layoutFor(cols: number, maxRows: number, band: BandOption): Layout {
  if (band === 'off' || cols < MIN_STRIP_COLS || maxRows < 1) {
    return { kind: 'none' }
  }
  if (band === 'strip' || cols < MIN_SCENE_COLS || maxRows < SCENE_ROWS) {
    return { kind: 'strip', cols, rows: 1 }
  }
  return { kind: 'scene', cols, rows: SCENE_ROWS }
}

export type Scene = {
  readonly layout: Extract<Layout, { kind: 'scene' | 'strip' }>
  readonly look: Look
  readonly snow: Snow
  /** Time the scene has run, for the tree's lights. */
  elapsedMs: number
}

const TREE = sprites.tree
const TREE_X = 1

export function newScene(layout: Scene['layout'], look: Look, intensity: Intensity, seed: number): Scene {
  const kind = layout.kind === 'scene' ? 'fall' : 'drift'
  return { layout, look, snow: newSnow(kind, layout.cols, layout.rows - (kind === 'fall' ? 1 : 0), intensity, seed), elapsedMs: 0 }
}

/** Whether a falling flake lands on the cell: the tree, here. */
export function isSolid(scene: Scene, x: number, y: number): boolean {
  const top = scene.layout.rows - 1 - TREE.h
  return covers(TREE, 0, x - TREE_X, y - top, scene.look)
}

/** Moves the scene on by `ms`. */
export function advanceScene(scene: Scene, ms: number, spawning: boolean, pace = 1): void {
  scene.elapsedMs += ms * pace
  stepSnow(scene.snow, ms, spawning, (x, y) => isSolid(scene, x, y), pace)
}

const FLAKES = { unicode: [0xb7, 0x2022, 0x2a], ascii: [0x2e, 0x2a, 0x2a] } as const
const PERCHED = { unicode: 0xb7, ascii: 0x2e } as const
/** Ground by depth: bare, then deeper snow. */
const GROUND = { unicode: [0x5f, 0x2581, 0x2582, 0x2583], ascii: [0x5f, 0x2e, 0x2d, 0x3d] } as const
const STRIP_TREE = { unicode: 0x25b2, ascii: 0x5e } as const

function frameOf(elapsedMs: number, fps: number, frames: number): number {
  return fps > 0 ? Math.floor((elapsedMs * fps) / 1000) % frames : 0
}

/** The scene as it stands, as a grid of cells. */
export function compose(scene: Scene): Grid {
  const { layout, look, snow } = scene
  const g = newGrid(layout.cols, layout.rows)
  const snowColour = colourOf('s', look)

  for (const f of snow.flakes) {
    put(g, Math.floor(f.x), Math.floor(f.y), FLAKES[look.charset][f.size] ?? 0x2a, snowColour)
  }

  if (layout.kind === 'strip') {
    put(g, 0, 0, STRIP_TREE[look.charset], colourOf('g', look))
    return g
  }

  for (const cell of snow.perched.keys()) {
    put(g, cell % layout.cols, Math.floor(cell / layout.cols), PERCHED[look.charset], snowColour)
  }
  const top = layout.rows - 1 - TREE.h
  stamp(g, TREE, frameOf(scene.elapsedMs, TREE.fps, TREE.frames.length), TREE_X, top, look)

  const ground = layout.rows - 1
  for (let x = 0; x < layout.cols; x++) {
    const depth = snow.depth[x] ?? 0
    put(g, x, ground, GROUND[look.charset][depth] ?? 0x5f, depth === 0 ? colourOf('k', look) : snowColour)
  }
  return g
}
