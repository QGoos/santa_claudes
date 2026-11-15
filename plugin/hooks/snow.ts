// The snow: flakes that wobble down, pile up on the ground, perch on what
// they land on and melt. Seeded, so a test (or a redraw) sees the same storm.

export type Intensity = 'blizzard' | 'steady' | 'flurries' | 'still'

export function asIntensity(value: unknown): Intensity {
  return value === 'blizzard' || value === 'flurries' || value === 'still' ? value : 'steady'
}

/** `fall` drops flakes down a scene; `drift` blows them along a one-row strip. */
export type SnowKind = 'fall' | 'drift'

export type Flake = {
  x: number
  y: number
  /** Rows (fall) or columns (drift) a second; 0 for a flake that hangs still. */
  speed: number
  phase: number
  /** 0 small, 1 medium, 2 large. */
  size: number
}

export type Snow = {
  readonly kind: SnowKind
  readonly cols: number
  /** Rows flakes move through: the sky above the ground. */
  readonly rows: number
  readonly intensity: Intensity
  flakes: Flake[]
  /** Settled snow per column, 0 (bare) to MAX_DEPTH. */
  readonly depth: Uint8Array
  /** Flakes resting on something: cell index to milliseconds left. */
  readonly perched: Map<number, number>
  rng: number
  spawnCarry: number
  meltCarry: number
  seconds: number
}

export const MAX_DEPTH = 3

/** New flakes a second, per column. */
const RATE: Readonly<Record<Intensity, number>> = {
  blizzard: 0.12,
  steady: 0.045,
  flurries: 0.015,
  still: 0,
}

/** Settled snow melting while it snows, per column a second; it tops out at MAX_DEPTH. */
const MELT = 0.012

/** mulberry32: a small seeded generator in [0, 1). */
export function random(s: Snow): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0
  let t = s.rng
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function flake(s: Snow, x: number, y: number): Flake {
  const r = random(s)
  const size = r < 0.6 ? 0 : r < 0.88 ? 1 : 2
  const base = s.kind === 'drift' ? 3 : s.intensity === 'blizzard' ? 2.2 : 1.1
  return { x, y, speed: base + random(s) * base * 0.7, phase: random(s) * Math.PI * 2, size }
}

export function newSnow(kind: SnowKind, cols: number, rows: number, intensity: Intensity, seed: number): Snow {
  const s: Snow = {
    kind,
    cols,
    rows,
    intensity,
    flakes: [],
    depth: new Uint8Array(cols).fill(kind === 'fall' ? 1 : 0),
    perched: new Map(),
    rng: seed >>> 0,
    spawnCarry: 0,
    meltCarry: 0,
    seconds: 0,
  }
  if (intensity === 'still') {
    // A snowy picture: a deeper drift and flakes hanging in the air.
    for (let x = 0; x < cols; x++) {
      s.depth[x] = kind === 'fall' ? 1 + Math.floor(random(s) * 2) : 0
    }
    const count = Math.max(1, Math.round(cols * rows * 0.04))
    for (let i = 0; i < count; i++) {
      const f = flake(s, random(s) * cols, random(s) * rows)
      f.speed = 0
      s.flakes.push(f)
    }
  }
  return s
}

/** Whether anything still moves: no timer is needed once it's quiet. */
export function isQuiet(s: Snow): boolean {
  return s.flakes.every(f => f.speed === 0) && s.perched.size === 0
}

/**
 * Moves the snow on by `ms`. `spawning` lets new flakes in; `solid(x, y)`
 * says what a falling flake lands on; `pace` scales every speed.
 */
export function stepSnow(
  s: Snow,
  ms: number,
  spawning: boolean,
  solid: (x: number, y: number) => boolean,
  pace = 1,
): void {
  const dt = (ms / 1000) * pace
  s.seconds += dt

  if (spawning && RATE[s.intensity] > 0) {
    s.spawnCarry += RATE[s.intensity] * (s.kind === 'drift' ? 4 : s.cols) * dt
    while (s.spawnCarry >= 1) {
      s.spawnCarry -= 1
      s.flakes.push(s.kind === 'drift' ? flake(s, s.cols - 1, 0) : flake(s, random(s) * s.cols, 0))
    }
  }

  if (s.kind === 'drift') {
    s.flakes = s.flakes.filter(f => {
      f.x -= f.speed * dt
      return f.speed === 0 || f.x >= 1
    })
    return
  }

  const wind = s.intensity === 'blizzard' ? -1.4 : 0
  const kept: Flake[] = []
  for (const f of s.flakes) {
    if (f.speed === 0) {
      kept.push(f)
      continue
    }
    f.y += f.speed * dt
    f.x += (wind + Math.sin(f.phase + s.seconds * 1.7) * 0.6) * dt
    f.x = ((f.x % s.cols) + s.cols) % s.cols
    const cx = Math.floor(f.x)
    const cy = Math.floor(f.y)
    if (cy >= s.rows) {
      s.depth[cx] = Math.min(MAX_DEPTH, (s.depth[cx] ?? 0) + 1)
      continue
    }
    if (cy >= 0 && solid(cx, cy)) {
      const above = cy - 1
      if (above >= 0 && !solid(cx, above)) {
        s.perched.set(above * s.cols + cx, 5000 + random(s) * 7000)
      }
      continue
    }
    kept.push(f)
  }
  s.flakes = kept

  for (const [cell, left] of s.perched) {
    if (left <= ms) {
      s.perched.delete(cell)
    } else {
      s.perched.set(cell, left - ms)
    }
  }

  s.meltCarry += MELT * s.cols * dt
  while (s.meltCarry >= 1) {
    s.meltCarry -= 1
    const x = Math.floor(random(s) * s.cols)
    if ((s.depth[x] ?? 0) > 1) {
      s.depth[x] = (s.depth[x] ?? 1) - 1
    }
  }
}
