// A grid drawn as one SVG picture, for the surfaces without a terminal's
// Raster (desktop, VS Code, mobile). Coloured Text there styles every
// background-coloured run as a padded chip, which pushes the rest of its row
// right and opens gaps between rows; a picture puts every cell exactly on its
// column and row instead. The terminal never comes here.

import { runs, type Grid } from './grid'
import { DEFAULT_COLOUR, hex, type Look, type PaletteMode } from './look'

/** One cell, in CSS pixels: a 14px monospace character. */
export const CELL_W = 8.4
export const CELL_H = 17
const FONT_SIZE = 14
/** From a row's top to the text's baseline. */
const BASELINE = 13

const FONT = "ui-monospace, 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', monospace"

/** The text colour where the art leaves the terminal's own: the theme's, roughly. */
const TEXT: Readonly<Record<PaletteMode, string>> = { dark: '#d4d4d4', light: '#2b2b2b' }

const px = (n: number) => String(Math.round(n * 100) / 100)

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * The grid as an `<svg>` document: a rect under each background run and a
 * `<text>` for each stretch of glyphs, its width held to its cells with
 * `textLength`, so whatever monospace font the surface has, every glyph sits
 * on its own column. A space with no background draws nothing: what's behind
 * the picture shows through.
 */
export function gridSvg(g: Grid, look: Look): string {
  const width = g.cols * CELL_W
  const height = g.rows * CELL_H
  const rects: string[] = []
  const texts: string[] = []
  runs(g).forEach((row, y) => {
    let x = 0
    for (const run of row) {
      const top = y * CELL_H
      if (run.bg !== DEFAULT_COLOUR) {
        rects.push(
          `<rect x="${px(x * CELL_W)}" y="${px(top)}" width="${px(run.text.length * CELL_W)}" height="${CELL_H}" fill="${hex(run.bg)}"/>`,
        )
      }
      const fill = hex(run.fg) ?? TEXT[look.palette]
      // Stretches split at two or more spaces; one space inside a stretch is
      // kept (SVG keeps single inner spaces) and textLength spaces it exactly.
      for (const m of run.text.matchAll(/\S+(?: \S+)*/g)) {
        const piece = m[0]
        const at = x + (m.index ?? 0)
        texts.push(
          `<text x="${px(at * CELL_W)}" y="${px(top + BASELINE)}" fill="${fill}" textLength="${px(piece.length * CELL_W)}" lengthAdjust="spacingAndGlyphs">${escapeXml(piece)}</text>`,
        )
      }
      x += run.text.length
    }
  })
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px(width)}" height="${px(height)}" viewBox="0 0 ${px(width)} ${px(height)}">` +
    rects.join('') +
    `<g font-family="${FONT}" font-size="${FONT_SIZE}">` +
    texts.join('') +
    '</g></svg>'
  )
}
