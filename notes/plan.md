# santa_claudes build plan

Written 2026-11-14. Goal: a Christmas skin for Claude Code (trees, snow, reindeer, elves,
presents, all as text art) that anyone can install in one line, ready before December.

## Where things stand

| Piece                                   | State                    |
| --------------------------------------- | ------------------------ |
| README, LICENSE (MIT), this plan        | done |
| **P0** `internal/art` (parser, validator, palette, TypeScript emitter) with tests | done 2026-11-14 |
| **P0** `internal/preview` (24-bit colour player, contact sheet) with tests | done 2026-11-14 |
| **P0** `cmd/santa` `check`, `artgen` (`-check`), `preview`; `go generate` | done 2026-11-14 |
| **P0** starter sprites (10, see Starter sprites) | done 2026-11-14 |
| **P0** plugin skeleton, marketplace file; `claude plugin validate` passes on both (2.1.322) | done 2026-11-14 |
| **P0** GitHub Actions workflow | written, not yet run on GitHub |
| **P0** type-check of the plugin           | passes locally (TypeScript 6.0.3); not in CI, which lacks the engine's declarations |
| **P1** words, countdown, `season`, `/santa`, `/santa on/off`; 22 plugin tests (`claude plugin test`) | done 2026-11-14 |
| **P2** the band: snow scene (Raster + blit) on the terminal, coloured text on the desktop, strip, `snow`/`motion`/`colour`/`palette`/`band` options; 47 plugin tests | done 2026-11-15 |
| **P3** presents and the sleigh, the reindeer team (with subagents), coal and the stocking, elves on tool rows, tally, status line, toasts; 66 plugin tests | done 2026-11-15 |
| **P4** the workshop pane (`/santa workshop`), `/santa list`, the season's count in `$.store`; 87 plugin tests | done 2026-11-15 |
| P1 to P4 in a live session              | not yet seen: needs `claude --plugin-dir ./plugin` in a terminal |
| **P5** `santa statusline` and `-print-settings` (`internal/statusline`), with golden-output tests | done 2026-11-15 |
| P5 in a real Claude Code status line    | not yet seen: needs the printed block in `~/.claude/settings.json` |
| **P6** the snow `Backdrop` (desktop and mobile apps, `backdrop` option) and the sleigh bells (`santa bells`, `bells: on`); 102 plugin tests | done 2026-11-15 |
| P6 by eye and ear                       | the backdrop seen only as a still frame rasterised here; the bells checked by measurement, not heard |
| Claude Code 2.1.334                     | 2026-12-03: `theme.set` now takes `{ backdrop: { scene, glass }, overrideColorScheme }`; off the terminal the band and the workshop picture draw as one `Svg` (`hooks/svggrid.ts`), since VS Code styled background-coloured `Text` as padded chips that broke the alignment; 107 plugin tests |
| P7                                      | not started |

### Engine rules learned building P1 and P2

- `$` may only be passed to functions declared at the **top level** of a file (or imported from
  one); a closure inside `register` that takes `$` stops the module loading. `claude plugin
  validate` doesn't catch this; `claude plugin test` does.
- The state contract (`types/index.d.ts`) is read literally: each value written out inside
  `interface PluginState`, no aliases, and the file exports types and nothing else.
- A `command.run` hook counts as answering its own command only when the command's name is a
  literal at both `$.command.register` and the matcher.
- A `ui.render` hook may start a `$.clock.every` timer whose callback calls `$.ui.blit` (P2 does);
  in a test, `$.ui.blit` and `$.config.list` need a hook beneath the plugin to answer them.
- In a test, a pass-through draws as an opaque `{ type: 'engine' }`; a test's own `ui.render` hook
  beneath the plugin stands for the engine and can draw the props it was handed.
- The test kit's `$` can't raise `ui.close` (a person closing a pane), so the workshop's close is
  tested by the engine refusing the next blit once the pane is unmounted, which stops the timer.
- `mock.store(on, entries)` answers `$.store` in a test; seed it to stand for an earlier session.

## Goals

1. **Skin the moments a person watches while Claude works**: the working line, the turn's
   closing line, the band above the prompt, tool rows, the hint under the prompt, the status line.
2. **One-line install for anyone**: a public marketplace in this repository.
3. **Art that anyone can contribute** without reading the plugin code.
4. **Polite**: it never slows a turn, never changes what the model reads or does, respects
   narrow terminals and reduced motion, and switches off with one command.

## Non-goals

- **No Santa persona.** The model's system prompt, tools and permissions are untouched. A skin
  that makes Claude say "ho ho ho" in a code review is a skin people uninstall.
- No network, no telemetry, no accounts.
- No Rudolph. The red-nosed reindeer is a trademarked character; the poem's eight (Dasher,
  Dancer, Prancer, Vixen, Comet, Cupid, Donner, Blitzen) are folklore and fair game.
