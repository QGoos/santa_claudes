// The band above the prompt: its layout for the room it has, and each frame
// of the scene composed into a grid: snow, the tree, the present pile, the
// stocking and its coal, and the reindeer team flying past.

import { sprites, type Sprite } from './art.gen'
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

/** What the scene shows besides snow: from the session's state. */
export type World = {
  readonly pile: readonly number[]
  readonly coal: number
  /** Reindeer in the team, 1 to MAX_REINDEER. */
  readonly reindeer: number
}

export const EMPTY_WORLD: World = { pile: [], coal: 0, reindeer: 1 }

/** A sprite where the scene put it. */
export type Placed = { readonly sprite: Sprite; readonly x: number; readonly top: number }

/** The team in flight. `lastLap` is set once the turn ends: the team finishes that lap and lands. */
export type Team = { startMs: number; lastLap: number | null }

export type Scene = {
  readonly layout: Extract<Layout, { kind: 'scene' | 'strip' }>
  readonly look: Look
  readonly snow: Snow
  /** Time the scene has run, for the lights, the gallop and the team's flight. */
  elapsedMs: number
  world: World
  pile: Placed[]
  team: Team | null
}

const TREE = sprites.tree
const TREE_X = 1
const PRESENTS = [sprites['present-a'], sprites['present-b'], sprites['present-c']] as const
const STOCKING = sprites.stocking
const COAL = sprites.coal
const REINDEER = sprites.reindeer
const SLEIGH = sprites.sleigh

/** The pile holds this many at most, and fewer when the band is narrow. */
export const PILE_MAX = 10
const PILE_X = TREE_X + TREE.w + 1
/** Room kept at the right for the stocking and its coal. */
const STOCKING_ROOM = STOCKING.w + 2

/** Columns a second the team flies. */
export const TEAM_SPEED = 9
export const MAX_REINDEER = 8
const TEAM_GAP = 1
const TEAM_TOP = 0

export function newScene(layout: Scene['layout'], look: Look, intensity: Intensity, seed: number): Scene {
  const kind = layout.kind === 'scene' ? 'fall' : 'drift'
  return {
    layout,
    look,
    snow: newSnow(kind, layout.cols, layout.rows - (kind === 'fall' ? 1 : 0), intensity, seed),
    elapsedMs: 0,
    world: EMPTY_WORLD,
    pile: [],
    team: null,
  }
}

/** The presents for `seeds`, left to right beside the tree, as many as fit. */
export function placePile(seeds: readonly number[], cols: number, rows = SCENE_ROWS): Placed[] {
  const placed: Placed[] = []
  const limit = cols - STOCKING_ROOM
  let x = PILE_X
  for (const seed of seeds.slice(0, PILE_MAX)) {
    const sprite = PRESENTS[seed % PRESENTS.length]!
    if (x + sprite.w > limit) {
      break
    }
    placed.push({ sprite, x, top: rows - 1 - sprite.h })
    x += sprite.w + 1
  }
  return placed
}

/** Whether a pile of `seeds` fits a band `cols` wide. */
export function pileFits(seeds: readonly number[], cols: number): boolean {
  return seeds.length <= PILE_MAX && placePile(seeds, cols).length === seeds.length
}

/** Hands the scene what the session holds now. */
export function setWorld(scene: Scene, world: World): void {
  scene.world = world
  scene.pile = scene.layout.kind === 'scene' ? placePile(world.pile, scene.layout.cols) : []
}

/** Whether a falling flake lands on the cell: the tree or a present. */
export function isSolid(scene: Scene, x: number, y: number): boolean {
  const top = scene.layout.rows - 1 - TREE.h
  if (covers(TREE, 0, x - TREE_X, y - top, scene.look)) {
    return true
  }
  return scene.pile.some(p => covers(p.sprite, 0, x - p.x, y - p.top, scene.look))
}

export function teamWidth(reindeer: number): number {
  return reindeer * (REINDEER.w + TEAM_GAP) + SLEIGH.w
}

function teamOffset(scene: Scene, team: Team): number {
  return ((scene.elapsedMs - team.startMs) * TEAM_SPEED) / 1000
}

function lapLength(scene: Scene): number {
  return scene.layout.cols + teamWidth(scene.world.reindeer)
}

