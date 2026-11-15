// The desktop app's backdrop: a winter night drawn as one SVG behind the
// conversation. Snow falls by SMIL animation, which the desktop runs in its
// sandboxed frame, so nothing here ticks: the plugin draws it once.

import type { Intensity } from './snow'

/** The backdrop's id among this plugin's (what `$.theme.set` names). */
export const BACKDROP_ID = 'snow'

/** The scene's own size; the surface scales it to cover the window. */
const W = 1600
const H = 1000
/** The engine draws an Svg's source up to this many characters. */
export const MAX_SVG = 131_072

export type BackdropMotion = 'full' | 'calm' | 'off'

export type BackdropOptions = {
  readonly palette: 'dark' | 'light'
  readonly snow: Intensity
  readonly motion: BackdropMotion
  readonly seed: number
}

/** Flakes in the air, by the `snow` option (`still` hangs them motionless). */
export const FLAKES: Readonly<Record<Intensity, number>> = { blizzard: 220, steady: 130, flurries: 50, still: 90 }

type Scheme = {
  readonly skyTop: string
  readonly skyBottom: string
  readonly farHills: string
  readonly ground: string
  readonly pine: string
  readonly cap: string
  readonly flake: string
  readonly stars: boolean
}

const SCHEMES: Readonly<Record<'dark' | 'light', Scheme>> = {
  dark: {
    skyTop: '#0b1a33',
    skyBottom: '#24466b',
    farHills: '#2f5378',
    ground: '#cfdeeb',
    pine: '#123526',
    cap: '#e6eff7',
    flake: '#ffffff',
    stars: true,
  },
  light: {
    skyTop: '#bcd6ee',
    skyBottom: '#eef5fb',
    farHills: '#d5e4f1',
    ground: '#f7fafd',
    pine: '#2f6b45',
    cap: '#ffffff',
    flake: '#8aa4bf',
    stars: false,
  },
}

/** mulberry32: the same scene from the same seed. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const n = (v: number) => (Math.round(v * 10) / 10).toString()

/** One pine: three tiers, each with snow on its shoulders. */
function pine(x: number, base: number, size: number, s: Scheme): string {
  const tiers: string[] = []
  for (let i = 0; i < 3; i++) {
    const top = base - size * (0.95 - i * 0.22)
    const bottom = base - size * (0.45 - i * 0.2)
    const half = size * (0.22 + i * 0.09)
    tiers.push(`<path d="M${n(x)} ${n(top)}L${n(x + half)} ${n(bottom)}H${n(x - half)}Z" fill="${s.pine}"/>`)
    tiers.push(
      `<path d="M${n(x)} ${n(top)}L${n(x + half * 0.45)} ${n(top + (bottom - top) * 0.45)}H${n(x - half * 0.45)}Z" fill="${s.cap}"/>`,
    )
  }
  const trunk = `<rect x="${n(x - size * 0.04)}" y="${n(base - size * 0.26)}" width="${n(size * 0.08)}" height="${n(size * 0.26)}" fill="#5a3a1e"/>`
  return trunk + tiers.join('')
}

/** The cabin on the hill, its window lit. */
function cabin(x: number, base: number): string {
  return [
    `<rect x="${x}" y="${base - 60}" width="90" height="60" fill="#6f4518"/>`,
    `<path d="M${x - 12} ${base - 58}L${x + 45} ${base - 105}L${x + 102} ${base - 58}Z" fill="#f4f8fc"/>`,
    `<rect x="${x + 18}" y="${base - 42}" width="22" height="20" fill="#ffd166"/>`,
    `<rect x="${x + 56}" y="${base - 38}" width="18" height="38" fill="#3b240f"/>`,
    `<rect x="${x + 62}" y="${base - 118}" width="12" height="30" fill="#495057"/>`,
  ].join('')
}

/** The whole scene as an SVG document. */
export function backdropSvg(o: BackdropOptions): string {
  const s = SCHEMES[o.palette]
  const r = rng(o.seed)
  const moving = o.motion !== 'off' && o.snow !== 'still'
  const slow = o.motion === 'calm' ? 1.8 : 1
  const parts: string[] = []

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">`,
    `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.skyTop}"/><stop offset="1" stop-color="${s.skyBottom}"/></linearGradient></defs>`,
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>`,
  )

  if (s.stars) {
    for (let i = 0; i < 60; i++) {
      const x = r() * W
      const y = r() * H * 0.55
      const op = 0.3 + r() * 0.6
      const twinkle =
        moving && o.motion === 'full' && i % 3 === 0
          ? `<animate attributeName="opacity" values="${n(op)};0.1;${n(op)}" dur="${n(2 + r() * 4)}s" repeatCount="indefinite"/>`
          : ''
      parts.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.8 + r() * 1.4)}" fill="#ffffff" opacity="${n(op)}">${twinkle}</circle>`)
    }
    parts.push(`<circle cx="1330" cy="150" r="70" fill="#fff8e1" opacity="0.08"/><circle cx="1330" cy="150" r="44" fill="#fff4d6"/>`)
  }

  // Far hills, then the near snowfield with its pines and the cabin.
  parts.push(
    `<path d="M0 700C200 610 380 650 560 600C760 545 930 640 1120 590C1300 545 1460 600 1600 570V${H}H0Z" fill="${s.farHills}"/>`,
    `<path d="M0 800C240 740 470 790 700 760C940 730 1150 790 1380 750C1480 735 1550 745 1600 740V${H}H0Z" fill="${s.ground}"/>`,
  )
  const trees = [
    [90, 812, 150],
    [210, 790, 110],
    [330, 805, 170],
    [1180, 780, 130],
    [1470, 760, 160],
    [1550, 770, 110],
  ] as const
  for (const [x, base, size] of trees) {
    parts.push(pine(x, base, size, s))
  }
  parts.push(cabin(1270, 772))

  // The snow: each flake falls the height of the scene and starts again,
  // swaying as it goes, already part-way down when the scene first shows.
  for (let i = 0; i < FLAKES[o.snow]; i++) {
    const x = r() * W
    const size = 1.5 + r() * 3
    const op = 0.45 + r() * 0.5
    const near = size > 3.5
    const fall = (near ? 7 + r() * 4 : 11 + r() * 8) * slow * (o.snow === 'blizzard' ? 0.6 : 1)
    const sway = 15 + r() * 30
    const y = r() * H
    if (!moving) {
      parts.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(size)}" fill="${s.flake}" opacity="${n(op)}"/>`)
      continue
    }
    // One start for both, so the sway starts over as the flake does.
    const begin = n(r() * fall)
    const lean = o.snow === 'blizzard' ? -160 : 0
    parts.push(
      `<circle cx="${n(x)}" cy="-10" r="${n(size)}" fill="${s.flake}" opacity="${n(op)}">`,
      `<animate attributeName="cy" from="-10" to="${H + 10}" dur="${n(fall)}s" begin="-${begin}s" repeatCount="indefinite"/>`,
      `<animate attributeName="cx" values="${n(x)};${n(x + sway + lean / 2)};${n(x + lean)}" dur="${n(fall)}s" begin="-${begin}s" repeatCount="indefinite"/>`,
      `</circle>`,
    )
  }

  parts.push('</svg>')
  return parts.join('')
}

/** What the scene shows, for a reader that can't see it. */
export function backdropAlt(palette: 'dark' | 'light'): string {
  return `Snow falling over pine trees and a cabin with a lit window, ${palette === 'dark' ? 'under the moon' : 'on a winter day'}`
}
