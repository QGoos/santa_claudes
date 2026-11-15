// How santa-claudes colours things: palette letters to RGB, for dark or light
// terminals, at full colour, softened or not at all.

import { palettes } from './art.gen'
import type { Charset } from './calendar'

/** The terminal's own colour, as a Raster cell writes it. */
export const DEFAULT_COLOUR = 0x01000000

export type PaletteMode = 'dark' | 'light'
export type PaletteOption = 'auto' | PaletteMode
export type ColourMode = 'full' | 'soft' | 'mono'

/** Everything that decides how a cell is painted. */
export type Look = {
  readonly palette: PaletteMode
  readonly colour: ColourMode
  readonly charset: Charset
}

export function asColour(value: unknown): ColourMode {
  return value === 'soft' || value === 'mono' ? value : 'full'
}

export function asPaletteOption(value: unknown): PaletteOption {
  return value === 'dark' || value === 'light' ? value : 'auto'
}

/**
 * The palette to paint with: the option when it names one, else the person's
 * Claude Code theme (`light`, `light-daltonized`, ... are light; the rest dark).
 */
export function paletteFor(option: PaletteOption, theme: unknown): PaletteMode {
  if (option !== 'auto') {
    return option
  }
  return typeof theme === 'string' && theme.startsWith('light') ? 'light' : 'dark'
}

/** What `soft` tones colours toward: roughly the terminal's background. */
const BACKDROP: Readonly<Record<PaletteMode, number>> = { dark: 0x000000, light: 0xffffff }
const SOFTEN = 0.4

/** `a` moved `t` of the way to `b`, channel by channel. */
export function blend(a: number, b: number, t: number): number {
  let out = 0
  for (const shift of [16, 8, 0]) {
    const x = (a >> shift) & 0xff
    const y = (b >> shift) & 0xff
    out |= Math.round(x + (y - x) * t) << shift
  }
  return out
}

/** The RGB a palette letter paints, or the terminal's own for a space. */
export function colourOf(letter: string, look: Look): number {
  if (letter === ' ' || look.colour === 'mono') {
    return DEFAULT_COLOUR
  }
  const rgb = (palettes[look.palette] as Readonly<Record<string, number>>)[letter]
  if (rgb === undefined) {
    return DEFAULT_COLOUR
  }
  return look.colour === 'soft' ? blend(rgb, BACKDROP[look.palette], SOFTEN) : rgb
}

/** `#rrggbb` for a Text, or undefined for the terminal's own colour. */
export function hex(rgb: number): string | undefined {
  return rgb === DEFAULT_COLOUR ? undefined : `#${rgb.toString(16).padStart(6, '0')}`
}