/** Which lap the team is on. */
export function teamLap(scene: Scene): number {
  return scene.team ? Math.floor(teamOffset(scene, scene.team) / lapLength(scene)) : 0
}

/** The team's left edge now, or null when it isn't flying. */
export function teamX(scene: Scene): number | null {
  if (!scene.team) {
    return null
  }
  return Math.round(scene.layout.cols - (teamOffset(scene, scene.team) % lapLength(scene)))
}

/** A turn began: the team takes off from the right, or keeps flying. */
export function launchTeam(scene: Scene): void {
  if (scene.layout.kind !== 'scene') {
    return
  }
  if (scene.team) {
    scene.team.lastLap = null
  } else {
    scene.team = { startMs: scene.elapsedMs, lastLap: null }
  }
}

/** The turn ended: the team finishes the lap it's on, then lands. */
export function landTeam(scene: Scene): void {
  if (scene.team && scene.team.lastLap === null) {
    scene.team.lastLap = teamLap(scene)
  }
}

/** Puts the team in the sky at `x` (for a surface that draws one still frame). */
export function placeTeamAt(scene: Scene, x: number): void {
  if (scene.layout.kind === 'scene') {
    scene.team = { startMs: scene.elapsedMs - ((scene.layout.cols - x) * 1000) / TEAM_SPEED, lastLap: null }
  }
}

/** Moves the scene on by `ms`. */
export function advanceScene(scene: Scene, ms: number, spawning: boolean, pace = 1): void {
  scene.elapsedMs += ms * pace
  stepSnow(scene.snow, ms, spawning, (x, y) => isSolid(scene, x, y), pace)
  if (scene.team && scene.team.lastLap !== null && teamLap(scene) > scene.team.lastLap) {
    scene.team = null
  }
}

const FLAKES = { unicode: [0xb7, 0x2022, 0x2a], ascii: [0x2e, 0x2a, 0x2a] } as const
const PERCHED = { unicode: 0xb7, ascii: 0x2e } as const
/** Ground by depth: bare, then deeper snow. */
const GROUND = { unicode: [0x5f, 0x2581, 0x2582, 0x2583], ascii: [0x5f, 0x2e, 0x2d, 0x3d] } as const
const STRIP_TREE = { unicode: 0x25b2, ascii: 0x5e } as const
const REIN = 0x2d

function frameOf(elapsedMs: number, sprite: Sprite): number {
  return sprite.fps > 0 ? Math.floor((elapsedMs * sprite.fps) / 1000) % sprite.frames.length : 0
}

function text(g: Grid, x: number, y: number, s: string, fg: number): void {
  for (let i = 0; i < s.length; i++) {
    put(g, x + i, y, s.charCodeAt(i), fg)
  }
}

/** The scene as it stands, as a grid of cells. */
export function compose(scene: Scene): Grid {
  const { layout, look, snow, world } = scene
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
  stamp(g, TREE, frameOf(scene.elapsedMs, TREE), TREE_X, layout.rows - 1 - TREE.h, look)
  for (const p of scene.pile) {
    stamp(g, p.sprite, 0, p.x, p.top, look)
  }

  if (world.coal > 0) {
    const x = layout.cols - STOCKING.w - 1
    stamp(g, STOCKING, 0, x, 1, look)
    stamp(g, COAL, 0, x, layout.rows - 2, look)
    if (world.coal > 1) {
      text(g, x + COAL.w, layout.rows - 2, `x${world.coal}`, colourOf('k', look))
    }
  }

  const tx = teamX(scene)
  if (tx !== null) {
    const step = REINDEER.w + TEAM_GAP
    const gallop = frameOf(scene.elapsedMs, REINDEER)
    for (let i = 0; i < world.reindeer; i++) {
      stamp(g, REINDEER, gallop, tx + i * step, TEAM_TOP, look, true)
      put(g, tx + i * step + REINDEER.w, TEAM_TOP + 1, REIN, colourOf('b', look))
    }
    stamp(g, SLEIGH, 0, tx + world.reindeer * step, TEAM_TOP, look, true)
  }

  const ground = layout.rows - 1
  for (let x = 0; x < layout.cols; x++) {
    const depth = snow.depth[x] ?? 0
    put(g, x, ground, GROUND[look.charset][depth] ?? 0x5f, depth === 0 ? colourOf('k', look) : snowColour)
  }
  return g
}