- No recreations of existing Christmas cartoons or their characters.

## How Claude Code lets us do this

Claude Code loads **hook-module plugins**: a TypeScript module exporting
`register(on, options)`, with `ui.render` hooks that rewrite or replace what the interface
draws. Everything below was checked against the type declarations of Claude Code 2.1.322. The
API is early access and moves between releases (see Risks).

| Component / API     | What it is                                           | What we do with it |
| ------------------- | ---------------------------------------------------- | ------------------ |
| `Spinner`           | The working line. Props `word`, `message`, `suffix`, `mode` (`thinking`, `requesting`, `tool-input`, `tool-use`, `responding`) | Rewrite `word` per mode; keep the engine's elapsed time and tokens by rewriting rather than replacing |
| `TurnDuration`      | `Baked for 3s`. Props `word`, `durationMs`           | Rewrite `word` to a festive past tense |
| `AbovePrompt`       | The band above the prompt. `maxRows`, `bodyColumns`, `isWorking`, `isCollapsed`, `hasSurvey` | The main scene. Yield to surveys; size to `bodyColumns` |
| `Raster` + `$.ui.blit` | Terminal-only cell grid (glyph + fg + bg per cell), repainted in place without a redraw, up to ~60 fps | Falling snow and twinkling lights |
| `ToolUse`           | A tool call's row; `await next(e)` keeps the engine's row | A dim elf tag under the row |
| `tool.call` event   | Every tool call; `await next(e)` gives the result (`isError`) | Count presents and coal; feed the workshop |
| `PromptHint`        | The hint line; `tail` appends dim text and keeps the engine's pills | Christmas countdown |
| `Pane` + `$.ui.open`| A framed side region, docked in fullscreen           | The workshop |
| `$.command.register` + `command.run` | Slash commands                      | `/santa ...` |
| `$.ui.status`, `$.ui.toast` | Status-line entry, toast                     | Tally; "The sleigh's back!" after long turns |
| `$.theme.set` + `Backdrop` | Desktop/mobile only: a scene behind the conversation | Snow backdrop on the desktop app |
| `$.audio.play`      | Plays a file of the plugin's; macOS only (Windows and Linux terminals play nothing) | Optional sleigh bells |
| `$.state`, `$.store`| Session state; state across sessions                 | Session tally; season tally |
| `$.clock.every`     | Timers                                               | Animation ticks |
| `userConfig`        | Options shown in `/config`                           | The options table in the README |
| `turn.complete`, `prompt.submit`, subagent events | Turn and agent lifecycle | Presents, team size |

**Surfaces.** The terminal gets everything. Desktop and VS Code get the word rewrites, the band
as a still `Svg` picture of the same grid (no `Raster` there; it draws as an empty fragment, so
we branch on `e.surface`), the pane and the backdrop. Mobile draws tool rows as one quiet line; we leave it
mostly alone.

## Architecture

```
santa_claudes/
  .claude-plugin/marketplace.json    the marketplace: one entry, source "./plugin"
  plugin/                            what users install (TypeScript, no build step)
    .claude-plugin/plugin.json       name "santa-claudes", userConfig options
    hooks/hooks.json                 { "modules": ["./register.tsx"] }
    hooks/register.tsx               wires events to the pieces below
    hooks/words.ts                   spinner and closing-line vocabularies
    hooks/scene.tsx                  the band: layout, Text fallback, Raster mount
    hooks/snow.ts                    snow particles, settling, cell encoding
    hooks/workshop.ts                the workshop pane's picture
    hooks/tally.ts                   presents, coal, season counter
    hooks/calendar.ts                countdown and season windows
    hooks/art.gen.ts                 GENERATED from art/ (never hand-edited)
    hooks/*.test.ts(x)               `claude plugin test`
    types/index.d.ts                 the $.state contract
    hooks/backdrop.ts                the desktop backdrop's SVG
    hooks/svggrid.ts                 a grid as one SVG picture, for surfaces without a Raster
    sounds/bells.wav                 GENERATED by `santa bells` (never hand-edited)
  art/                               every sprite as text (the source of truth)
  cmd/santa/                         the Go CLI
  internal/art/                      art parser, validator, TS emitter
  internal/statusline/               status-line mode
  internal/bells/                    the sleigh bells' synthesiser
  internal/preview/                  terminal player for art and scenes
  notes/plan.md                      this file
```

**Why Go and TypeScript.** The plugin has to be TypeScript: that's the only language Claude Code
loads hooks in, and it runs with no Node, so it can't shell out to a helper on every frame. Go
earns its place around it: it owns the art pipeline (parse, check, emit TS), a previewer that
plays art and scenes without starting Claude Code, the status-line mode, and CI checks. Users who
only install the plugin never need Go.

**Why the plugin lives in `plugin/`.** A marketplace entry's folder is what gets copied on
install. Keeping it separate means users get the plugin, not the Go source and notes.

## Art format

One file per sprite in `art/`, named `<sprite>.art`. Plain UTF-8 (LF or CRLF; a BOM is fine).
This is `art/reindeer.art`:

```
name: reindeer
fps: 4
# Faces left: the team gallops right to left.

=== frame
 Y Y
~(o_)____
  (____)~
  /\  /\
=== frame
 Y Y
~(o_)____
  (____)~
  ||  ||
=== colors
 b b
sbwbbbbbb
  bbbbbbw
  bb  bb
```

**Header** (before the first `===`): `name` (required, lowercase-hyphenated, the file's name),
`fps` (1 to 10; omitted means a still), `anchor` (`bottom-left`, the default, `bottom-center` or
`bottom-right`), `pane-only` (`true` lets the sprite be taller than the band). `#` starts a
comment in the header only, since art uses `#` freely.

- A `frame` block is a picture; frames play in order. All frames of a sprite are the same width
  and height (padded with spaces; the validator pads and warns). Trailing spaces never matter,
  so an editor that strips them can't break a sprite. Blank rows at the top of a block are
  kept; blank rows at the bottom are dropped.
- A numbered layer can add frames: `art/tree.art` is one `frame` and `colors 1` to `colors 3`,
  so it has three frames that differ only in colour. A frame number past the last `frame` block
  reuses that block's picture.
- A `colors` block is optional and applies to every frame: one letter per character, from the
  palette below. A space means "default foreground"; a missing `colors` block means all default.
  A sprite may also have one `colors` block per frame (`=== colors 2`) for blinking lights.
- A `background` block is optional and works the same way for each cell's background. A space
  means transparent: whatever is behind the sprite shows through (the sky, snow, another sprite).
  This is what makes solid art possible: a present drawn as a filled red box with a gold ribbon
  through it, rather than an outline.
- `ascii` blocks (`=== ascii`, `=== ascii 2`) give a fallback frame for `charset: ascii`. Without
  one, the validator requires the frames to be plain ASCII already.

A present with both layers:

```
=== frame
 _\/_
|_||_|
|_||_|
=== colors
 yyyy
wwyyww
wwyyww
=== background
      
rryyrr
rryyrr
```

### Colour

Colour is first-class, not decoration on top. Every surface takes it:

- **Terminal `Raster`:** each cell has a 24-bit foreground and background (`0x00RRGGBB`, or the
  terminal's default). The terminal paints 1,024 distinct colour pairs at once and maps the rest
  to the nearest, which is plenty for a scene (the starter palette has 11 colours).
- **`Text` everywhere else:** `color` and `backgroundColor` take hex. The fallback groups each
  row into runs of one colour pair and emits one `Text` per run, so the desktop band is in colour
  too, just not animated.

**Palette.** Letters used in `colors` and `background`, with values for dark and light terminals:

| Letter | Name        | Dark      | Light     |
| ------ | ----------- | --------- | --------- |
| `r`    | red         | `#e63946` | `#c1121f` |
| `g`    | green       | `#2dc653` | `#1f8a3a` |
| `G`    | dark green  | `#1b5e20` | `#14461a` |
| `y`    | gold        | `#ffd166` | `#b8860b` |
| `w`    | white       | `#f8f9fa` | `#6c757d` |
| `s`    | snow        | `#dbe9f6` | `#8aa4bf` |
| `b`    | brown       | `#8b5a2b` | `#6f4518` |
| `k`    | coal        | `#495057` | `#212529` |
| `p`    | pink        | `#ff8fab` | `#d6336c` |
| `u`    | blue        | `#4dabf7` | `#1c64b0` |
| `o`    | orange      | `#ff9f1c` | `#d9480f` |

Snow and white change the most, so they stay visible on a white background. The light column is
picked when the person's Claude Code theme is a light one (read through `$.settings`; where the
build doesn't say, the `palette` option decides). One table in `internal/art` holds the values
and is emitted into `art.gen.ts`, so contributors pick letters and never hex.

**Tree lights** cycle through three `colors` blocks (red, gold, blue), and the star pulses
between gold and white. **Snow** is drawn in snow colour on the default background, never a
fill, so the band always sits on the person's own terminal background.

**`colour` option:** `full` (the palette), `soft` (the same hues, toned down 40% toward the
background, for people who find full colour loud), `mono` (no colour at all: the theme's own
text colour, with `dim` for snow, which also covers terminals with no colour).

**What `santa check` enforces:**

- every character is one printable, width-1 Basic Multilingual Plane code point (`Raster`
  refuses anything else, so emoji are out);
- frames of a sprite share a size; colour blocks match it;
- colour and background letters are in the palette, and both blocks match the frame's size;
- non-ASCII frames have an `ascii` fallback;
- no sprite is taller than 6 rows (the band's budget) unless tagged `pane-only: true`.

**Emitting.** `go generate ./...` runs `cmd/santa artgen`, which writes `plugin/hooks/art.gen.ts`:
each sprite as `{ w, h, fps, frames: string[][], colors: string[][], background: string[][], ascii?: string[][] }`
(colour letters, resolved to RGB at draw time so the palette can follow the theme), plus the
palette table. CI
fails if the committed file differs from a fresh generate.

### Starter sprites

| Sprite           | Size   | Frames | State | Notes |
| ---------------- | ------ | ------ | ----- | ----- |
| `tree`           | 9x6    | 3      | drawn | Nine lights chase red, gold, blue; the star twinkles |
| `tree-small`     | 5x4    | 2      | drawn | For the `strip` band and narrow terminals |
| `reindeer`       | 9x4    | 2      | drawn | Gallop; frosty breath, white tail; the team is this sprite repeated |
| `sleigh`         | 11x4   | 1      | drawn | Santa's hat and rosy face, a present on board, gold runners |
| `elf`            | 6x4    | 2      | drawn | Hammering (arm up, arm down) |
| `present-a/b/c`  | 6x3, 4x3, 5x4 | 1 | drawn | Red/gold, green/red, blue/white; solid fills from the background layer |
| `coal`           | 3x1    | 1      | drawn | |
| `stocking`       | 5x4    | 1      | drawn | Holds the coal |
| `elf-saw`        | 6x4    | 2      | drawn | Sawing: the saw goes out and back |
| `toy`            | 4x2    | 4      | drawn | A drum, a teddy, a train, a rocking horse: each frame is a different toy, picked per call |
| `workshop`       | 64x6   | 2      | drawn | The pane's back wall: beam, chasing garland, snowy windows, the sign, a shelf of toys |

## The scene

### The band (`AbovePrompt`)

Built in P2 (`hooks/scene.ts`, `snow.ts`, `grid.ts`, `look.ts`; the hook in `register.tsx`).
Seven rows: six of sky and tree, then the ground. A real frame after a minute of steady snow:

```
    ·*·                                 ·                          ·
   ·/o\                                                   ·
   /o.o\  ·                                  ·
 ·/.o.o.\     ·        *
 /o.o.o.o\         *                                       · ·   *
    |_|                                                     *
▃▁▁▁▁▁▁▁▁▁▁▃▂▃▁▃▃▃▃▂▂▃▃▁▃▂▃▃▃▁▁▃▃▂▂▃▁▃▃▁▁▃▃▂▃▂▂▃▂▃▂▃▃▂▃▁▃▃▃▂▂▁▃▃▃▃▁▃▂▃▃▂
```

P3 adds the pile and the team to the same picture:

```
   *        .      *    .         .       *        .        *       .
  /.\   .     *        .    Y Y         Y Y         Y Y          *    .
 /o.*\      .     *       ~(o_)____   ~(o_)____   ~(o_)____  \_____/
/.*o.o\  .   _\/_     .      (____)~     (____)~     (____)~~~|_____|
  |_|  [#]  |_||_| [=]       /\  /\      /\  /\      /\  /\    O   O
=======================================================================
```

- **Left:** the tree, its lights chasing at the sprite's fps while the band animates.
- **Everywhere:** snow (built). Flakes wobble down (a blizzard leans them on the wind), pile up on
  the ground in four depths (`_ ▁ ▂ ▃`, ASCII `_ . - =`), land on the tree and rest above it
  for 5 to 12 seconds, and melt slowly while it snows so the drift stays uneven. Seeded by the
  band's id, so a redraw or a test sees the same storm.
- **Beside the tree (built in P3):** the present pile, one present per answered main turn (an
  aborted, refused or errored turn leaves none), its wrapping picked by a hash of the turn's id.
  It holds ten, or as many as fit between the tree and the stocking's corner, and snow settles on
  it. The turn that would overflow it sends the sleigh: the pile is collected, that turn's present
  starts a new one, and a toast says "Santa took 10 presents. Ho ho ho."
- **Across the sky, while `isWorking` (built in P3):** the team takes off from the right and flies
  left at 9 columns a second, looping; one reindeer plus one per running subagent (counted from
  `turn.start` and `turn.complete` carrying an `agentId`), eight at most, reins between them, the
  sleigh at the back. When the turn ends the team finishes the lap it's on, then lands. The team
  is drawn as opaque silhouettes, so it reads as flying in front of the pile rather than tangling
  with it. On the desktop, which draws one still frame, the team hangs a third of the way across
  while Claude works.
- **At the right (built in P3):** once a tool call has errored, a stocking hangs there with the
  coal under it (`(@)x3` for three).

A frame from P3, ten presents, two lumps of coal and two subagents running:

```
    **                   Y Y       Y Y       Y Y           /\* ·                              •
    /o\                 ~(o_)____-~(o_)____-~(o_)____-  _ (oo)[#] •                            [==]·
  ·/o.o\·          ·    _o(____)~·  (____)~·  (____)~· ( \_____/     ·         ·  ·          ·  | |
  /.o.o.\   _\/_   \/  |  /\  /\/_  /\  /\ \/·/\  /\·_\/~=====~|  _\/_                  ·      _/ |
 /o.o.o.o\ |_||_| [||]*|===| |_||_| |===| [||] [||] |_||_| |===| |_||_|                       (___/
    |_|    |_||_| [||] |___| |_||_| |___| [||] [||] |_||_| |___| |_||_|                       (@)x2
▂▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▃▁▁▁▂▃▁▁▁▁▁▂▁▁▁▁▁▁▁▁▁▁▁▁▂▁▁▁▁▃▁▁▁▁▃▁▁▁▁▁▁▂▁▁▁▁▁▁▁▁▁▁▁▁▁▃▃▃▂▃▁▂▂▁▁▁▁▂▁▃▃▂▃▃▁▂▂▂▁▂▃▁▃
```

**How it's drawn on the terminal.** One `Raster` the width of the band, composed into a cell grid
and repainted with `$.ui.blit` on a `$.clock.every` timer: 10 fps under `full`, 4 under `calm`
(which also halves every speed), none under `off`. The timer runs while Claude works; after a
turn the snow keeps falling for 3 seconds, then what's in the air lands, perched snow melts, and
the timer stops. A band that first appears while Claude is idle starts no timer at all. A full
redraw happens only when the engine asks (a resize, the band collapsed or expanded, `isWorking`
changing); a new size or palette starts a fresh scene.

**Elsewhere.** The desktop, VS Code (since 2.1.334 at the latest) and mobile have no `Raster`,
so the band returns the same scene as one `Svg` (`hooks/svggrid.ts`): a rect under each
background run and a `<text>` for each stretch of glyphs, held to its cells by `textLength`, so
every glyph sits on its column whatever the font. It is redrawn on events only, never on a
timer. (Coloured `Text` was the first try: VS Code draws a background-coloured run as a padded
chip, which pushed the rest of its row right and opened gaps between rows.)

**Narrow terminals.** Under 50 columns, or under 7 rows of room, the band drops to the `strip`
layout: one row, a little `▲` tree (`^` in ASCII) with flakes blowing past it. Under 30 columns it
draws nothing and passes.

**Manners.** Pass to `next(e)` when `hasSurvey`, out of season, or after `/santa off`; no timer
while `isCollapsed`; never taller than `maxRows`.

### The words

`Spinner` word by `mode`, picked by a hash of the engine's own word for the turn (which it samples
once a turn) and the instance, so the word holds through a turn, changes with the next one, and
needs no state. On the desktop the word says what the step is doing (`Creating notes.md`), so
there only its stand-in `Working` is rewritten. Built in `plugin/hooks/words.ts`:

| Mode         | Words (samples) |
| ------------ | --------------- |
| `thinking`   | Checking it twice, Making a list, Consulting the elves, Reading letters to Santa |
| `requesting` | Harnessing the reindeer, Warming up the sleigh, Feeding the reindeer |
| `tool-input` | Writing to the North Pole, Addressing the tag |
| `tool-use`   | Hammering in the workshop, Sawing toys, Painting the rocking horse, Testing the toys |
| `responding` | Wrapping, Tying the bow, Stuffing stockings, Dashing through the snow |

`message` overrides (the engine's state text) are left alone: they carry real information.

`TurnDuration` word: the engine draws `<word> for 3s`, so every word reads before "for": Wrapped,
Santa-clauded, Sleighed, Jingled, Caroled, Gift-wrapped, Tinseled, Wassailed. A turn of two
minutes or more always says *Delivered presents for 3m 4s*.

`PromptHint.tail`: `❄ 41 sleeps till Christmas` (`*` under `charset: ascii`), with *Christmas
Eve!*, *Merry Christmas!*, *New Year's Eve!* and *Happy New Year!* on their days, counting local
calendar days; nothing outside `season`. `december` and `advent` run on to Twelfth Night (Jan 6);
Advent Sunday is the fourth Sunday before Christmas (Nov 29 in 2026).

`/santa` prints the state, the countdown and the settings; `/santa off` and `/santa on` set a
session flag every hook checks.

### Elves on tool rows (`ToolUse`)

Built in P3. Under each tool row, dim: `(··) Tinsel is on it` while running (`(..)` in ASCII),
then `[=] Tinsel wrapped it` on success or `(@) Tinsel left coal` on error; nothing for an
interrupted call. Elf names come from a fixed list, assigned per tool call by hash so a re-render
keeps the same elf. Drawn on every surface (mobile shows it as one quiet line under the row).

**The elves** (invented for this project; deliberately none from films, TV specials or the
lists that circulate online, which mostly come from them):

Tinsel, Nutmeg, Pinecone, Flurry, Sprocket, Juniper, Bramble, Clove, Figgy, Mitten, Thimble,
Sprig, Gumdrop, Pip, Quill, Crumpet, Cinder, Bauble, Wick, Toffee, Fennel, Marzipan.

Twenty-two, so a long session rarely repeats an elf back to back. Adding one is a one-line change
in `words.ts`. Off with `elves: off`. A tool row's own drawing is always kept via
`await next(e)`; the tag is only added beneath.

### The workshop pane

Built in P4 (`hooks/workshop.ts`; the hook in `register.tsx`). `/santa workshop` opens it
(`closeOnEscape`, so Esc closes it as well as ctrl+x x). A real frame, three calls in flight:

```
[==============================================================]
o~~*~~o~~*~~o~~*~~o~~*~~o~~*~~o~~*~~o~~*~~o~~*~~o~~*~~o~~*~~o~~*
  .-----.   .------------------------.   .-----.
  |* . *|   |  NORTH POLE WORKSHOP   |   | * . |   [#] o_o .--.
  | * . |   '------------------------'   |* . *|   [#] (_) |><|
  '-----'                                '-----'   ============
   /\ T        /\          /\ T
  (..)/       (..)        (..)/
   ||   o_o    ||=-.--.    ||   _/>
   /\   (_)    /\  |><|    /\  (__)
================================================================
   Clove      Sprocket    Juniper
At the benches: Bash (Clove), Read (Sprocket), Grep (Juniper)

Nice list (14 calls wrapped):
  Bash  9
  Read  5
Naughty list (1 lump of coal):
  Bash  1

This season (to Christmas 2026): 1,204 presents.
```

- **The benches:** `tool.call` puts a bench in `$.state` before the call runs and takes it away
  after, in a `finally`, so a failing call still leaves. Each has an elf (hammering or sawing, by
  hash of the call's id) named as on the call's tool row, and a toy picked the same way. Up to
  five fit at 64 columns (three at 40); more say `+2 more`. `session.start` (which a reload also
  runs) empties them, since a call in flight across a reload can't be followed.
- **With nothing in flight** the elves are having cocoa: `(-.-) c[_] The elves are having cocoa.`
- **Size:** the wall is 64 wide; a narrower pane shows its left part, a wider one the picture at
  the left. Under 24 columns the pane drops the picture and keeps its lists.
- **Animation (terminal):** a `Raster` repainted with `$.ui.blit` while any bench is taken, at the
  band's rates (`motion: calm` slower, `off` still). An empty workshop starts no timer; a refused
  blit (the pane closed, or another tab shown) stops it until the next draw; `ui.close` stops it.
- **Elsewhere:** desktop, VS Code and mobile get the same picture as one `Svg`, drawn on events
  alone.
- After `/santa off` the pane says so and draws nothing else; `/santa workshop` won't open it.

`/santa list` prints the same lists and the season line as text.

### Tally

`$.state` (session, built in P3): `pile` (the presents' seeds), `tally` (presents, coal, what the
sleigh collected, and per tool its wrapped and coal counts, for `/santa list`), `agents` (the
subagents running). The band reads them while drawing, so a change redraws it with nothing else
to call. A `tool.call` counts after the call has run and never stands in its way: its hook has a
`.catch` that hands the call on. A refused call (`deny`) is neither a present nor coal.
`/santa off` counts nothing.

The status line shows `❄ 12 presents, 1 lump of coal` (built). `$.store` (across sessions, built
in P4): the season's presents under the key `season` as `{ year, presents }`, where a season runs
Dec 26 to Dec 25 and takes the year of its Christmas. A count from another year, or one that
can't be read, counts as none, so it starts over after Christmas. Once it holds more than this
session's presents the status line adds it: `❄ 12 presents, 1 lump of coal; 1,204 this season`.
A store that won't read or write costs the season's count, never the turn. Two sessions running
at once can each miss the other's latest present (read, then write); the count is for fun.

### Toasts

Built in P3:

- After a turn of two minutes or more: "The sleigh's back! Delivered presents for 3m 12s."
- When the pile is collected: "Santa took 10 presents. Ho ho ho."
- Never more than one toast per turn (the collection wins).

## The backdrop and the bells (P6)

Built in P6 (`hooks/backdrop.ts`, `internal/bells`; the hooks in `register.tsx`).

**The backdrop.** At `session.start` (which a reload also runs: a theme goes with the load that
set it) the plugin calls `$.theme.set` with a backdrop scene `snow`, frosted glass (blur 18, opacity
0.62) and `overrideColorScheme` following the palette. The desktop and mobile apps then ask the
`Backdrop` component, and the hook answers with one `Svg` (`isInteractive`, so the desktop runs
its SMIL animation in a sandboxed frame; there is no script). The scene, 1600x1000 and scaled to
cover the window:

- a night sky with stars (a third of them twinkle) and the moon, or a pale winter day under a
  light palette;
- far hills, a snowfield, six snowy pines and a cabin with a lit window;
- snow: 50 / 130 / 220 flakes for `flurries` / `steady` / `blizzard`, each falling the height of
  the scene and swaying, already part-way down when it first shows (negative `begin`), a
  blizzard's leaning on the wind. `still` snow or `motion: off` hangs the flakes with no
  animation at all; `calm` falls 1.8 times slower and stops the twinkling.

Nothing ticks in the plugin: the surface animates the SVG itself. The largest scene (a blizzard)
is well under the engine's 131,072-character limit for an Svg's source.

A session has one theme, so the backdrop replaces another plugin's: `backdrop: off` leaves the
theme alone entirely. `/santa off` takes it down only if this load set it (`$.theme.clear`
clears whoever's theme stands), and `/santa on` puts it back. Out of season it isn't set. Another
plugin's `Backdrop` is passed on untouched.

**The bells.** `bells: on` plays `sounds/bells.wav` with `$.audio.play` after a main turn of two
minutes or more (the long-turn toast's turns), not awaited, so the turn never waits on it; a
clip that can't play is ignored. Claude Code plays sounds on macOS alone. The clip is our own:
`santa bells` synthesises it (`internal/bells`): six small bells of random pitch (2.1 to 3.6 kHz)
with inharmonic partials and a pellet's rattle, shaken eight times a second for a second and a
half with the beats accented, then one softer bell at E6 to close; 2.2 s, 22,050 Hz mono 16-bit,
97 KB, peak at 0.8, faded so it never ends in a click. `go test` fails if the committed file isn't
what the code makes (sample by sample within two steps, since floating point may round a step
apart on another processor).

## Options (`userConfig`)

As in the README: `season`, `snow`, `motion`, `colour`, `palette`, `charset`, `band`, `elves`,
`backdrop` (added in P6), `bells`. Each is a
string field with `options`, so `/config` shows a picker. Changing one reloads the module with the
new values; the scene redraws and `$.state` survives.

`/santa off` is session-only: it sets a state flag every hook checks and passes through on.

## Status-line mode (Go)

Built in P5 (`internal/statusline`; the command in `cmd/santa/statusline.go`). `santa
statusline` reads Claude Code's status-line JSON on stdin and prints one festive line:

```
▲ Opus · 41 sleeps till Christmas · sack 8% full · $0.42 · *❄ ··
```

- **Pieces:** a green tree beside the model (`display_name`, else `id`); the countdown, the same
  as the plugin's (`calendar.go` is a port of `calendar.ts`, its tests on the same days); the
  context window as Santa's sack (`used_percentage`, green, then gold from 50%, red from 80%);
  the estimated cost (`cost.total_cost_usd`) once it's above zero; five cells of snow, picked by
  a hash of the session id and the minute.
- **Out of season** (`-season december|advent`, as the plugin's option) it keeps the model,
  `8% context` and the cost, nothing festive.
- **Width:** Claude Code sets `$COLUMNS` for the command; the line leaves out the snow, then the
  sack, the cost, the tree and the countdown until it fits (with four cells to spare). The model
  always stays.
- **Colour:** 24-bit, from the art palette (`-light` for its light column); `-plain` or
  `$NO_COLOR` draws none. `-ascii` draws `^`, `.*+` snow and `|` between the pieces.
- **Never an error:** no JSON, or JSON it can't read, still draws the countdown and the snow,
  exit 0, nothing on stderr.
- `-print-settings` prints the block below on stdout and a one-line note on stderr; it never
  edits `settings.json`. The command is santa's own path with forward slashes (Git Bash runs
  status lines on Windows and eats backslashes), quoted if it has spaces, with the flags given
  carried over; a `go run` binary in a temporary folder prints plain `santa` instead.
  `refreshInterval: 60` re-runs the line once a minute so the snow drifts and the countdown turns
  over at midnight while the session is idle.

```json
{
  "statusLine": {
    "type": "command",
    "command": "C:/Users/me/go/bin/santa.exe statusline",
    "refreshInterval": 60
  }
}
```

It has no access to the plugin's tally (separate processes), so it shows only what the JSON
carries. It's also the fallback for people on a Claude Code version without hook modules.

**Tests:** 16 golden lines in `internal/statusline/testdata` (colour, plain, light, ASCII,
Christmas Day, the sack filling, early-session nulls, empty and broken input, 60/40/10 columns,
out of season), drawn at fixed times in a fixed zone so they match on any machine; rewrite them
with `go test ./internal/statusline -update` and read the diff. The command's own tests stand in
for stdin, the environment, the clock and the executable's path.

## Phases

Each phase ends with something a person can install and enjoy.

**P0 Foundations.**
`cmd/santa` subcommands `check`, `artgen`, `preview` (`preview` plays sprites in colour with
24-bit ANSI escapes, `--light` for the light palette); `internal/art` parser, validator, emitter
with tests; the starter sprites; plugin skeleton (manifest, empty hooks module, marketplace file)
that loads and validates; GitHub Actions running `go test`, `go vet`, `santa check`, the
generate-diff check, and `claude plugin validate` / `claude plugin test` if the CLI installs in CI
without signing in.
*Done when:* `claude --plugin-dir ./plugin` loads cleanly and `santa preview art/tree.art` twinkles.

**P1 Words.**
Spinner and TurnDuration rewrites, the countdown tail, `season` and `/santa on|off`.
*Done when:* a turn reads *Checking it twice... (8s)* then *Wrapped for 14s*, and tests cover
every mode and the season windows.

**P2 The band.**
Layout, the `Raster` scene with snow, settling and the tree; coloured Text fallback for desktop;
narrow layouts; `snow`, `motion`, `colour`, `palette`, `charset`, `band` options; timer stops
when idle.
*Done when:* snow falls while working, settles when idle, the timer is provably stopped when idle
(test on the mocked clock), and a 40-column terminal gets the strip.

**P3 Presents, reindeer and elves.**
The pile, the team (with subagents), the sleigh collection, elf tags on tool rows, coal, toasts,
the session tally and status entry.
*Done when:* ten turns build a pile, the eleventh calls the sleigh, a failing Bash call leaves
coal, and a run with two subagents shows three reindeer.

**P4 Workshop and commands.**
`/santa`, `/santa list`, `/santa workshop`; the season tally in `$.store`.
*Done when:* the pane opens, animates benches for in-flight tools, and closes cleanly.

**P5 Status-line mode.**
`santa statusline` and `--print-settings`, with golden-output tests.

**P6 Desktop extras.** Built 2026-11-15; see The backdrop and the bells.
The snow `Backdrop` and optional bells (`bells: on`, macOS only, a short original sound we make
ourselves).

**P7 Release.**
A listing icon (`plugin/.claude-plugin/icon.png`, square, 512 to 2048 px: the validator warns
without one), version 1.0.0, a recorded demo (asciinema or a GIF) for the README, a tag so
`go install ...@latest` resolves, then announce. Target: before December 1.

## Testing

- **Go:** table tests for the parser and validator (every rule has a failing fixture), golden
  tests for `artgen` output and the status line.
- **Plugin:** `claude plugin test ./plugin`, using the kit's mocked clock and `mount`:
  - each component's hook on `terminal` and `desktop` (`for` over both, per the kit's guidance);
  - spinner words per mode; `message` untouched;
  - the band yields to `hasSurvey`, fits `maxRows` and `bodyColumns`, picks strip under 50 columns;
  - snow timer runs while working, stops a few seconds after idle, never runs while collapsed;
  - tally counts across `tool.call` results with and without `isError`;
  - options: each value changes what's drawn; `/santa off` passes everything through.
- **By eye:** a short checklist in `notes/` for a real terminal on Windows Terminal, macOS
  Terminal and one Linux terminal, light and dark themes.

## Risks

| Risk | What we do |
| ---- | ---------- |
| The hook-module API is early access and changes between releases | Keep to the components above; state the minimum Claude Code version in the README; CI validates against the current CLI; one place (`register.tsx`) touches the engine directly |
| A bad hook breaks someone's session | A failing hook is skipped by the engine, never fatal; we still wrap each draw so a bug falls back to `next(e)` |
| Animation costs CPU or flickers | `blit`, not redraws; 10 fps cap; timers stop when idle or collapsed; `motion: off` |
| Characters render at the wrong width in some terminals | Width-1 BMP only (checked); `charset: ascii` fallback for every sprite |
| Colour clashes with light themes | A light column for every palette colour; snow drawn on the default background, never a fill; `colour: soft` and `mono` |
| Terminals without 24-bit colour | The terminal maps to its nearest colours; `colour: mono` if that looks wrong |
| No sound on Windows/Linux | Bells default off and are documented as macOS-only |
| The name: "Claude" is Anthropic's trademark | The not-affiliated note in the README; your call whether to ask or rename before a wide announcement |

## Decisions

Decided by the owner 2026-11-14:

1. **License:** MIT (`LICENSE` at the root).
2. **Name:** `santa-claudes` (install name) and `santa_claudes` (repository, Go module), "claudes" read as a verb: *Santa claudes.* Renamed from `santa_claude` the same day, before anything was released.
3. **Default `season`:** `always`. Installing it is already the choice.
4. **Elf names:** drafted (see Elves on tool rows); the owner can strike or add any.

Still open:

- **The "Claude" in the name** (see Risks).
- **How public before release.** The repository is public now; the README says it's in
  development.
